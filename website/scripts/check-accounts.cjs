'use strict';
// Accounts: the shared rules (account-core.js), the vendored Supabase client (pinned and unchanged),
// and the whole flow with that real client against the local mock (accounts_mock_server.py):
// PKCE sign-in, email confirmation, opt-in, saving, conflicts, import, two-factor, export and deletion.
//   node --test website/scripts/check-accounts.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { spawn } = require('node:child_process');

const SITE = path.resolve(__dirname, '..');
const K = require(path.join(SITE, 'account-core.js'));
const VENDOR_SHA256 = '8816af04d9915dbba1882d6f84f0b402dc40268063a63d9c66d24f52f371c263';   // @supabase/supabase-js 2.119.2, dist/umd/supabase.js

// ---------------------------------------------------------------- rules
test('return pages: only known pages, never another site', () => {
  for (const ok of ['studio.html', 'play.html', 'coating.html#d=%7B%22g%22%3A%22ar%22%7D', 'atlas.html#d=%7B%7D', 'index.html', 'account.html'])
    assert.equal(K.safeNext(ok), ok);
  for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'https:evil.example', 'javascript:alert(1)',
    'studio.html/../../evil', 'STUDIO.HTML', 'evil.html', '%2F%2Fevil.example', 'studio.html?x=1', ' studio.html', '', null, 42, 'x'.repeat(5000)])
    assert.equal(K.safeNext(bad), 'account.html', String(bad).slice(0, 40));
  assert.equal(K.safeNext('studio.html#<script>'), 'account.html');
  assert.equal(K.safeNext('coating.html#elsewhere'), 'coating.html', 'only design links travel');
});

test('password rule: 12 to 72 characters, not trivial', () => {
  assert.match(K.passwordProblem('short'), /12/);
  assert.match(K.passwordProblem('a'.repeat(12)), /repeated/);
  assert.match(K.passwordProblem('x'.repeat(73)), /72/);
  assert.match(K.passwordProblem('é'.repeat(40)), /72/, 'counted in bytes, as the server does');
  assert.match(K.passwordProblem('maria.silva-2026!', 'maria.silva@example.org'), /email/);
  assert.equal(K.passwordProblem('violet beam through thin films'), '');
});

test('email links: only the expected kinds', () => {
  assert.deepEqual(K.emailLink('?token_hash=abc123def&type=signup'), { token_hash: 'abc123def', type: 'signup' });
  assert.equal(K.emailLink('?token_hash=abc123def&type=magiclink'), null);
  assert.equal(K.emailLink('?token_hash=<x>&type=signup'), null);
  assert.equal(K.emailLink(''), null);
});

test('stored session: email read without trusting anything else', () => {
  assert.deepEqual(K.storedUser(JSON.stringify({ refresh_token: 'r', user: { email: 'a@b.c' } })), { email: 'a@b.c' });
  assert.equal(K.storedUser('{"user":{"email":"a@b.c"}}'), null, 'no refresh token, no session');
  assert.equal(K.storedUser('not json'), null);
  assert.equal(K.storedUser(null), null);
});

test('local work found for import', () => {
  const studio = JSON.stringify({ format: 'elyvris-studio-project', version: 1, saved: '2026-12-15T10:00:00Z', shapes: [{ type: 'box' }, { type: 'sphere' }] });
  const notes = [{ id: 'n1', title: 'Run 4', blocks: [{ type: 'text', text: 'ALD at 120 C' }] }, { id: 'n2', title: '', blocks: [{ type: 'text', text: ' ' }] }];
  const items = K.localItems(studio, notes);
  assert.deepEqual(items.map(i => [i.tool, i.client_id, i.summary]), [['studio', 'studio-local', '2 shapes'], ['notes', 'note-n1', '1 block']]);
  assert.equal(K.localItems('{"format":"elyvris-studio-project","shapes":[]}', []).length, 0, 'an empty project is not offered');
  assert.equal(K.localItems('garbage', 'garbage').length, 0);
  assert.equal(K.cleanName('a\u0000b\n  c'), 'a b c');
  assert.equal(K.cleanName(' '.repeat(5), 'Untitled'), 'Untitled');
  assert.equal(K.cleanName('x'.repeat(300)).length, 120);
});

