// Accounts in the real pages, in Chromium, against the local mock of the accounts project.
//   node website/scripts/check-accounts-ui.mjs        (needs Node Playwright and its Chromium)
// Checks: guests can edit locally, while exports require sign-in and no guest request reaches Auth.
// sign-up with email confirmation; opt-in; import of local work; save and open in Studio,
// Coatings and Atlas; two-factor; sign-in with GitHub (PKCE); safe return pages; export;
// sign-out; deletion; the frame guard; phone width.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { console.log(JSON.stringify({ status: 'skipped', reason: 'Node Playwright not installed' })); process.exit(0); }

const here = path.dirname(fileURLToPath(import.meta.url)), site = path.resolve(here, '..');
const PORT = 8790 + Math.floor(Math.random() * 100), BASE = `http://127.0.0.1:${PORT}`, MOCK = 'http://127.0.0.1:8775';
const py = process.platform === 'win32' ? 'python' : 'python3';
const kids = [spawn(py, ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: site, stdio: 'ignore' }),
  spawn(py, [path.join(here, 'accounts_mock_server.py')], { stdio: 'ignore' })];
const stop = () => kids.forEach(k => k.kill());
process.on('exit', stop);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) console.log('FAIL', name, detail); };

// node:http rather than fetch: undici trips over Python's HTTP/1.0 servers.
const get = url => new Promise((resolve, reject) => {
  http.get(url, { agent: false }, res => { let b = ''; res.setEncoding('utf8'); res.on('data', c => { b += c; }); res.on('end', () => resolve(b)); }).on('error', reject);
});
async function waitUp(url) {
  for (let i = 0; i < 50; i++) { try { await get(url); return; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('not up: ' + url);
}
const mock = async p => JSON.parse(await get(MOCK + '/mock/' + p));

try {
  await waitUp(BASE + '/index.html'); await waitUp(MOCK + '/mock/log');
  await mock('reset');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const requests = [];
  page.on('request', r => requests.push(r.url()));

  const unlock = async (target, create = true, value = 'local test fixture no real secrets') => {
    const d = target.locator('.acct-vault');
    await d.locator('input').first().fill(value);
    if (create) await d.locator('input').last().fill(value);
    await d.locator('button[type=submit]').click();
    await d.waitFor({ state: 'detached' });
  };
  const guestClick = async (view, selector) => {
    const button = view.locator(selector);
    await button.evaluate(n => { if (!n.classList.contains('acct-locked')) throw new Error('Unbound export ' + n.id); });
    await button.evaluate(n => n.click());
    const offer = view.locator('.acct-export-prompt');
    await offer.waitFor({ state: 'visible', timeout: 5000 });
    check('guest must sign in for ' + selector, /Sign in to export/.test(await offer.textContent()));
    await offer.locator('button').click();
    await offer.waitFor({ state: 'detached' });
  };
  await page.goto(BASE + '/play.html?founder');
  check('Grid direct link shows sign-in for guests', await page.isVisible('#access-login') &&
    await page.getAttribute('#access-login', 'href') === 'account.html?next=play.html');
  check('guest never loads Grid', !requests.some(url => /\/grid(?:-api|-wall|-space)?\.js/.test(url)));
  let guestFiles = 0;
  const countGuest = () => guestFiles++;
  page.on('download', countGuest);
  await page.goto(BASE + '/coating.html');
  await page.waitForFunction(() => location.hash.startsWith('#d='));
  await page.click('#edit-export');
  for (const id of ['#save-json', '#save-csv', '#copy']) await guestClick(page, id);
  await page.locator('.acct-menu a').hover();
  const linkBack = new URL(await page.locator('.acct-menu a').getAttribute('href'), BASE);
  check('design never appears in request to the account page', linkBack.search === '?next=coating.html' && linkBack.hash.startsWith('#return='));
  await page.click('#report');
  await page.waitForURL(/coating-report/);
  await page.waitForSelector('#print.acct-locked:enabled');
  await guestClick(page, '#print');
  await page.goto(BASE + '/atlas.html');
  await page.waitForSelector('#spec-csv.acct-locked');
  for (const id of ['#spec-csv', '#spec-png', '#map-png']) await guestClick(page, id);
  // ---- signed out: the tools still work
  await page.goto(BASE + '/studio.html'); await page.waitForTimeout(800);
  check('signed out: header shows "Sign in"', await page.locator('.acct-menu a', { hasText: 'Sign in' }).isVisible());
  check('signed out: no account buttons in Studio', (await page.locator('#account-work .acct-work').count()) === 0);
  check('signed out: no request to the accounts service', !requests.some(u => u.startsWith(MOCK)));
  check('signed out: the Supabase client is not loaded', !requests.some(u => u.includes('vendor/supabase.js')));
  for (const id of ['#project-save', '#figure-save', '#gds-download', '#code-download', '#code-copy']) await guestClick(page, id);
  await page.click('#notes-open');
  const notes = page.frameLocator('#notes-frame');
  await guestClick(notes, '#notes-export');
  await notes.locator('#note-new').click();
  await guestClick(notes, '#note-save-text');
  await notes.locator('[data-add=drawing]').click();
  await guestClick(notes, 'button:has-text("Save PNG")');
  await page.click('#notes-close');
  check('no guest downloads', guestFiles === 0);
  page.off('download', countGuest);
  await page.goto(BASE + '/index.html');
  await page.evaluate(() => new Promise(resolve => { const r = indexedDB.deleteDatabase('elyvris-notes'); r.onsuccess = resolve; }));
  await page.goto(BASE + '/studio.html');
  // A local project to import later.
  await page.evaluate(() => localStorage.setItem('elyvris-studio-project-v1', JSON.stringify({ format: 'elyvris-studio-project', version: 1, saved: '2026-12-15T10:00:00Z', shapes: [{ type: 'box', material: 'TiO2', x: 0, y: 0, z: 0, sx: 100, sy: 100, sz: 100 }], settings: { wavelength_nm: 633, meep_unit_um: 1 } })));
  await page.click('.acct-menu a');
  await page.waitForURL(/account\.html\?next=studio\.html/);
  check('sign-in mode hides the sign-up consent', await page.locator('#consent-row').isHidden());

  // ---- sign-up and confirmation
  await page.click('#tab-up');
  await page.fill('#in-email', 'ada@test.invalid');
  await page.fill('#in-password', 'short');
  await page.click('#b-email');
  check('sign-up: short password refused in the page', /12 characters/.test(await page.textContent('#acct-status')));
  await page.fill('#in-password', 'violet beam through thin films');
  await page.click('#b-email');
  check('sign-up: consent to the privacy notice required', /privacy notice/.test(await page.textContent('#acct-status')));
  await page.check('#in-consent');
  await page.click('#b-email');
  await page.waitForSelector('#v-sent:not([hidden])');
  check('sign-up: asks to confirm the email', /confirmation link/.test(await page.textContent('#sent-text')));
  const letter = await mock('mail?email=ada@test.invalid');
  await page.goto(`${BASE}/account.html?token_hash=${letter.token_hash}&type=signup`);
  await page.waitForSelector('#v-home:not([hidden])');
  check('confirmation link signs in', (await page.textContent('#who-email')) === 'ada@test.invalid');
  check('the link is removed from the address', !page.url().includes('token_hash'));
  const stored = await page.evaluate(() => ({ s: !!sessionStorage.getItem('elyvris-account'), l: !!localStorage.getItem('elyvris-account') }));
  check('session in sessionStorage only (not "keep me signed in")', stored.s && !stored.l, JSON.stringify(stored));
  check('no cookies', (await ctx.cookies()).length === 0);

  // ---- opt-in and import
  check('only one two-factor button shows', (await page.locator('#b-mfa-on').isVisible()) !== (await page.locator('#b-mfa-off').isVisible()));
  check('saving is off until chosen', !(await page.isChecked('#in-saving')));
  check('news by email is off until chosen', !(await page.isChecked('#in-news')));
  await page.check('#in-news');
  await page.waitForFunction(() => /^On since/.test(document.getElementById('news-since').textContent));
  await page.uncheck('#in-news');
  await page.waitForFunction(() => document.getElementById('news-since').textContent === 'Off.');
  check('news choice does not turn saving on', !(await page.isChecked('#in-saving')));
  await page.check('#in-saving');
  await page.waitForSelector('#import:not([hidden])');
  check('import offers the local Studio project', /Studio: Studio project/.test(await page.textContent('#import-list')));
  await page.click('#b-import');
  await unlock(page);
  await page.waitForSelector('#work-list li');
  check('imported project listed as saved work', /Studio import/.test(await page.textContent('#work-list')));
  check('local copy kept', await page.evaluate(() => !!localStorage.getItem('elyvris-studio-project-v1')));

  await page.goto(BASE + '/play.html');
  await page.waitForSelector('#wall');
  check('verified account can start Grid but private sector stays locked', await page.isHidden('#spaceShell'));
  // ---- Studio: save and open
  await page.goto(BASE + '/studio.html'); await page.waitForSelector('#account-work .acct-work:not([hidden]) button');
  check('signed in: account menu shows', await page.locator('.acct-menu button').isVisible());
  const file = async (selector, suffix) => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator(selector).evaluate(el => el.click())]);
    const data = fs.readFileSync(await download.path());
    check('signed in: ' + suffix + ' file from ' + selector, download.suggestedFilename().endsWith(suffix) && data.length > 10);
    return data;
  };
  // Local downloads need a verified user, even if a cached session looks valid.
  const userEndpoint = MOCK + '/auth/v1/user';
  await page.route(userEndpoint, r => r.fulfill({ status: 401, headers: { 'Access-Control-Allow-Origin': '*' },
    json: { code: 'bad_jwt', message: 'Session unavailable' } }));
  await page.locator('#project-save').evaluate(el => el.click());
  await page.waitForSelector('.acct-export-prompt');
  check('server refusal blocks export despite cached sign-in', await page.locator('.acct-export-prompt').isVisible());
  await page.locator('.acct-export-prompt button').click();
  await page.unroute(userEndpoint);
  await file('#project-save', '.json');
  await page.click('#edit-code');
  await file('#code-download', '.py');
  await file('#figure-save', '.png');
  await page.click('#tab-gds');
  await file('#gds-download', '.gds');
  page.on('dialog', d => d.accept());
  await page.click('#account-work button:has-text("Save to account")');
  await page.fill('.acct-dialog input', 'Anapole metasurface');
  await page.click('.acct-dialog button:has-text("Save")');
  await unlock(page);
  await page.waitForFunction(() => /Saved “Anapole metasurface”/.test(document.body.innerText));
  check('Studio: saved to the account', (await mock('rows')).some(r => r.tool === 'studio' && r.name === 'Anapole metasurface'));
  await page.click('#account-work button:has-text("From account")');
  await page.click('.acct-dialog .acct-pick:has-text("Anapole metasurface")');
  await unlock(page, false);
  await page.waitForFunction(() => /Opened .*Anapole metasurface/.test(document.body.innerText));
  check('Studio: opened from the account', true);

  // ---- Coatings: save a non-default draft, then open through the account page link
  await page.goto(BASE + '/coating.html'); await page.waitForSelector('#account-work .acct-work:not([hidden]) button');
  await page.fill('#angle', '17');
  await page.locator('#angle').dispatchEvent('change');
  await page.click('#account-work button:has-text("Save to account")');
  await page.fill('.acct-dialog input', 'Broadband AR');
  await page.click('.acct-dialog button:has-text("Save")');
  await unlock(page);
  await page.waitForFunction(() => /Saved “Broadband AR”/.test(document.body.innerText));
  const coat = (await mock('rows')).find(r => r.tool === 'coating');
  check('Coatings: stored only ciphertext', coat?.data.elyvris_vault === 1 && !coat.data.l && !!coat.data.ciphertext);
  await page.click('#account-work button:has-text("Save to account")');
  await page.click('.acct-dialog button:has-text("Save changes")');
  await unlock(page, false, 'incorrect passphrase for this draft');
  await page.waitForSelector('.acct-dialog [role=alert]');
  check('wrong work phrase cannot overwrite an encrypted item', (await mock('rows')).find(r => r.id === coat.id).revision === coat.revision);
  await page.click('.acct-dialog button:has-text("Save changes")');
  await unlock(page, false);
  await page.waitForFunction(() => !document.querySelector('.acct-dialog'));
  check('verified edits get a new revision and ciphertext', (await mock('rows')).some(r => r.id === coat.id &&
    r.revision === coat.revision + 1 && r.data.ciphertext !== coat.data.ciphertext));
  await page.click('#edit-export');
  await file('#save-json', '.json');
  await file('#save-csv', '.csv');
  await page.goto(BASE + '/coating.html?account-open=' + coat.id);
  await unlock(page, false);
  await page.waitForFunction(() => document.getElementById('angle').value === '17' &&
    /Opened/.test(document.getElementById('status').textContent) && !location.search.includes('account-open'));
  check('Coatings: opened by link from the account page', /Opened “Broadband AR”/.test(await page.textContent('#status')));

  // ---- Atlas
  await page.goto(BASE + '/atlas.html'); await page.waitForSelector('#account-work .acct-work:not([hidden]) button', { timeout: 15000 });
  await page.click('#account-work button:has-text("Save to account")');
  await page.click('.acct-dialog button:has-text("Save")');
  await unlock(page);
  await page.waitForFunction(() => !document.querySelector('.acct-dialog'));
  const atl = (await mock('rows')).find(r => r.tool === 'atlas');
  check('Atlas: encrypted view saved', atl?.data.elyvris_vault === 1 && !atl.data.p);
  await file('#spec-csv', '.csv');
  await file('#spec-png', '.png');

  // ---- export
  await page.goto(BASE + '/account.html'); await page.waitForSelector('#v-home:not([hidden])');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#b-export')]);
  const exported = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  check('export holds account and all saved work', exported.kind === 'elyvris-account-export' && exported.saved_work.length === 4 && exported.account.email === 'ada@test.invalid', exported.saved_work.length);

  check('account export keeps content encrypted', exported.saved_work.every(r => r.data.elyvris_vault === 1));
  // ---- two-factor
  await page.click('#b-mfa-on');
  await page.waitForSelector('#mfa-enrol:not([hidden])');
  await page.fill('#enrol-code', (await mock('totp?email=ada@test.invalid')).code);
  await page.click('#f-enrol button[type=submit]');
  await page.waitForFunction(() => /is on/.test(document.getElementById('acct-status').textContent));
  check('two-factor turned on', /^On/.test(await page.textContent('#mfa-state')));

  // ---- sign out, sign in again with the code; return page is safe
  await page.goto(BASE + '/account.html#signout'); await page.waitForSelector('#v-signout:not([hidden])');
  await page.click('#so-go'); await page.waitForSelector('#v-signin:not([hidden])');
  check('signed out: session gone', await page.evaluate(() => !sessionStorage.getItem('elyvris-account')));
  check('sign-out keeps local work unless asked', await page.evaluate(() => !!localStorage.getItem('elyvris-studio-project-v1')));
  await page.goto(BASE + '/account.html?next=' + encodeURIComponent('https://evil.example/'));
  await page.fill('#in-email', 'ada@test.invalid'); await page.fill('#in-password', 'wrong password here');
  await page.click('#b-email');
  await page.waitForFunction(() => /wrong/.test(document.getElementById('acct-status').textContent));
  check('wrong password: generic message', /email or the password is wrong/.test(await page.textContent('#acct-status')));
  await page.fill('#in-password', 'violet beam through thin films'); await page.click('#b-email');
  await page.waitForSelector('#v-mfa:not([hidden])');
  check('two-factor asked at sign-in', true);
  await page.goto(BASE + '/studio.html');
  await page.locator('#project-save').evaluate(el => el.click());
  await page.waitForSelector('.acct-export-prompt');
  check('partial two-factor session cannot export', /Finish signing in/.test(await page.textContent('.acct-export-prompt')));
  await page.goto(BASE + '/account.html');
  await page.waitForSelector('#v-mfa:not([hidden])');
  await page.fill('#mfa-code', (await mock('totp?email=ada@test.invalid')).code); await page.click('#f-mfa button[type=submit]');
  await page.waitForSelector('#v-home:not([hidden])');
  check('an outside return address is ignored', page.url().startsWith(BASE + '/account.html'));

  // ---- deletion needs a recent sign-in
  await mock('age-sign-in');
  await page.evaluate(() => sessionStorage.removeItem('elyvris-account-next'));
  await page.reload(); await page.waitForSelector('#v-home:not([hidden])');
  await page.evaluate(async () => { await (await window.AccountClient.auth()).refreshSession(); });
  await page.click('#b-delete'); await page.fill('#delete-confirm', 'delete'); await page.click('#f-delete button[type=submit]');
  await page.waitForSelector('#v-signin:not([hidden])');
  check('deletion with an old sign-in asks to sign in again', /sign in again/.test(await page.textContent('#acct-status')));
  await page.fill('#in-email', 'ada@test.invalid'); await page.fill('#in-password', 'violet beam through thin films'); await page.click('#b-email');
  await page.waitForSelector('#v-mfa:not([hidden])');
  await page.fill('#mfa-code', (await mock('totp?email=ada@test.invalid')).code); await page.click('#f-mfa button[type=submit]');
  await page.waitForSelector('#v-home:not([hidden])');
  await page.click('#b-delete'); await page.fill('#delete-confirm', 'delete'); await page.click('#f-delete button[type=submit]');
  await page.waitForFunction(() => /deleted/.test(document.getElementById('acct-status').textContent));
  check('account and saved work deleted', (await mock('rows')).length === 0);

  // ---- GitHub with PKCE: back on the account page with no code left in the address
  await page.goto(BASE + '/account.html?next=coating.html');
  await page.click('[data-provider=github]');
  await page.waitForSelector('#v-home:not([hidden])');
  check('GitHub sign-in (PKCE) works', (await page.textContent('#who-email')) === 'github-user@test.invalid');
  check('no code or token left in the address', !/code=|access_token/.test(page.url()));
  const authz = (await mock('log')).find(l => l.path === '/auth/v1/authorize');
  check('authorize used S256', authz && authz.query.code_challenge_method.toLowerCase() === 's256');
  check('GitHub uses only the default sign-in permissions', authz && !authz.query.scopes && !authz.query.scope);

  // ---- business accounts: create a company, invite by link, join in another browser, share a design
  // `page` is signed in as github-user@test.invalid (from the GitHub step above).
  await page.goto(BASE + '/account.html'); await page.waitForSelector('#v-home:not([hidden])');
  if (!(await page.isChecked('#in-saving'))) { await page.check('#in-saving'); await page.waitForTimeout(300); }
  await page.click('#org-new summary');
  await page.fill('#org-name', 'Thin Films GmbH'); await page.fill('#org-country', 'de'); await page.fill('#org-vat', 'DE 123 456 789');
  await page.click('#f-org-new button[type=submit]');
  await page.waitForSelector('.acct-org h3');
  check('company created, creator is owner', (await page.textContent('.acct-org')).includes('Your role: Owner') && (await page.textContent('.acct-org')).includes('VAT DE123456789'));
  await page.fill('.acct-org input[type=email]', 'colleague@test.invalid');
  await page.click('.acct-org button:has-text("Make an invitation link")');
  const link = await (await page.waitForSelector('.acct-invite-link input')).inputValue();
  check('invitation link carries its secret in the fragment', /\/account\.html#invite=[0-9a-f]{64}$/.test(link), link.replace(/[0-9a-f]{64}/, '<secret>'));
  check('open invitation listed', /colleague@test\.invalid · Member/.test(await page.textContent('.acct-org')));

  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p3 = await ctx2.newPage();
  p3.on('pageerror', e => errors.push('second browser: ' + e.message));
  const reqs3 = [];
  p3.on('request', r => reqs3.push(r.url()));
  await p3.goto(link); await p3.waitForSelector('#v-signin:not([hidden])');
  check('invitation: the secret leaves the address at once', !p3.url().includes('invite='));
  check('invitation: no request carried the secret', !reqs3.some(u => u.includes(link.split('#invite=')[1])));
  check('invitation: signed-out visitor is told to sign in with the invited address', /invitation to work together/.test(await p3.textContent('#acct-status')));
  await p3.click('#tab-up'); await p3.fill('#in-email', 'colleague@test.invalid'); await p3.fill('#in-password', 'violet beam through thin films');
  await p3.check('#in-consent'); await p3.click('#b-email'); await p3.waitForSelector('#v-sent:not([hidden])');
  const letter2 = await mock('mail?email=colleague@test.invalid');
  await p3.goto(`${BASE}/account.html?token_hash=${letter2.token_hash}&type=signup`);
  await p3.waitForSelector('#v-home:not([hidden])');
  check('after confirming, the invitation waits to be accepted', await p3.locator('#join').isVisible());
  await p3.click('#b-join');
  await p3.waitForSelector('.acct-org h3');
  check('joined as member', (await p3.textContent('.acct-org')).includes('Your role: Member') && /github-user@test\.invalid/.test(await p3.textContent('.acct-org')));
  check('members do not see invitation tools', (await p3.locator('.acct-org button:has-text("Make an invitation link")').count()) === 0);
  await p3.check('#in-saving'); await p3.waitForTimeout(300);
  await p3.goto(BASE + '/coating.html'); await p3.waitForSelector('#account-work .acct-work:not([hidden]) button');
  await p3.click('#account-work button:has-text("Save to account")');
  await p3.waitForSelector('.acct-dialog select');
  check('save dialog offers My work and the company', (await p3.locator('.acct-dialog select option').allTextContents()).join('|') === 'My work|Thin Films GmbH (shared with its members)');
  await p3.selectOption('.acct-dialog select', { label: 'Thin Films GmbH (shared with its members)' });
  await p3.fill('.acct-dialog input', 'Team AR');
  await p3.click('.acct-dialog button:has-text("Save")');
  await p3.waitForFunction(() => /no passphrase yet/.test(document.body.innerText));
  check('a member cannot save before an owner chose the company passphrase', !(await mock('rows')).some(r => r.org_id));
  await page.goto(BASE + '/team.html'); await page.click('#gate-actions button');
  const chosen = page.locator('.acct-company-key');
  await chosen.locator('input').first().fill('separate workspace test fixture'); await chosen.locator('input[type=checkbox]').check();
  await chosen.locator('button[type=submit]').click(); await chosen.waitFor({ state: 'detached' });
  await p3.click('#account-work button:has-text("Save to account")'); await p3.waitForSelector('.acct-dialog select');
  await p3.selectOption('.acct-dialog select', { label: 'Thin Films GmbH (shared with its members)' });
  await p3.fill('.acct-dialog input', 'Team AR'); await p3.click('.acct-dialog button:has-text("Save")');
  await unlock(p3, false, 'separate workspace test fixture');
  await p3.waitForFunction(() => /Saved “Team AR” to Thin Films GmbH/.test(document.body.innerText));
  check('saved into the company', (await mock('rows')).some(r => r.name === 'Team AR' && r.org_id));
  await page.goto(BASE + '/coating.html'); await page.waitForSelector('#account-work .acct-work:not([hidden]) button');
  await page.click('#account-work button:has-text("From account")');
  await page.waitForSelector('.acct-dialog .acct-pick');
  check('the owner sees the colleague\'s design under the company', /Team AR/.test(await page.textContent('.acct-dialog')) && /Thin Films GmbH ·/.test(await page.textContent('.acct-dialog')));
  await page.click('.acct-dialog .acct-pick:has-text("Team AR")');
  await page.waitForFunction(() => /Opened .*Team AR/.test(document.body.innerText));
  check('a colleague opens company work without typing the passphrase again', true);
  await ctx2.close();

  // ---- account-open from the account list must target Notes, not the Studio project
  await page.goto(BASE + '/studio.html#notes');
  await notes.locator('#note-new').click();
  await notes.locator('#note-title').fill('Sensitive notebook title');
  await notes.locator('#account-work-note button:has-text("Save to account")').click();
  await notes.locator('.acct-dialog button:has-text("Save")').click();
  await unlock(notes);
  await notes.locator('.acct-dialog').waitFor({ state: 'detached' });
  const entry = (await mock('rows')).find(r => r.tool === 'notes');
  check('note title is private by default', entry && !JSON.stringify(entry).includes('Sensitive notebook title'));
  await page.goto(BASE + '/account.html');
  await page.click('#work-list a[href*="' + entry.id + '"]');
  await unlock(notes, false);
  await notes.locator('#note-title').waitFor({ state: 'visible' });
  check('account link opens one decrypted note', await notes.locator('#note-title').inputValue() === 'Sensitive notebook title' &&
    await notes.locator('.acct-vault').count() === 0 && await page.locator('.acct-vault').count() === 0);

  // ---- frame guard: framed by another origin, the page does nothing
  const other = await ctx.newPage();
  await other.setContent(`<iframe src="${BASE}/account.html" width="800" height="600"></iframe>`);
  const frame = await (await other.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('#v-blocked:not([hidden])');
  check('framed account page shows no forms', await frame.locator('#v-signin').isHidden());

  // Public status can have email enabled without delivery configured. Hide unready methods.
  const liveView = await browser.newPage();
  let github = false;
  await liveView.route('https://*.supabase.co/**', route => route.fulfill({ json: {
    external: { google: false, github, email: true }, mailer_autoconfirm: false, disable_signup: false
  }, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey' } }));
  await liveView.goto(BASE + '/account.html?accounts=live');
  await liveView.waitForSelector('#v-pending:not([hidden])');
  check('no providers ready: do not solicit a password', await liveView.locator('#f-email').isHidden());
  github = true;
  await liveView.goto(BASE + '/account.html?accounts=live');
  await liveView.waitForSelector('[data-provider=github]:visible');
  check('only the configured provider appears', await liveView.locator('#f-email').isHidden() && await liveView.locator('[data-provider=google]').isHidden());
  await liveView.close();

  // ---- phone width
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await phone.newPage();
  for (const name of ['index.html', 'studio.html', 'coating.html', 'atlas.html', 'account.html', 'team.html', 'privacy.html']) {
    await p2.goto(BASE + '/' + name); await p2.waitForTimeout(400);
    const over = await p2.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`390 px: no horizontal overflow on ${name}`, over <= 0, over);
  }
  await p2.goto(BASE + '/account.html'); await p2.screenshot({ path: path.join(os.tmpdir(), 'elyvris-account-390.png') });
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  results.push({ name: 'run', ok: false, detail: String(e && e.stack || e).slice(0, 600) });
  console.log('FAIL', e);
} finally { stop(); }

const failed = results.filter(r => !r.ok);
console.log(JSON.stringify({ status: failed.length ? 'failed' : 'passed', check: 'accounts in the browser', passed: results.length - failed.length, failed: failed.length }));
process.exit(failed.length ? 1 : 0);
