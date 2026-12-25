'use strict';
// Elyvris accounts: the connection to the accounts project and the saved-work calls.
// The Supabase client (vendor/supabase.js, pinned and hash-checked) is loaded only when it is needed:
// on the account page, or on a tool page when someone is already signed in in this browser.
(() => {
  const C = window.ACCOUNT_CONFIG, K = window.AccountCore;
  const vault = () => window.AccountVault;
  const VENDOR = 'vendor/supabase.js?v=2.119.2';
  const VENDOR_SRI = 'sha384-A97u3Qnt9GZHURO9YJZRe7VQgGUeFzcv6I1oIGnUTxQrCxnpQMwR0/G8F2zt9abZ';
  const REMEMBER = 'elyvris-account-remember';
  const LIST = 'id,tool,name,format_version,client_id,revision,created_at,updated_at,org_id,saved_by,updated_by';

  // ---------- where the session is kept ----------
  // By default in sessionStorage: it ends when the tab closes. "Keep me signed in on this device" uses
  // localStorage instead. No cookies. The password is never stored.
  const memory = new Map();
  const remembered = () => { try { return localStorage.getItem(REMEMBER) === '1'; } catch (_) { return false; } };
  const box = () => { try { return remembered() ? localStorage : sessionStorage; } catch (_) { return null; } };
  const storage = {
    getItem(k) { const b = box(); try { return b ? b.getItem(k) : (memory.get(k) ?? null); } catch (_) { return memory.get(k) ?? null; } },
    setItem(k, v) {
      // Only Supabase credentials are needed after PKCE. Discard third-party tokens.
      if (k === C.storageKey) {
        const session = JSON.parse(v);
        delete session.provider_token;
        delete session.provider_refresh_token;
        v = JSON.stringify(session);
      }
      const b = box(); try { if (b) b.setItem(k, v); else memory.set(k, v); } catch (_) { memory.set(k, v); }
    },
    removeItem(k) {
      memory.delete(k);
      for (const name of ['localStorage', 'sessionStorage']) { try { window[name].removeItem(k); } catch (_) { /* unavailable */ } }
    }
  };
  // Switch between the two places, moving what is already kept.
  function setRemember(on) {
    let from, to;
    try { from = remembered() ? localStorage : sessionStorage; to = on ? localStorage : sessionStorage; } catch (_) { return; }
    if (from !== to) {
      for (let i = from.length - 1; i >= 0; i--) {
        const k = from.key(i);
        if (k === C.storageKey || k === C.storageKey + '-code-verifier') { to.setItem(k, from.getItem(k)); from.removeItem(k); }
      }
    }
    try { on ? localStorage.setItem(REMEMBER, '1') : localStorage.removeItem(REMEMBER); } catch (_) { /* unavailable */ }
  }
  // Who seems signed in here, without any network call (for the header). The server decides access.
  const storedUser = () => C && C.enabled ? K.storedUser(storage.getItem(C.storageKey)) : null;

  // ---------- the client ----------
  let clientPromise = null;
  function client(options) {
    if (!C || !C.enabled) return Promise.reject(Object.assign(new Error('Accounts are not open yet.'), { code: 'not_configured' }));
    if (!clientPromise) {
      clientPromise = new Promise((resolve, reject) => {
        if (window.supabase && window.supabase.createClient) { resolve(); return; }
        const s = document.createElement('script');
        s.src = VENDOR; s.integrity = VENDOR_SRI; s.crossOrigin = 'anonymous';
        s.onload = resolve; s.onerror = () => reject(new Error('network: the account client could not load'));
        document.head.append(s);
      }).then(() => window.supabase.createClient(C.url, C.key, {
        auth: { flowType: 'pkce', storageKey: C.storageKey, storage, persistSession: true, autoRefreshToken: true,
          detectSessionInUrl: !!(options && options.detectSessionInUrl) }
      }));
      clientPromise.catch(() => { clientPromise = null; });
    }
    return clientPromise;
  }
  const auth = async () => (await client()).auth;
  const db = async table => (await client()).from(table);
  async function run(query) {
    const r = await query;
    if (r.error) throw r.error;
    return r.data;
  }

  // ---------- account ----------
  async function session() { const { data } = await (await auth()).getSession(); return data.session || null; }
  // The signed-in person, checked with the server. Null when the session is gone.
  async function user() {
    if (!await session()) return null;
    const { data, error } = await (await auth()).getUser();
    return error ? null : data.user;
  }
  // { current, next }: 'aal2' is needed once two-factor is on.
  async function level() { const { data, error } = await (await auth()).mfa.getAuthenticatorAssuranceLevel(); if (error) throw error; return data; }
  // Match a server-verified identity and its MFA level to the same session throughout.
  async function verifiedAccess() {
    if (!storedUser()) return { reason: 'guest' };
    const current = await session();
    if (!current) return { reason: 'guest' };
    const { data, error } = await (await auth()).getUser(current.access_token);
    if (error && (!error.status || error.status >= 500)) throw error;
    const person = data?.user;
    if (error || !person?.email_confirmed_at || person.is_anonymous || person.id !== current.user.id) {
      return { reason: 'guest' };
    }
    const assurance = await level();
    const needsMfa = person.factors?.some(f => f.status === 'verified') || assurance.nextLevel === 'aal2';
    if (needsMfa && assurance.currentLevel !== 'aal2') return { reason: 'mfa' };
    if ((await session())?.access_token !== current.access_token) return { reason: 'guest' };
    // Only the fresh getUser response can grant a finish. Never trust a saved
    // session's copy of app_metadata or the user's editable user_metadata.
    return { id: person.id, expiresAt: current.expires_at, studioLustre: person.app_metadata?.studio_lustre === true };
  }

  async function signOut(scope) {
    if (vault()) await vault().forget();   // the company keys kept in this browser go first, also when the service cannot be reached
    const { error } = await (await auth()).signOut({ scope: scope || 'local' });
    if (error && error.status !== 401) throw error;
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith('elyvris-account-linked-') || key === 'elyvris-account-next') sessionStorage.removeItem(key);
      }
    } catch (_) {}
  }

  const SETTINGS = 'save_to_account,consented_at,imported_at,news_opt_in,news_consented_at,updated_at';
  async function settings() { return run((await db('account_settings')).select(SETTINGS).maybeSingle()); }
  async function setSettings(fields) {
    const s = await session(); if (!s) throw new Error('not signed in');
    return run((await db('account_settings')).upsert({ user_id: s.user.id, ...fields }, { onConflict: 'user_id' })
      .select(SETTINGS).single());
  }

  // ---------- saved work ----------
  // A company can have 2,000 files, above the API's default row limit.
  async function pages(columns, tool, userId, orgId) {
    const rows = [], limit = userId ? 20 : orgId ? 100 : 500;
    for (let offset = 0; ; offset += limit) {
      let q = (await db('saved_work')).select(columns).order('updated_at', { ascending: false }).order('id');
      if (tool) q = q.eq('tool', tool);
      if (userId) q = q.eq('user_id', userId);
      if (orgId) q = q.eq('org_id', orgId);
      const page = await run(q.range(offset, offset + limit - 1));
      rows.push(...page);
      if (page.length < limit) return rows;
    }
  }
  const list = tool => pages(LIST, tool);
  const scope = (org, uid) => org ? 'org:' + org : 'user:' + uid;
  const raw = async id => run((await db('saved_work')).select('*').eq('id', id).single());
  async function sameUser(uid) {
    if (!uid || (await session())?.user.id !== uid) throw new Error('sign in again');
  }

  // ---------- the company key ----------
  const place = (org, tool) => ['work', tool, org];
  const keyRow = async org => (await run((await db('organization_keys')).select('org_id,generation,wrapped,host_box,created_by,created_at').eq('org_id', org)
    .order('generation', { ascending: false }).limit(1)))[0] || null;
  const hours = () => remembered() ? 24 * 30 : 12;
  const boxPlace = (project, gen) => ['project-keys', project, gen];
  // The keys of a shared project, for the people of its host company: opened with the company key.
  async function hostKeys(space, row, quiet) {
    if (!space || !space.project || space.guest || !row || !row.host_box) return null;
    try {
      const k = await companyKey(space.host_id, row.host_box.gen, quiet);
      return k && vault().unpackKeys((await vault().open(row.host_box, k.key, boxPlace(space.id, row.generation))).keys);
    } catch (e) { if (e && e.code === 'vault_cancel') throw e; return null; }   // then the project passphrase is asked
  }
  // The key of a company or project, of one generation or the newest. Asks for the passphrase when this browser does not have it.
  // quiet: never ask; the answer is then null.
  async function companyKey(org, gen, quiet) {
    const uid = (await session())?.user.id;
    if (!uid) throw new Error('sign in again');
    if (gen) { const key = await vault().kept(uid, org, gen); if (key) return { gen, key }; }
    const row = await keyRow(org);
    if (row && !gen) { const key = await vault().kept(uid, org, row.generation); if (key) return { gen: row.generation, key }; }
    if (quiet && !(row && row.host_box)) return null;
    const company = await space(org), shared = await hostKeys(company, row, quiet);
    if (shared) {
      await sameUser(uid);
      await vault().keep(uid, org, shared, hours());
      const key = await vault().kept(uid, org, gen || row.generation);
      if (key) return { gen: gen || row.generation, key };
    }
    if (quiet) return null;
    if (!company) throw Object.assign(new Error('not allowed'), { code: 'not_allowed' });
    if (!row) {
      if (!K.canManage(company.role)) throw Object.assign(new Error('no company key'), { code: 'no_company_key' });
      return newKey(company, null, false);
    }
    const keys = await vault().askCompany({ company: company.name, project: !!company.project, attempt: a => vault().openCompanyKey(org, row.generation, row.wrapped, a.phrase) });
    await sameUser(uid);
    await vault().keep(uid, org, keys, hours());
    const want = gen || row.generation, key = await vault().kept(uid, org, want);
    if (!key) throw Object.assign(new Error('older key lost'), { code: 'old_key' });
    return { gen: want, key };
  }
  async function newKey(company, row, change) {
    const uid = (await session())?.user.id, org = company.id, gen = (row ? row.generation : 0) + 1;
    const host = company.project ? await companyKey(company.host_id) : null, before = await hostKeys(company, row, true);
    const keys = await vault().askCompany({ create: true, change: change && !before, company: company.name, project: !!company.project, attempt: async a => {
      const older = before || (row && a.old ? await vault().openCompanyKey(org, row.generation, row.wrapped, a.old) : {});
      const made = await vault().newCompanyKey(org, gen, a.phrase, older);
      const host_box = host && await vault().seal({ keys: vault().packKeys(made.keys) }, host.gen, host.key, boxPlace(org, gen));
      await run((await db('organization_keys')).insert({ org_id: org, generation: gen, wrapped: made.wrapped, ...(host_box && { host_box }) }).select('generation').single());
      return made.keys;
    } });
    await sameUser(uid);
    await vault().keep(uid, org, keys, hours());
    return { gen, key: await vault().kept(uid, org, gen) };
  }
  // For owners and admins: a new passphrase and a new key. Earlier work stays readable with the new passphrase.
  async function changeCompanyKey(org) {
    const company = await space(org), row = await keyRow(org);
    if (!company || !K.canManage(company.role)) throw Object.assign(new Error('not allowed'), { code: 'not_allowed' });
    return newKey(company, row, !!row);
  }
  // Company content is { data, note }: the design and, if given, what changed.
  async function openCompany(box, org, tool, quiet) {
    const k = await companyKey(org, box.gen, quiet);
    if (!k) return null;
    return vault().open(box, k.key, place(org, tool));
  }

  async function get(id) {
    const uid = (await session())?.user.id;
    const row = await raw(id);
    if (row.org_id && row.data?.elyvris_vault === 2) {
      const inside = await openCompany(row.data, row.org_id, row.tool);
      await sameUser(uid);
      return { ...row, data: inside.data, note: inside.note || '' };
    }
    const phrase = await vault().ask({ create: false, shared: !!row.org_id, label: row.name });
    const data = await vault().decrypt(row.data, row.tool, scope(row.org_id, uid), phrase);
    await sameUser(uid);
    return { ...row, data };
  }
  function tooBig(data) {
    if (K.sizeOf(data) > K.ITEM_MAX) throw Object.assign(new Error('too big'), { code: 'too_big' });
  }
  // A new item, or a change to one. A change names the revision it started from; if the item was
  // changed elsewhere in between, nothing is written and the error has code 'conflict'.
  async function save(tool, item) {
    tooBig(item.data);
    const uid = (await session())?.user.id;
    if (!uid) throw new Error('sign in again');
    const old = item.id ? await raw(item.id) : null;
    if (old && (old.tool !== tool || (old.org_id || null) !== (item.orgId || null))) throw new Error('Wrong destination');
    if (old && !item.force && old.revision !== item.revision) throw Object.assign(new Error('changed elsewhere'), { code: 'conflict' });
    let data;
    if (item.orgId) {
      const k = await companyKey(item.orgId);
      data = await vault().seal({ data: item.data, note: K.cleanNote(item.note) }, k.gen, k.key, place(item.orgId, tool));
    } else {
      const destination = scope(null, uid);
      const phrase = await vault().ask({ create: !old, shared: false, label: K.cleanName(item.name) });
      if (old) await vault().decrypt(old.data, tool, destination, phrase);
      const seal = await vault().writer(phrase);
      data = await seal(item.data, tool, destination);
    }
    tooBig(data);
    await sameUser(uid);
    const fields = { name: K.cleanName(item.name), data, format_version: item.formatVersion || 1 };
    if (item.id) {
      const q = (await db('saved_work')).update(fields).eq('id', item.id).eq('revision', old.revision);
      const rows = await run(q.select(LIST));
      if (!rows.length) throw Object.assign(new Error('changed elsewhere'), { code: 'conflict' });
      return rows[0];
    }
    // item.orgId saves into a company (the database checks that the person may write there).
    return run((await db('saved_work')).insert({ user_id: uid, tool, ...fields, org_id: item.orgId || null }).select(LIST).single());
  }
  // Explicit imports are snapshots. Never overwrite another device's encrypted copy.
  async function importItems(items) {
    const s = await session(); if (!s) throw new Error('not signed in');
    if (!items.length) return [];
    const phrase = await vault().ask({ create: true, shared: false, label: 'New personal copies of ' + items.length + ' selected items' });
    const seal = await vault().writer(phrase);
    const rows = [];
    for (const i of items) {
      tooBig(i.data);
      const data = await seal(i.data, i.tool, scope(null, s.user.id));
      tooBig(data);
      // Avoid leaking titles, filenames or local identifiers through the index.
      rows.push({ user_id: s.user.id, tool: i.tool, name: K.TOOLS[i.tool] + ' import ' + (rows.length + 1),
        data, format_version: i.format_version || 1 });
    }
    await sameUser(s.user.id);
    return run((await db('saved_work')).insert(rows).select(LIST));
  }
  async function rename(id, name) { return run((await db('saved_work')).update({ name: K.cleanName(name) }).eq('id', id).select(LIST).single()); }
  async function remove(id) { return run((await db('saved_work')).delete().eq('id', id)); }
  async function removeAll() { const s = await session(); return run((await db('saved_work')).delete().eq('user_id', s.user.id).is('org_id', null)); }

  // ---------- following the work of a company ----------
  // The company's coatings with their content, opened with the key this browser already has.
  async function teamWork(org) {
    const rows = await pages(LIST + ',data', 'coating', null, org);
    return Promise.all(rows.map(async r => {
      const { data: box, ...row } = r;
      try { const inside = box?.elyvris_vault === 2 && await openCompany(box, org, 'coating', true); if (inside) return { ...row, design: inside.data, note: inside.note || '' }; } catch (_) {}
      return { ...row, design: null, note: '' };
    }));
  }
  const teamList = org => pages(LIST, 'coating', null, org);
  async function versions(workId, org) {
    const rows = await run((await db('saved_work_versions')).select('number,data,saved_by,saved_at').eq('work_id', workId).order('number', { ascending: false }));
    return Promise.all(rows.map(async v => {
      let inside = null;
      try { inside = await openCompany(v.data, org, 'coating', true); } catch (_) {}
      return { number: v.number, saved_by: v.saved_by, saved_at: v.saved_at, design: inside && inside.data, note: inside && inside.note || '' };
    }));
  }
  const notePlace = (org, workId) => ['note', workId, org];
  async function notes(workId, org) {
    const rows = await run((await db('work_notes')).select('id,body,written_by,created_at').eq('work_id', workId).order('created_at'));
    return Promise.all(rows.map(async n => {
      let text = null;
      try { const k = await companyKey(org, n.body.gen, true); if (k) text = (await vault().open(n.body, k.key, notePlace(org, workId))).text; } catch (_) {}
      return { id: n.id, written_by: n.written_by, created_at: n.created_at, text };
    }));
  }
  // Who wrote notes on what and when, without their text.
  async function noteIndex(org) {
    const rows = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await run((await db('work_notes')).select('id,work_id,written_by,created_at').eq('org_id', org).order('created_at', { ascending: false }).range(offset, offset + 999));
      rows.push(...page);
      if (page.length < 1000 || rows.length >= 20000) return rows;
    }
  }
  async function addNote(workId, org, text) {
    const k = await companyKey(org), body = await vault().seal({ text: K.cleanNote(text) }, k.gen, k.key, notePlace(org, workId));
    return run((await db('work_notes')).insert({ work_id: workId, org_id: org, body }).select('id,created_at').single());
  }
  async function removeNote(id) { return run((await db('work_notes')).delete().eq('id', id)); }

  // ---------- companies (business accounts) ----------
  const rpc = async (fn, args) => run((await client()).rpc(fn, args || {}));
  const ORG = 'id,name,country,vat_number,require_mfa,created_at,updated_at';
  // The companies this person belongs to, each with their role in it.
  async function orgs() {
    const s = await session(); if (!s) return [];
    const [list, mine] = await Promise.all([
      run((await db('organizations')).select(ORG).is('host_id', null).order('name')),
      run((await db('organization_members')).select('org_id,role').eq('user_id', s.user.id))]);
    const role = Object.fromEntries(mine.map(m => [m.org_id, m.role]));
    return list.map(o => ({ ...o, role: role[o.id] || null }));
  }
  // Shared projects: spaces that belong to a company (host_id) and are open to guests of other companies.
  // guest: this person belongs to another company and sees nothing else of the host.
  async function projects() { return await session() ? (await rpc('my_projects')).map(p => ({ ...p, project: true })) : []; }
  // Every place this person can work in: companies first, then projects.
  async function spaces() { return (await Promise.all([orgs(), projects()])).flat(); }
  const space = async id => (await spaces()).find(s => s.id === id) || null;
  const createProject = (host, name) => rpc('create_project', { p_host: host, p_name: String(name || '').trim() });
  const projectPeople = id => rpc('project_people', { p_project: id });
  // The company or project a saved item belongs to, or null when this person cannot see it.
  async function itemSpace(id) { const r = await run((await db('saved_work')).select('org_id').eq('id', id)); return r.length ? r[0].org_id : null; }
  const tidyCountry = c => (c || '').trim().toUpperCase() || null;
  const tidyVat = v => (v || '').replace(/\s+/g, '').toUpperCase() || null;
  async function createOrg(name, country, vat) {
    return rpc('create_organization', { p_name: String(name || '').trim(), p_country: tidyCountry(country), p_vat: tidyVat(vat) });
  }
  async function updateOrg(id, f) {
    const fields = {};
    if ('name' in f) fields.name = String(f.name || '').trim();
    if ('country' in f) fields.country = tidyCountry(f.country);
    if ('vat_number' in f) fields.vat_number = tidyVat(f.vat_number);
    if ('require_mfa' in f) fields.require_mfa = !!f.require_mfa;
    const rows = await run((await db('organizations')).update(fields).eq('id', id).select(ORG));
    if (!rows.length) throw Object.assign(new Error('not allowed'), { code: 'not_allowed' });
    return rows[0];
  }
  async function deleteOrg(id) { return run((await db('organizations')).delete().eq('id', id)); }
  async function members(orgId) {
    return run((await db('organization_members')).select('user_id,role,email,joined_at').eq('org_id', orgId).order('joined_at'));
  }
  async function setRole(orgId, userId, role) {
    const rows = await run((await db('organization_members')).update({ role }).eq('org_id', orgId).eq('user_id', userId).select('user_id,role'));
    if (!rows.length) throw Object.assign(new Error('not allowed'), { code: 'not_allowed' });
    return rows[0];
  }
  async function removeMember(orgId, userId) { return run((await db('organization_members')).delete().eq('org_id', orgId).eq('user_id', userId)); }
  async function leaveOrg(orgId) { const s = await session(); return removeMember(orgId, s.user.id); }
  async function invites(orgId) {
    return run((await db('organization_invites')).select('id,email,role,company,created_at,expires_at,accepted_at').eq('org_id', orgId).order('created_at', { ascending: false }));
  }
  // Returns the link to send. The secret travels in the fragment (#invite=...), which browsers never send to a server.
  // company: the guest's company, for a shared project.
  async function createInvite(orgId, email, role, company) {
    const secret = await rpc('create_invite', { p_org: orgId, p_email: String(email || '').trim(), p_role: role, ...(company && { p_company: String(company).trim() }) });
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'account.html#invite=' + secret;
  }
  async function withdrawInvite(id) { return run((await db('organization_invites')).delete().eq('id', id)); }
  async function acceptInvite(secret) { return rpc('accept_invite', { p_secret: secret }); }

  // ---------- your data ----------
  async function exportAll() {
    const u = await user();
    if (!u || !u.email_confirmed_at || u.is_anonymous) throw new Error('sign in again');
    const lvl = await level();
    if (lvl.nextLevel === 'aal2' && lvl.currentLevel !== 'aal2') throw new Error('two-factor needed');
    const [s, rows, companies, shared] = await Promise.all([settings(), pages('*', null, u.id), orgs(), projects()]);
    const written = await run((await db('work_notes')).select('id,work_id,org_id,body,created_at').eq('written_by', u.id).order('created_at'));
    const keys = [];
    for (const c of [...companies, ...shared]) { const k = await keyRow(c.id); if (k) keys.push({ company: k.org_id, generation: k.generation, wrapped: k.wrapped }); }
    await sameUser(u.id);
    return { ...K.exportBundle(u, s, rows.filter(r => !r.org_id || r.saved_by === u.id), companies),
      shared_projects: shared.map(p => ({ id: p.id, name: p.name, host: p.host_name, your_role: p.role, guest: p.guest })), company_keys: keys, notes_on_company_work: written };
  }
  async function deleteAccount() {
    await run((await client()).rpc('delete_my_account'));
    await signOut('local').catch(() => {});
  }

  window.AccountClient = Object.freeze({ enabled: !!(C && C.enabled), client, auth, storedUser, setRemember, remembered,
    session, user, level, verifiedAccess, signOut, settings, setSettings, list, get, save, importItems, rename, remove, removeAll, exportAll, deleteAccount,
    orgs, createOrg, updateOrg, deleteOrg, members, setRole, removeMember, leaveOrg, invites, createInvite, withdrawInvite, acceptInvite,
    projects, spaces, createProject, projectPeople, itemSpace, keyRow, companyKey, changeCompanyKey, teamWork, teamList, versions, notes, noteIndex, addNote, removeNote });
})();