test('errors in plain words, with no detail from the server echoed', () => {
  assert.match(K.explain({ code: 'invalid_credentials' }), /email or the password/);
  assert.equal(K.explain({ code: 'email_not_confirmed' }), K.explain({ code: 'invalid_credentials' }), 'no hint whether the address exists');
  assert.match(K.explain({ message: 'Failed to fetch' }), /connection/);
  assert.doesNotMatch(K.explain({ message: 'internal: relation saved_work at 10.0.0.3' }), /10\.0|relation/);
});

test('designs stay in fragments when returning from sign-in, including a report', () => {
  const hash = '#d=%7B%22g%22%3A%22ar%22%7D&s=0.1&e=0.02&n=400';
  const url = new URL(K.signInHref('coating-report.html', hash), 'https://site.test/');
  assert.equal(url.search, '?next=coating-report.html');
  assert.equal(K.safeNext(url.searchParams.get('next') + '#' + new URLSearchParams(url.hash.slice(1)).get('return')), 'coating-report.html' + hash);
  assert.equal(K.signInHref('notes.html', ''), 'account.html?next=studio.html#return=notes');
  assert.equal(K.signInHref('//other.example', hash), 'account.html?next=account.html');
});

test('work encryption round-trip, unique IVs and isolation by user, company and tool', async () => {
  const V = require('../account-crypto.js');
  const phrase = 'one test fixture for a private draft';
  const data = { blocks: [{ text: 'Designação confidencial 🌿', image: 'λ'.repeat(8000) }] };
  const writer = await V.writer(phrase);
  const a = await writer(data, 'notes', 'user:1'), b = await writer(data, 'notes', 'user:1');
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ciphertext, b.ciphertext);
  assert.ok(!JSON.stringify(a).includes('confidencial'));
  assert.deepEqual(await V.decrypt(a, 'notes', 'user:1', phrase), data);
  const locked = { code: 'vault_locked' };
  await assert.rejects(V.decrypt(a, 'notes', 'user:1', 'another test fixture'), locked);
  await assert.rejects(V.decrypt(a, 'notes', 'user:2', phrase), locked);
  await assert.rejects(V.decrypt(a, 'notes', 'org:1', phrase), locked);
  await assert.rejects(V.decrypt(a, 'studio', 'user:1', phrase), locked);
  await assert.rejects(V.decrypt({ ...a, ciphertext: a.ciphertext.slice(4) }, 'notes', 'user:1', phrase), locked);
  await assert.rejects(V.decrypt(data, 'notes', 'user:1', phrase), locked);
  await assert.rejects(V.writer('short'), locked);
});

