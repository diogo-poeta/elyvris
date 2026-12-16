'use strict';
// Elyvris accounts: the connection to the accounts project and the saved-work calls.
// The Supabase client (vendor/supabase.js, pinned and hash-checked) is loaded only when it is needed:
// on the account page, or on a tool page when someone is already signed in in this browser.
(() => {
  const C = window.ACCOUNT_CONFIG, K = window.AccountCore;
  const VENDOR = 'vendor/supabase.js?v=2.119.2';
  const VENDOR_SRI = 'sha384-A97u3Qnt9GZHURO9YJZRe7VQgGUeFzcv6I1oIGnUTxQrCxnpQMwR0/G8F2zt9abZ';
  const REMEMBER = 'elyvris-account-remember';
  const LIST = 'id,tool,name,format_version,client_id,revision,created_at,updated_at,org_id,saved_by';

  // ---------- where the session is kept ----------
  // By default in sessionStorage: it ends when the tab closes. "Keep me signed in on this device" uses
  // localStorage instead. No cookies. The password is never stored.
  const memory = new Map();
  const remembered = () => { try { return localStorage.getItem(REMEMBER) === '1'; } catch (_) { return false; } };
  const box = () => { try { return remembered() ? localStorage : sessionStorage; } catch (_) { return null; } };
  const storage = {
    getItem(k) { const b = box(); try { return b ? b.getItem(k) : (memory.get(k) ?? null); } catch (_) { return memory.get(k) ?? null; } },
    setItem(k, v) { const b = box(); try { if (b) b.setItem(k, v); else memory.set(k, v); } catch (_) { memory.set(k, v); } },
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
        if (k && k.startsWith(C.storageKey)) { to.setItem(k, from.getItem(k)); from.removeItem(k); }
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
  async function signOut(scope) { const { error } = await (await auth()).signOut({ scope: scope || 'local' }); if (error && error.status !== 401) throw error; }

  async function settings() { return run((await db('account_settings')).select('save_to_account,consented_at,imported_at,updated_at').maybeSingle()); }
  async function setSettings(fields) {
    const s = await session(); if (!s) throw new Error('not signed in');
    return run((await db('account_settings')).upsert({ user_id: s.user.id, ...fields }, { onConflict: 'user_id' })
      .select('save_to_account,consented_at,imported_at,updated_at').single());
  }

  // ---------- saved work ----------
  async function list(tool) {
    let q = (await db('saved_work')).select(LIST).order('updated_at', { ascending: false }).limit(500);
    if (tool) q = q.eq('tool', tool);
    return run(q);
  }
  async function get(id) { return run((await db('saved_work')).select('*').eq('id', id).single()); }
  function tooBig(data) {
    if (K.sizeOf(data) > K.ITEM_MAX) throw Object.assign(new Error('too big'), { code: 'too_big' });
  }
  // A new item, or a change to one. A change names the revision it started from; if the item was
  // changed elsewhere in between, nothing is written and the error has code 'conflict'.
  async function save(tool, item) {
    tooBig(item.data);
    const fields = { name: K.cleanName(item.name), data: item.data, format_version: item.formatVersion || 1 };
    if (item.id) {
      let q = (await db('saved_work')).update(fields).eq('id', item.id);
      if (!item.force) q = q.eq('revision', item.revision);
      const rows = await run(q.select(LIST));
      if (!rows.length) throw Object.assign(new Error('changed elsewhere'), { code: 'conflict' });
      return rows[0];
    }
    // item.orgId saves into a company (the database checks that the person may write there).
    return run((await db('saved_work')).insert({ tool, ...fields, client_id: item.clientId || null, org_id: item.orgId || null }).select(LIST).single());
  }
  // Copy local items in; the same local item copied twice updates the first copy.
  async function importItems(items) {
    const s = await session(); if (!s) throw new Error('not signed in');
    const rows = items.map(i => { tooBig(i.data); return { user_id: s.user.id, tool: i.tool, name: K.cleanName(i.name), data: i.data, format_version: i.format_version || 1, client_id: i.client_id }; });
    return rows.length ? run((await db('saved_work')).upsert(rows, { onConflict: 'user_id,tool,client_id' }).select(LIST)) : [];
  }
  async function rename(id, name) { return run((await db('saved_work')).update({ name: K.cleanName(name) }).eq('id', id).select(LIST).single()); }
  async function remove(id) { return run((await db('saved_work')).delete().eq('id', id)); }
  async function removeAll() { const s = await session(); return run((await db('saved_work')).delete().eq('user_id', s.user.id).is('org_id', null)); }

  // ---------- companies (business accounts) ----------
  const rpc = async (fn, args) => run((await client()).rpc(fn, args || {}));
  const ORG = 'id,name,country,vat_number,require_mfa,created_at,updated_at';
  // The companies this person belongs to, each with their role in it.
  async function orgs() {
    const s = await session(); if (!s) return [];
    const [list, mine] = await Promise.all([
      run((await db('organizations')).select(ORG).order('name')),
      run((await db('organization_members')).select('org_id,role').eq('user_id', s.user.id))]);
    const role = Object.fromEntries(mine.map(m => [m.org_id, m.role]));
    return list.map(o => ({ ...o, role: role[o.id] || null }));
  }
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
    return run((await db('organization_invites')).select('id,email,role,created_at,expires_at,accepted_at').eq('org_id', orgId).order('created_at', { ascending: false }));
  }
  // Returns the link to send. The secret travels in the fragment (#invite=...), which browsers never send to a server.
  async function createInvite(orgId, email, role) {
    const secret = await rpc('create_invite', { p_org: orgId, p_email: String(email || '').trim(), p_role: role });
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'account.html#invite=' + secret;
  }
  async function withdrawInvite(id) { return run((await db('organization_invites')).delete().eq('id', id)); }
  async function acceptInvite(secret) { return rpc('accept_invite', { p_secret: secret }); }

  // ---------- your data ----------
  async function exportAll() {
    const [u, s, rows, companies] = await Promise.all([user(), settings(), run((await db('saved_work')).select('*').order('created_at')), orgs()]);
    // Your data: your personal work and the company work you saved, and the companies you belong to.
    const mine = rows.filter(r => !r.org_id || (u && r.user_id === u.id));
    return K.exportBundle(u, s, mine, companies);
  }
  async function deleteAccount() {
    await run((await client()).rpc('delete_my_account'));
    await signOut('local').catch(() => {});
  }

  window.AccountClient = Object.freeze({ enabled: !!(C && C.enabled), client, auth, storedUser, setRemember, remembered,
    session, user, level, signOut, settings, setSettings, list, get, save, importItems, rename, remove, removeAll, exportAll, deleteAccount,
    orgs, createOrg, updateOrg, deleteOrg, members, setRole, removeMember, leaveOrg, invites, createInvite, withdrawInvite, acceptInvite });
})();
