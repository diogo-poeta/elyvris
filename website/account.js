'use strict';
// Elyvris account page: sign in, create an account, two-factor, saved work, export and deletion.
(() => {
  const C = window.ACCOUNT_CONFIG, K = window.AccountCore, A = window.AccountClient;
  const $ = id => document.getElementById(id);
  const make = (tag, props, parent) => { const n = Object.assign(document.createElement(tag), props || {}); if (parent) parent.append(n); return n; };
  const NEXT = 'elyvris-account-next';
  const VIEWS = ['blocked', 'signin', 'forgot', 'sent', 'newpw', 'mfa', 'signout', 'home'];
  let mode = 'in', current = null, enrolling = null;
  const AUTOCOMPLETE = { in: 'current-password', up: 'new-password' };   // what the browser's password manager should offer

  function show(view) { for (const v of VIEWS) $('v-' + v).hidden = v !== view; }
  function status(text, kind) { const s = $('acct-status'); s.textContent = text || ''; s.dataset.kind = kind || ''; }
  const fail = e => status(K.explain(e), 'error');
  const accountUrl = () => location.origin + location.pathname;
  function busy(form, on) { for (const b of form.querySelectorAll('button')) b.disabled = on; }

  // ---------- where to go after signing in ----------
  function rememberNext() {
    const p = new URLSearchParams(location.search).get('next');
    if (p) { try { sessionStorage.setItem(NEXT, K.safeNext(p)); } catch (_) {} }
  }
  function takeNext() {
    let n = 'account.html';
    try { n = K.safeNext(sessionStorage.getItem(NEXT) || ''); sessionStorage.removeItem(NEXT); } catch (_) {}
    return n;
  }
  function peekNext() { try { return K.safeNext(sessionStorage.getItem(NEXT) || ''); } catch (_) { return 'account.html'; } }

  // ---------- CAPTCHA (Cloudflare Turnstile; not used with the local mock) ----------
  let turnstileLoad = null;
  const widgets = {};
  function turnstile() {
    if (!C.turnstile) return Promise.resolve(null);
    if (!turnstileLoad) turnstileLoad = new Promise((resolve, reject) => {
      const s = make('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true });
      s.onload = () => resolve(window.turnstile); s.onerror = () => { turnstileLoad = null; reject(new Error('network')); };
      document.head.append(s);
    });
    return turnstileLoad;
  }
  async function mountCaptcha(id) {
    try {
      const t = await turnstile();
      if (t && widgets[id] === undefined) widgets[id] = t.render('#' + id, { sitekey: C.turnstile, theme: 'dark', size: 'flexible' });
    } catch (e) { fail(e); }
  }
  async function captcha(id) {
    if (!C.turnstile) return undefined;
    const t = await turnstile(), token = t && widgets[id] !== undefined ? t.getResponse(widgets[id]) : '';
    if (!token) throw Object.assign(new Error('captcha'), { code: 'captcha_failed' });
    return token;
  }
  const resetCaptcha = id => { if (window.turnstile && widgets[id] !== undefined) window.turnstile.reset(widgets[id]); };

  // ---------- signed out ----------
  function setMode(m) {
    mode = m;
    $('tab-in').setAttribute('aria-selected', m === 'in'); $('tab-up').setAttribute('aria-selected', m === 'up');
    $('b-email').textContent = m === 'in' ? 'Sign in' : 'Create account';
    $('in-password').setAttribute('autocomplete', AUTOCOMPLETE[m]);
    $('pw-hint').hidden = $('consent-row').hidden = m === 'in';
    $('b-forgot').hidden = m === 'up';
    $('signin-title').textContent = m === 'in' ? 'Sign in' : 'Create an account';
  }
  function showSignIn() {
    show('signin'); $('in-remember').checked = A.remembered(); mountCaptcha('captcha-in');
  }

  async function emailSubmit(event) {
    event.preventDefault();
    const form = event.target, email = $('in-email').value.trim().toLowerCase(), pw = $('in-password').value;
    if (!K.emailOk(email)) { status('Enter a valid email address.', 'error'); return; }
    if (mode === 'up') {
      const problem = K.passwordProblem(pw, email);
      if (problem) { status(problem, 'error'); return; }
      if (!$('in-consent').checked) { status('Tick that you have read the privacy notice.', 'error'); return; }
    } else if (!pw) { status('Enter your password.', 'error'); return; }
    busy(form, true); status('');
    try {
      A.setRemember($('in-remember').checked);
      const auth = await A.auth(), captchaToken = await captcha('captcha-in');
      if (mode === 'up') {
        const { error } = await auth.signUp({ email, password: pw, options: { captchaToken, emailRedirectTo: accountUrl() } });
        if (error) throw error;
        $('in-password').value = '';
        $('sent-text').textContent = `If ${email} has no Elyvris account yet, a confirmation link is on its way to it. Open the link to finish. If the address already has an account, the email says so.`;
        show('sent');
      } else {
        const { error } = await auth.signInWithPassword({ email, password: pw, options: { captchaToken } });
        if (error) throw error;
        $('in-password').value = '';
        await afterSignIn(true);
      }
    } catch (e) { fail(e); } finally { busy(form, false); resetCaptcha('captcha-in'); }
  }

  async function oauth(provider) {
    status('');
    try {
      A.setRemember($('in-remember').checked);
      const { error } = await (await A.auth()).signInWithOAuth({ provider, options: { redirectTo: accountUrl(), scopes: provider === 'github' ? 'user:email' : undefined } });
      if (error) throw error;   // on success the browser is already on its way to the provider
    } catch (e) { fail(e); }
  }

  async function forgotSubmit(event) {
    event.preventDefault();
    const form = event.target, email = $('forgot-email').value.trim().toLowerCase();
    if (!K.emailOk(email)) { status('Enter a valid email address.', 'error'); return; }
    busy(form, true); status('');
    try {
      const { error } = await (await A.auth()).resetPasswordForEmail(email, { redirectTo: accountUrl(), captchaToken: await captcha('captcha-forgot') });
      if (error) throw error;
      $('sent-text').textContent = `If an account uses ${email}, a link to choose a new password is on its way. It works once and expires after an hour.`;
      show('sent');
    } catch (e) { fail(e); } finally { busy(form, false); resetCaptcha('captcha-forgot'); }
  }

  // ---------- after a sign-in: two-factor, then home or back to the tool ----------
  async function afterSignIn(fresh) {
    const lvl = await A.level();
    if (lvl.nextLevel === 'aal2' && lvl.currentLevel !== 'aal2') { show('mfa'); $('mfa-code').value = ''; $('mfa-code').focus(); return; }
    let s = null;
    try { s = await A.settings(); } catch (_) { /* shown on the home view */ }
    const next = peekNext();
    // The first time, stay here so the person sees the choice to save work; otherwise go back.
    if (fresh && s && next !== 'account.html') { location.assign(takeNext()); return; }
    await home();
  }
  async function mfaSubmit(event) {
    event.preventDefault();
    const code = $('mfa-code').value.trim();
    if (!/^\d{6}$/.test(code)) { status('Enter the 6 digits from your app.', 'error'); return; }
    busy(event.target, true);
    try {
      const auth = await A.auth(), { data } = await auth.mfa.listFactors();
      const factor = data && data.totp.find(f => f.status === 'verified');
      if (!factor) throw new Error('no factor');
      const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      if (error) throw error;
      status('');
      await afterSignIn(true);
    } catch (e) { fail(e); } finally { busy(event.target, false); }
  }

  // ---------- signed in ----------
  async function home() {
    current = await A.user();
    if (!current) { showSignIn(); return; }
    show('home');
    $('who-email').textContent = current.email;
    const next = peekNext();
    $('back-link').hidden = next === 'account.html';
    $('back-link').href = next;
    renderIdentities(); renderMfa();
    let s = null;
    try { s = await A.settings(); } catch (e) { fail(e); }
    $('in-saving').checked = !!(s && s.save_to_account);
    $('saving-since').textContent = s && s.save_to_account && s.consented_at ? 'On since ' + new Date(s.consented_at).toLocaleDateString() + '.' : '';
    await renderWork();
    if (s && s.save_to_account && !s.imported_at) await offerImport();
    if (location.hash === '#signout') show('signout');
  }

  function renderIdentities() {
    const list = $('identity-list'); list.replaceChildren();
    const ids = current.identities || [];
    const names = { email: 'Email and password', google: 'Google', github: 'GitHub' };
    for (const i of ids) {
      const li = make('li', {}, list);
      make('span', { textContent: names[i.provider] || i.provider }, li);
      if (i.identity_data && i.identity_data.email) make('span', { className: 'acct-meta', textContent: i.identity_data.email }, li);
      if (ids.length > 1) {
        const b = make('button', { type: 'button', className: 'acct-link', textContent: 'Remove' }, li);
        b.addEventListener('click', async () => {
          if (!confirm(`Stop signing in with ${names[i.provider] || i.provider}?`)) return;
          try { const { error } = await (await A.auth()).unlinkIdentity(i); if (error) throw error; status('Removed.', 'ok'); await home(); } catch (e) { fail(e); }
        });
      }
    }
    for (const b of document.querySelectorAll('[data-link]')) b.hidden = ids.some(i => i.provider === b.dataset.link);
    $('link-row').hidden = ['google', 'github'].every(p => ids.some(i => i.provider === p));
    $('pw-block').hidden = !ids.some(i => i.provider === 'email');
  }

  function renderMfa() {
    const on = (current.factors || []).some(f => f.factor_type === 'totp' && f.status === 'verified');
    $('mfa-state').textContent = on ? 'On: each sign-in asks for a code from your authenticator app.' : 'Off. With it on, each sign-in also asks for a code from an app on your phone.';
    $('b-mfa-on').hidden = on || !!enrolling; $('b-mfa-off').hidden = !on; $('mfa-enrol').hidden = !enrolling;
  }
  async function mfaOn() {
    try {
      const auth = await A.auth();
      for (const f of (current.factors || []).filter(f => f.status !== 'verified')) await auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator ' + new Date().toISOString().slice(0, 10) });
      if (error) throw error;
      enrolling = data.id;
      $('mfa-qr').src = /^data:image\/svg\+xml/.test(data.totp.qr_code) ? data.totp.qr_code : '';
      $('mfa-secret').textContent = data.totp.secret;
      renderMfa(); $('enrol-code').focus();
    } catch (e) { fail(e); }
  }
  async function enrolSubmit(event) {
    event.preventDefault();
    const code = $('enrol-code').value.trim();
    if (!/^\d{6}$/.test(code)) { status('Enter the 6 digits from your app.', 'error'); return; }
    try {
      const { error } = await (await A.auth()).mfa.challengeAndVerify({ factorId: enrolling, code });
      if (error) throw error;
      enrolling = null; $('enrol-code').value = ''; $('mfa-secret').textContent = '';
      status('Two-factor sign-in is on.', 'ok'); await home();
    } catch (e) { fail(e); }
  }
  async function mfaOff() {
    const f = (current.factors || []).find(f => f.status === 'verified');
    if (!f || !confirm('Turn off two-factor sign-in? Signing in will then need only your password or Google or GitHub.')) return;
    try { const { error } = await (await A.auth()).mfa.unenroll({ factorId: f.id }); if (error) throw error; await (await A.auth()).refreshSession(); status('Two-factor sign-in is off.', 'ok'); await home(); } catch (e) { fail(e); }
  }

  async function savingChange() {
    const on = $('in-saving').checked;
    try {
      const s = await A.setSettings({ save_to_account: on });
      status(on ? 'Saving to your account is on. The tools now show “Save to account”.' : 'Saving to your account is off. Saved work stays until you delete it.', 'ok');
      $('saving-since').textContent = on && s.consented_at ? 'On since ' + new Date(s.consented_at).toLocaleDateString() + '.' : '';
      if (on && !s.imported_at) await offerImport();
      if (!on) $('import').hidden = true;
    } catch (e) { $('in-saving').checked = !on; fail(e); }
  }

  // ---------- saved work ----------
  async function renderWork() {
    const list = $('work-list'); list.replaceChildren();
    let rows = [];
    try { rows = await A.list(); } catch (e) { fail(e); }
    $('work-empty').hidden = rows.length > 0;
    for (const r of rows) {
      const li = make('li', {}, list);
      make('span', { className: 'acct-tool', textContent: K.TOOLS[r.tool] || r.tool }, li);
      make('span', { className: 'acct-name', textContent: r.name }, li);
      make('span', { className: 'acct-meta', textContent: new Date(r.updated_at).toLocaleString() }, li);
      const open = make('a', { className: 'acct-link', textContent: 'Open', href: K.TOOL_PAGE[r.tool] + '?account-open=' + encodeURIComponent(r.id) + (r.tool === 'notes' ? '#notes' : '') }, li);
      open.setAttribute('aria-label', 'Open ' + r.name);
      const rn = make('button', { type: 'button', className: 'acct-link', textContent: 'Rename' }, li);
      rn.addEventListener('click', async () => {
        const name = prompt('New name', r.name); if (name === null) return;
        try { await A.rename(r.id, name); await renderWork(); } catch (e) { fail(e); }
      });
      const del = make('button', { type: 'button', className: 'acct-link acct-danger', textContent: 'Delete' }, li);
      del.addEventListener('click', async () => {
        if (!confirm(`Delete “${r.name}” from your account? Copies in your browsers are not touched.`)) return;
        try { await A.remove(r.id); await renderWork(); } catch (e) { fail(e); }
      });
    }
    $('b-import-again').hidden = !$('in-saving').checked;
  }

  // Notes live in IndexedDB "elyvris-notes". Read them without creating the database when it is missing.
  function localNotes() {
    return new Promise(resolve => {
      let req;
      try { req = indexedDB.open('elyvris-notes'); } catch (_) { resolve([]); return; }
      req.onupgradeneeded = () => req.transaction.abort();   // it did not exist: leave it that way
      req.onerror = () => resolve([]);
      req.onsuccess = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('notes')) { d.close(); resolve([]); return; }
        const get = d.transaction('notes').objectStore('notes').getAll();
        get.onsuccess = () => { d.close(); resolve(get.result || []); };
        get.onerror = () => { d.close(); resolve([]); };
      };
    });
  }
  // Images in notes are kept as Blobs; in the account they travel as data: URLs, as in Notes' "Save a copy".
  const toDataURL = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
  async function plainNote(note) {
    try {
      return { ...note, blocks: await Promise.all((note.blocks || []).map(async b => b && b.type === 'image' && b.blob instanceof Blob ? { ...b, blob: undefined, data: await toDataURL(b.blob) } : b)) };
    } catch (_) { return note; }
  }
  let offered = [];
  async function offerImport() {
    let studio = null;
    try { studio = localStorage.getItem('elyvris-studio-project-v1'); } catch (_) {}
    offered = K.localItems(studio, await Promise.all((await localNotes()).map(plainNote)));
    const list = $('import-list'); list.replaceChildren();
    $('import').hidden = !offered.length;
    if (!offered.length) { status('There is no work in this browser to copy.', 'ok'); return; }
    offered.forEach((item, i) => {
      const li = make('li', {}, list), label = make('label', { className: 'acct-check' }, li);
      const box = make('input', { type: 'checkbox', checked: true }, label); box.dataset.i = i;
      label.append(`${K.TOOLS[item.tool]}: ${item.name} (${item.summary})`);
      if (K.sizeOf(item.data) > K.ITEM_MAX) { box.checked = false; box.disabled = true; label.append(' – too large for the account (over 1 MB)'); }
    });
    $('import').scrollIntoView({ block: 'nearest' });
  }
  async function doImport() {
    const chosen = [...$('import-list').querySelectorAll('input:checked')].map(b => offered[+b.dataset.i]);
    try {
      await A.importItems(chosen);
      await A.setSettings({ imported_at: new Date().toISOString() });
      $('import').hidden = true;
      status(chosen.length ? `Copied ${chosen.length} item${chosen.length === 1 ? '' : 's'} to your account.` : 'Nothing copied.', 'ok');
      await renderWork();
    } catch (e) { fail(e); }
  }
  async function skipImport() {
    try { await A.setSettings({ imported_at: new Date().toISOString() }); } catch (_) {}
    $('import').hidden = true;
  }

  // ---------- your data ----------
  async function doExport() {
    try {
      const bundle = await A.exportAll();
      const a = make('a', { href: URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 1) + '\n'], { type: 'application/json' })), download: 'elyvris-account-data.json' });
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      status('Downloaded elyvris-account-data.json.', 'ok');
    } catch (e) { fail(e); }
  }
  async function deleteSubmit(event) {
    event.preventDefault();
    if ($('delete-confirm').value.trim().toLowerCase() !== 'delete') { status('Type delete to confirm.', 'error'); return; }
    try {
      await A.deleteAccount();
      show('signin'); setMode('in');
      status('Your account and its saved work are deleted.', 'ok');
    } catch (e) {
      if (/sign in again/i.test(String(e && e.message))) {
        await A.signOut('local').catch(() => {});
        try { sessionStorage.setItem(NEXT, 'account.html'); } catch (_) {}
        showSignIn();
        status('For safety, sign in again, then delete the account within 10 minutes.', 'error');
      } else fail(e);
    }
  }

  // ---------- signing out ----------
  async function signOut() {
    try {
      if ($('so-local').checked) {
        try { localStorage.removeItem('elyvris-studio-project-v1'); localStorage.removeItem('elyvris-studio-design-v2'); } catch (_) {}
        try { indexedDB.deleteDatabase('elyvris-notes'); } catch (_) {}
      }
      await A.signOut('local');
      history.replaceState(null, '', accountUrl());
      showSignIn(); status('Signed out.', 'ok');
    } catch (e) { fail(e); }
  }
  async function signOutEverywhere() {
    if (!confirm('Sign out on every device and browser? Each will need to sign in again.')) return;
    try { await A.signOut('global'); showSignIn(); status('Signed out everywhere.', 'ok'); } catch (e) { fail(e); }
  }

  // ---------- start ----------
  async function start() {
    // On someone else's page in a frame, do nothing (a guard against clickjacking).
    if (window.top !== window.self) {
      show('blocked'); $('blocked-text').textContent = 'For your safety, this page does not work inside another page. Open it directly.';
      return;
    }
    if (!A.enabled) { show('blocked'); $('blocked-text').textContent = 'Accounts are not open yet. Every tool works without one.'; return; }
    rememberNext();
    const params = new URLSearchParams(location.search), link = K.emailLink(location.search);
    const providerError = params.get('error_description') || params.get('error');
    let fresh = params.has('code') || !!link;
    try {
      const auth = (await A.client({ detectSessionInUrl: true })).auth;   // exchanges ?code= with this browser's PKCE verifier
      auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') { current = null; if ($('v-home').hidden === false) showSignIn(); } });
      if (link) {
        const { error } = await auth.verifyOtp(link);
        if (error) throw error;
      }
      const { data } = await auth.getSession();
      if (params.has('code') && !data.session) throw Object.assign(new Error('pkce'), { code: 'otp_expired' });
      history.replaceState(null, '', accountUrl() + location.hash);   // the code or link is used: drop it from the address
      if (providerError) status('Sign-in was cancelled or refused by the provider.', 'error');
      if (link && link.type === 'recovery' && data.session) { show('newpw'); $('newpw').focus(); return; }
      if (link && link.type === 'email_change') status('Your new email address is confirmed.', 'ok');
      if (data.session) await afterSignIn(fresh); else showSignIn();
    } catch (e) {
      history.replaceState(null, '', accountUrl());
      showSignIn(); fail(e);
    }
  }

  function wire() {
    setMode('in');
    $('tab-in').addEventListener('click', () => { setMode('in'); status(''); });
    $('tab-up').addEventListener('click', () => { setMode('up'); status(''); });
    $('f-email').addEventListener('submit', emailSubmit);
    for (const b of document.querySelectorAll('[data-provider]')) b.addEventListener('click', () => oauth(b.dataset.provider));
    $('b-forgot').addEventListener('click', () => { show('forgot'); $('forgot-email').value = $('in-email').value; mountCaptcha('captcha-forgot'); status(''); });
    $('f-forgot').addEventListener('submit', forgotSubmit);
    for (const b of document.querySelectorAll('[data-show]')) b.addEventListener('click', () => {
      status('');
      if (b.dataset.show === 'signin') showSignIn(); else if (b.dataset.show === 'home') { history.replaceState(null, '', accountUrl()); home(); } else show(b.dataset.show);
    });
    $('f-mfa').addEventListener('submit', mfaSubmit);
    $('mfa-cancel').addEventListener('click', async () => { await A.signOut('local').catch(() => {}); showSignIn(); });
    $('f-newpw').addEventListener('submit', async event => {
      event.preventDefault();
      const pw = $('newpw').value, problem = K.passwordProblem(pw, current && current.email);
      if (problem) { status(problem, 'error'); return; }
      try {
        const auth = await A.auth(), { error } = await auth.updateUser({ password: pw });
        if (error) throw error;
        await auth.signOut({ scope: 'others' });
        $('newpw').value = ''; status('Your new password is saved.', 'ok'); await afterSignIn(false);
      } catch (e) { fail(e); }
    });
    $('f-changepw').addEventListener('submit', async event => {
      event.preventDefault();
      const pw = $('changepw').value, problem = K.passwordProblem(pw, current && current.email);
      if (problem) { status(problem, 'error'); return; }
      try {
        const auth = await A.auth(), { error } = await auth.updateUser({ password: pw });
        if (error) throw error;
        await auth.signOut({ scope: 'others' });
        $('changepw').value = ''; status('Password changed. Other devices are signed out.', 'ok');
      } catch (e) { fail(e); }
    });
    for (const b of document.querySelectorAll('[data-link]')) b.addEventListener('click', async () => {
      try { const { error } = await (await A.auth()).linkIdentity({ provider: b.dataset.link, options: { redirectTo: accountUrl() } }); if (error) throw error; } catch (e) { fail(e); }
    });
    $('b-mfa-on').addEventListener('click', mfaOn);
    $('b-mfa-off').addEventListener('click', mfaOff);
    $('f-enrol').addEventListener('submit', enrolSubmit);
    $('b-enrol-cancel').addEventListener('click', async () => {
      try { if (enrolling) await (await A.auth()).mfa.unenroll({ factorId: enrolling }); } catch (_) {}
      enrolling = null; await home();
    });
    $('in-saving').addEventListener('change', savingChange);
    $('b-import').addEventListener('click', doImport);
    $('b-import-skip').addEventListener('click', skipImport);
    $('b-import-again').addEventListener('click', offerImport);
    $('b-export').addEventListener('click', doExport);
    $('b-delete').addEventListener('click', () => { $('f-delete').hidden = false; $('delete-confirm').focus(); });
    $('f-delete').addEventListener('submit', deleteSubmit);
    $('so-go').addEventListener('click', signOut);
    $('b-everywhere').addEventListener('click', signOutEverywhere);
    addEventListener('hashchange', () => { if (location.hash === '#signout' && current) show('signout'); });
  }

  wire();
  start();
})();