test('company key: one passphrase opens everything of the company, now and earlier', async () => {
  const V = require('../account-crypto.js'), locked = { code: 'vault_locked' };
  const org = '11111111-1111-4111-8111-111111111111', first = 'first company test phrase', second = 'second company test phrase';
  const one = await V.newCompanyKey(org, 1, first), opened = await V.openCompanyKey(org, 1, one.wrapped, first);
  assert.deepEqual(Object.keys(opened), ['1']);
  assert.deepEqual([...opened[1]], [...one.keys[1]]);
  assert.ok(!JSON.stringify(one.wrapped).includes(Buffer.from(one.keys[1]).toString('base64')), 'the key itself is never in what is sent');
  await assert.rejects(V.openCompanyKey(org, 1, one.wrapped, 'some other test phrase'), locked);
  await assert.rejects(V.openCompanyKey(org.replace('1', '2'), 1, one.wrapped, first), locked, 'bound to its company');
  await assert.rejects(V.openCompanyKey(org, 2, one.wrapped, first), locked, 'bound to its generation');
  await assert.rejects(V.newCompanyKey(org, 1, 'short'), locked);

  // A new passphrase makes a new key, and still opens the work saved before.
  const two = await V.newCompanyKey(org, 2, second, opened), both = await V.openCompanyKey(org, 2, two.wrapped, second);
  assert.deepEqual(Object.keys(both).sort(), ['1', '2']);
  assert.notDeepEqual([...both[1]], [...both[2]]);
  assert.deepEqual([...both[1]], [...one.keys[1]]);
  await assert.rejects(V.openCompanyKey(org, 2, two.wrapped, first), locked, 'the old passphrase does not open the new key');

  const k1 = await V.usable(one.keys[1]), k2 = await V.usable(two.keys[2]);
  assert.equal(k1.extractable, false, 'scripts cannot read the kept key out');
  const box = await V.seal({ data: { l: [['TiO2', 98]] }, note: 'Thicker' }, 1, k1, ['work', 'coating', org]);
  assert.ok(!JSON.stringify(box).includes('TiO2') && box.gen === 1);
  assert.deepEqual(await V.open(box, k1, ['work', 'coating', org]), { data: { l: [['TiO2', 98]] }, note: 'Thicker' });
  for (const [b, k, place] of [[box, k2, ['work', 'coating', org]], [box, k1, ['work', 'studio', org]], [box, k1, ['note', 'coating', org]],
    [box, k1, ['work', 'coating', 'another']], [{ ...box, gen: 2 }, k1, ['work', 'coating', org]], [{ ...box, elyvris_vault: 1 }, k1, ['work', 'coating', org]]])
    await assert.rejects(V.open(b, k, place), locked);

  const seen = new Set(Array.from({ length: 200 }, () => V.suggest()));
  assert.equal(seen.size, 200);
  for (const s of seen) assert.match(s, /^([bdfgklmnprstvzjh][aeiou]){3}(-([bdfgklmnprstvzjh][aeiou]){3}){3}$/);
  // 100 changes of passphrase still fit in the 8 kB the database accepts.
  const many = Object.fromEntries(Array.from({ length: 99 }, (_, i) => [i + 1, one.keys[1]]));
  assert.ok(JSON.stringify((await V.newCompanyKey(org, 100, second, many)).wrapped).length < 8000);
});

// ---------------------------------------------------------------- files
test('vendored Supabase client is the pinned, unchanged file', () => {
  const file = fs.readFileSync(path.join(SITE, 'vendor', 'supabase.js'));
  assert.equal(crypto.createHash('sha256').update(file).digest('hex'), VENDOR_SHA256);
  const sri = 'sha384-' + crypto.createHash('sha384').update(file).digest('base64');
  assert.ok(fs.readFileSync(path.join(SITE, 'account-client.js'), 'utf8').includes(`'${sri}'`), 'account-client.js loads it with the matching integrity hash');
  assert.ok(!/\bnew Function\(|\beval\(/.test(file.toString()), 'no eval: the pages forbid it');
});

test('only public values in account-config.js', () => {
  const text = fs.readFileSync(path.join(SITE, 'account-config.js'), 'utf8');
  const m = text.match(/const PROJECT = \{ url: '([^']*)', key: '([^']*)', turnstile: '([^']*)' \};/);
  assert.ok(m, 'one PROJECT line');
  const [, url, key, site] = m;
  if (url) assert.match(url, /^https:\/\/[a-z0-9]{20}\.supabase\.co$/);
  assert.notEqual(url, 'https://soyrjjixmdwwtffqpccn.supabase.co', 'not the Grid project');
  if (key) assert.match(key, /^sb_publishable_/);
  const code = text.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/sb_secret_|service_role|eyJ[A-Za-z0-9_-]{10,}\./.test(code));
  if (site) assert.ok(site.length <= 31, 'a Turnstile site key, not the secret');
});

test('outside data is never written as HTML by the account code', () => {
  for (const f of ['account.js', 'account-work.js', 'account-client.js', 'account-core.js', 'account-crypto.js', 'account-exports.js', 'team.js'])
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(fs.readFileSync(path.join(SITE, f), 'utf8')), f);
  const menu = fs.readFileSync(path.join(SITE, 'account-menu.js'), 'utf8');
  assert.equal((menu.match(/innerHTML/g) || []).length, 1, 'the menu writes only its fixed icon');
  assert.match(menu, /a\.innerHTML = ICON \+ '<span class="acct-word">Sign in<\/span>';/);
});

test('Studio Lustre requires a verified paid account in the same session', async () => {
  const person = { id: 'alice', email: 'alice@test.invalid', email_confirmed_at: 'today', user_metadata: { studio_lustre: true } };
  const session = { access_token: 'test', refresh_token: 'test', user: { ...person, app_metadata: { studio_lustre: true } } };
  const auth = {
    getSession: async () => ({ data: { session } }),
    getUser: async () => ({ data: { user: person } }),
    mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1' } }) }
  };
  const window = { ACCOUNT_CONFIG: { enabled: true }, AccountCore: K, supabase: { createClient: () => ({ auth }) } };
  vm.runInNewContext(fs.readFileSync(path.join(SITE, 'account-client.js'), 'utf8'), {
    window, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => JSON.stringify(session) }
  });
  const check = window.AccountClient.verifiedAccess;
  assert.equal((await check()).studioLustre, false, 'ignore cached grants and editable user metadata');
  person.app_metadata = { studio_lustre: 'true' };
  assert.equal((await check()).studioLustre, false, 'require a boolean');
  person.app_metadata.studio_lustre = true;
  assert.equal((await check()).studioLustre, true);
  person.factors = [{ status: 'verified' }];
  assert.equal((await check()).reason, 'mfa');
  person.factors = [];
  person.app_metadata.studio_lustre = false;
  assert.equal((await check()).studioLustre, false, 'honour revocation');
  person.app_metadata.studio_lustre = true;
  person.id = 'bob';
  assert.equal((await check()).reason, 'guest');
});

// ---------------------------------------------------------------- the real client against the mock
function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m };
}
function loadSupabase() {
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, fetch, Headers, Request, Response, URL, URLSearchParams,
    AbortController, TextEncoder, TextDecoder, crypto: globalThis.crypto, atob, btoa, structuredClone, queueMicrotask, Promise, WebSocket: globalThis.WebSocket };
  ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(SITE, 'vendor', 'supabase.js'), 'utf8') + '\n;globalThis.supabase = supabase;', ctx);
  return ctx.supabase;
}

test('full flow with the real client against the mock', async t => {
  const port = 18775 + Math.floor(Math.random() * 1000);
  const py = process.platform === 'win32' ? 'python' : 'python3';
  const server = spawn(py, [path.join(__dirname, 'accounts_mock_server.py'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => server.kill());
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); setTimeout(() => reject(new Error('mock did not start')), 8000); });
  const base = `http://127.0.0.1:${port}`, back = 'http://127.0.0.1:8000/account.html';
  const sb = loadSupabase();
  const open = () => {
    const storage = memoryStorage();
    const c = sb.createClient(base, 'mock-publishable-key', { auth: { flowType: 'pkce', storage, storageKey: 'elyvris-account', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
    c.storage_ = storage;
    return c;
  };
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const mock = async p => (await fetch(base + '/mock/' + p)).json();

  // Sign-up needs a confirmed email; a password sign-in before that is refused.
  const a = open();
  ok(await a.auth.signUp({ email: 'ada@test.invalid', password: 'violet beam through thin films' }));
  assert.equal((await a.auth.signInWithPassword({ email: 'ada@test.invalid', password: 'violet beam through thin films' })).error.code, 'invalid_credentials');
  assert.equal((await a.auth.signUp({ email: 'bob@test.invalid', password: 'short' })).error.code, 'weak_password');
  const letter = await mock('mail?email=ada@test.invalid');
  ok(await a.auth.verifyOtp({ token_hash: letter.token_hash, type: 'signup' }));
  assert.equal((await a.auth.getSession()).data.session.user.email, 'ada@test.invalid');
  assert.ok([...a.storage_.map.values()].every(v => !v.includes('violet beam')), 'the password is never stored');

  // Saving is refused until the opt-in is on.
  const uidA = (await a.auth.getUser()).data.user.id;
  assert.equal((await a.from('saved_work').insert({ tool: 'studio', name: 'x', data: {} }).select().single()).error.code, '42501');
  ok(await a.from('account_settings').upsert({ user_id: uidA, save_to_account: true }, { onConflict: 'user_id' }).select().single());
  const saved = ok(await a.from('saved_work').insert({ tool: 'coating', name: 'AR on N-BK7', data: { g: 'ar', l: [['MgF2', 94.6]] } }).select('id,revision').single());
  assert.equal(saved.revision, 1);

  // News by email is off until chosen; the server sets the time, and turning it off clears it.
  const news = fields => a.from('account_settings').upsert({ user_id: uidA, ...fields }, { onConflict: 'user_id' }).select('save_to_account,news_opt_in,news_consented_at').single();
  assert.equal(ok(await a.from('account_settings').select('news_opt_in').single()).news_opt_in, false);
  const newsOn = ok(await news({ news_opt_in: true, news_consented_at: '2001-01-01' }));
  assert.ok(newsOn.news_opt_in && !newsOn.news_consented_at.startsWith('2001'));
  assert.deepEqual({ ...ok(await news({ news_opt_in: false })) }, { save_to_account: true, news_opt_in: false, news_consented_at: null });

  // A change against an old revision writes nothing (the page then offers keep both or replace).
  ok(await a.from('saved_work').update({ name: 'AR v2' }).eq('id', saved.id).eq('revision', 1).select('revision'));
  assert.equal(ok(await a.from('saved_work').update({ name: 'stale' }).eq('id', saved.id).eq('revision', 1).select('revision')).length, 0);

  // Import of local work twice: the second time updates.
  for (let i = 0; i < 2; i++)
    ok(await a.from('saved_work').upsert([{ user_id: uidA, tool: 'studio', name: 'Studio project', data: { shapes: [i] }, client_id: 'studio-local' }], { onConflict: 'user_id,tool,client_id' }).select('id'));
  assert.equal(ok(await a.from('saved_work').select('id').eq('tool', 'studio')).length, 1);

  // Another person sees none of it and cannot write rows for Ada.
  const g = open();
  const { data: oauth } = await g.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: back, skipBrowserRedirect: true } });
  const auth = new URL(oauth.url);
  assert.equal(auth.searchParams.get('code_challenge_method').toLowerCase(), 's256', 'PKCE with S256');
  assert.ok(auth.searchParams.get('code_challenge'));
  assert.ok(!oauth.url.includes('access_token'));
  const redirect = await fetch(oauth.url, { redirect: 'manual' });
  const landed = new URL(redirect.headers.get('location'));
  assert.equal(landed.origin + landed.pathname, back);
  assert.ok(!landed.hash.includes('access_token'), 'no tokens in the address, only a one-time code');
  // The code is useless to anyone without this client's verifier.
  const thief = open();
  assert.ok((await thief.auth.exchangeCodeForSession(landed.searchParams.get('code'))).error);
  const again = await fetch(oauth.url, { redirect: 'manual' });
  ok(await g.auth.exchangeCodeForSession(new URL(again.headers.get('location')).searchParams.get('code')));
  assert.equal(ok(await g.from('saved_work').select('id')).length, 0);
  assert.equal((await g.from('saved_work').insert({ user_id: uidA, tool: 'atlas', name: 'planted', data: {} }).select().single()).error.code, '42501');
  ok(await g.from('saved_work').delete().eq('id', saved.id));
  assert.equal(ok(await a.from('saved_work').select('id').eq('id', saved.id)).length, 1, 'still there');

  // A redirect outside the allow-list is refused by the server.
  const bad = await fetch(`${base}/auth/v1/authorize?provider=github&redirect_to=${encodeURIComponent('https://evil.example/account.html')}&code_challenge=x&code_challenge_method=s256`, { redirect: 'manual' });
  assert.equal(bad.status, 400);

  // Two-factor: once on, an aal1 session sees nothing until the code is given.
  const enrol = ok(await a.auth.mfa.enroll({ factorType: 'totp' }));
  ok(await a.auth.mfa.challengeAndVerify({ factorId: enrol.id, code: (await mock('totp?email=ada@test.invalid')).code }));
  assert.equal(ok(await a.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel, 'aal2');
  const a2 = open();
  ok(await a2.auth.signInWithPassword({ email: 'ada@test.invalid', password: 'violet beam through thin films' }));
  const lvl = ok(await a2.auth.mfa.getAuthenticatorAssuranceLevel());
  assert.deepEqual([lvl.currentLevel, lvl.nextLevel], ['aal1', 'aal2']);
  assert.equal(ok(await a2.from('saved_work').select('id')).length, 0);
  const factor = ok(await a2.auth.mfa.listFactors()).totp[0];
  assert.ok((await a2.auth.mfa.challengeAndVerify({ factorId: factor.id, code: '000000' })).error, 'a wrong code fails');
  ok(await a2.auth.mfa.challengeAndVerify({ factorId: factor.id, code: (await mock('totp?email=ada@test.invalid')).code }));
  assert.equal(ok(await a2.from('saved_work').select('id')).length, 2);

  // Deletion needs a recent sign-in, then removes everything.
  await mock('age-sign-in');
  ok(await a2.auth.refreshSession());
  assert.match((await a2.rpc('delete_my_account')).error.message, /sign in again/);
  const a3 = open();
  ok(await a3.auth.signInWithPassword({ email: 'ada@test.invalid', password: 'violet beam through thin films' }));
  ok(await a3.auth.mfa.challengeAndVerify({ factorId: factor.id, code: (await mock('totp?email=ada@test.invalid')).code }));
  ok(await a3.rpc('delete_my_account'));
  assert.equal((await mock('rows')).filter(r => r.user_id === uidA).length, 0);
  assert.equal((await a3.auth.signInWithPassword({ email: 'ada@test.invalid', password: 'violet beam through thin films' })).error.code, 'invalid_credentials');

  // Every request carried the publishable key, and only that.
  assert.ok((await mock('log')).filter(l => !l.path.startsWith('/mock/') && !l.path.endsWith('/authorize')).every(l => l.apikey === 'mock-publishable-key'));
});

test('business accounts with the real client against the mock', async t => {
  const port = 19775 + Math.floor(Math.random() * 1000);
  const server = spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(__dirname, 'accounts_mock_server.py'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => server.kill());
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); setTimeout(() => reject(new Error('mock did not start')), 8000); });
  const base = `http://127.0.0.1:${port}`, sb = loadSupabase();
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const mock = async p => (await fetch(base + '/mock/' + p)).json();
  async function person(email) {
    const c = sb.createClient(base, 'mock-publishable-key', { auth: { flowType: 'pkce', storage: memoryStorage(), storageKey: 'elyvris-account', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
    ok(await c.auth.signUp({ email, password: 'violet beam through thin films' }));
    ok(await c.auth.verifyOtp({ token_hash: (await mock('mail?email=' + email)).token_hash, type: 'signup' }));
    c.uid = ok(await c.auth.getUser()).user.id;
    ok(await c.from('account_settings').upsert({ user_id: c.uid, save_to_account: true }, { onConflict: 'user_id' }).select().single());
    return c;
  }
  const [owner, admin, member, viewer, outsider] = await Promise.all(['owner', 'admin', 'member', 'viewer', 'outsider'].map(n => person(n + '@test.invalid')));

  const org = ok(await owner.rpc('create_organization', { p_name: 'Thin Films GmbH', p_country: 'DE', p_vat: 'DE123456789' }));
  assert.match(String(org), /^[0-9a-f-]{36}$/);
  const invite = async (email, role) => ok(await owner.rpc('create_invite', { p_org: org, p_email: email, p_role: role }));
  const secrets = { admin: await invite('admin@test.invalid', 'admin'), member: await invite('member@test.invalid', 'member'), viewer: await invite('viewer@test.invalid', 'viewer') };
  assert.equal(K.inviteSecret('#invite=' + secrets.admin), secrets.admin, 'the link format the page reads');
  assert.ok((await owner.from('organization_invites').select('*').eq('org_id', org)).error, 'select * (with the hash) is refused');
  assert.equal(ok(await owner.from('organization_invites').select('id,email,role').eq('org_id', org)).length, 3);

  // An invitation works only for its email, once.
  assert.match((await outsider.rpc('accept_invite', { p_secret: secrets.admin })).error.message, /another email/);
  for (const [who, c] of [['admin', admin], ['member', member], ['viewer', viewer]]) ok(await c.rpc('accept_invite', { p_secret: secrets[who] }));
  assert.match((await admin.rpc('accept_invite', { p_secret: secrets.admin })).error.message, /not valid/);
  assert.equal(ok(await member.from('organization_members').select('user_id,role').eq('org_id', org)).length, 4);
  assert.equal(ok(await outsider.from('organizations').select('id')).length, 0);

  // Company work is shared; private work stays private; viewers only read.
  ok(await member.from('saved_work').insert({ tool: 'coating', name: 'Shared AR', data: { l: [] }, org_id: org }).select('id').single());
  ok(await member.from('saved_work').insert({ tool: 'studio', name: 'Private', data: {} }).select('id').single());
  assert.equal(ok(await admin.from('saved_work').select('name')).map(r => r.name).join('|'), 'Shared AR');
  assert.equal((await viewer.from('saved_work').insert({ tool: 'atlas', name: 'v', data: {}, org_id: org }).select().single()).error.code, '42501');
  assert.equal(ok(await viewer.from('saved_work').select('id').eq('org_id', org)).length, 1);
  assert.equal(ok(await outsider.from('saved_work').select('id')).length, 0);

  // Following the work: versions, notes, the company key, and who changed it last.
  const item = ok(await member.from('saved_work').select('id,revision').eq('org_id', org))[0];
  ok(await admin.from('saved_work').update({ data: { l: [1] } }).eq('id', item.id).select('id'));
  assert.equal(ok(await viewer.from('saved_work').select('updated_by').eq('id', item.id).single()).updated_by, admin.uid);
  assert.equal(ok(await viewer.from('saved_work_versions').select('number,saved_by').eq('work_id', item.id).order('number', { ascending: false })).map(v => v.number + v.saved_by).join(), `2${admin.uid},1${member.uid}`);
  assert.equal(ok(await outsider.from('saved_work_versions').select('number')).length, 0);
  ok(await member.from('work_notes').insert({ work_id: item.id, body: { c: 1 } }).select('id').single());
  assert.equal((await viewer.from('work_notes').insert({ work_id: item.id, body: {} }).select().single()).error.code, '42501');
  assert.equal(ok(await outsider.from('work_notes').select('id')).length, 0);
  assert.equal((await member.from('organization_keys').insert({ org_id: org, generation: 1, wrapped: {} }).select().single()).error.code, '42501');
  ok(await admin.from('organization_keys').insert({ org_id: org, generation: 1, wrapped: { v: 1 } }).select('generation').single());
  assert.match((await owner.from('organization_keys').insert({ org_id: org, generation: 1, wrapped: {} }).select().single()).error.message, /changed meanwhile/);

  // Roles: members cannot change roles; admins cannot touch owners; the last owner stays.
  assert.equal(ok(await member.from('organization_members').update({ role: 'admin' }).eq('org_id', org).select('user_id')).length, 0);
  assert.equal(ok(await admin.from('organization_members').update({ role: 'admin' }).eq('user_id', owner.uid).select('user_id')).length, 0);
  assert.ok((await owner.from('organization_members').delete().eq('org_id', org).eq('user_id', owner.uid)).error, 'the last owner cannot leave');
  ok(await admin.from('organization_members').update({ role: 'member' }).eq('org_id', org).eq('user_id', viewer.uid).select('role'));

  // The profile: admins edit it, members cannot.
  assert.equal(ok(await member.from('organizations').update({ name: 'Hijack' }).eq('id', org).select('id')).length, 0);
  assert.equal(ok(await admin.from('organizations').update({ name: 'Thin Films AG' }).eq('id', org).select('name'))[0].name, 'Thin Films AG');

  // Removing a member ends their access at once.
  ok(await admin.from('organization_members').delete().eq('org_id', org).eq('user_id', viewer.uid));
  assert.equal(ok(await viewer.from('saved_work').select('id')).length, 0);

  // The bundle of "Download my data" lists the companies and the company work the person saved.
  const companies = ok(await member.from('organizations').select('id,name'));
  const bundle = K.exportBundle({ id: member.uid, email: 'member@test.invalid' }, null, ok(await member.from('saved_work').select('*')), companies.map(c => ({ ...c, role: 'member' })));
  assert.equal(bundle.companies.map(c => c.name).join('|'), 'Thin Films AG');
  assert.equal(bundle.saved_work.filter(r => r.company === org).length, 1);

  // Deleting the company removes its members and work for everyone.
  ok(await owner.from('organizations').delete().eq('id', org));
  const left = await mock('orgs');
  assert.equal(left.orgs.length + left.members.length + left.invites.length, 0);
  assert.equal((await mock('rows')).map(r => r.name).join('|'), 'Private');
});
