'use strict';
// Elyvris account page: sign in, create an account, two-factor, saved work, export and deletion.
(() => {
  const C = window.ACCOUNT_CONFIG, K = window.AccountCore, A = window.AccountClient;
  const $ = id => document.getElementById(id);
  const make = (tag, props, parent) => { const n = Object.assign(document.createElement(tag), props || {}); if (parent) parent.append(n); return n; };
  const NEXT = 'elyvris-account-next', INVITE = 'elyvris-account-invite';
  const VIEWS = ['blocked', 'pending', 'signin', 'forgot', 'sent', 'newpw', 'mfa', 'signout', 'home'];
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
    if (p) {
      const fragment = new URLSearchParams(location.hash.slice(1)).get('return');
      try { sessionStorage.setItem(NEXT, K.safeNext(p + (fragment ? '#' + fragment : ''))); } catch (_) {}
      if (fragment) history.replaceState(null, '', accountUrl() + location.search);
    }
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
  let providers = {};
  async function loadProviders() {
    if (C.mock) return { google: true, github: true, azure: true, email: true, signup: true };
    const response = await fetch(C.url + '/auth/v1/settings', { headers: { apikey: C.key }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('network');
    const config = await response.json();
    return {
      google: config.external?.google === true,
      github: config.external?.github === true,
      azure: config.external?.azure === true,
      email: C.emailReady && !!C.turnstile && config.external?.email === true && config.mailer_autoconfirm === false,
      signup: config.disable_signup === false
    };
  }
  function showSignIn() {
    current = null; enrolling = null; companies = []; projects = []; offered = [];
    for (const id of ['work-list', 'org-list', 'import-list', 'identity-list', 'who-email', 'mfa-secret']) $(id).replaceChildren();
    $('mfa-qr').removeAttribute('src');
    for (const f of document.forms) f.reset();
    $('f-delete').hidden = $('mfa-enrol').hidden = $('import').hidden = true;
    const social = providers.github || providers.google || providers.azure;
    if (!social && !providers.email) {
      const next = peekNext();
      $('pending-back').href = next === 'account.html' ? './' : next;
      show('pending'); return;
    }
    for (const b of document.querySelectorAll('[data-provider]')) b.hidden = !providers[b.dataset.provider];
    document.querySelector('.acct-providers').hidden = !social;
    document.querySelector('.acct-or').hidden = !social || !providers.email;
    $('account-tabs').hidden = !providers.email || !providers.signup;
    $('f-email').hidden = !providers.email;
    setMode('in');
    show('signin'); $('in-remember').checked = A.remembered();
    if (providers.email) mountCaptcha('captcha-in');
  }

  async function emailSubmit(event) {
    event.preventDefault();
    if (!providers.email || (mode === 'up' && !providers.signup)) return;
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
    if (!providers[provider]) return;
    status('');
    try {
      A.setRemember($('in-remember').checked);
      const { error } = await (await A.auth()).signInWithOAuth({ provider, options: { redirectTo: accountUrl(), ...(provider === 'azure' && { scopes: 'email' }) } });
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
    if (fresh && s && next !== 'account.html' && !pendingInvite()) { location.assign(takeNext()); return; }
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
  // ---------- invitations to a company ----------
  // An invitation link is account.html#invite=<secret>. The secret is moved out of the address
  // (and the history) at once and kept only in this tab until the person decides.
  function takeInviteFromAddress() {
    const secret = K.inviteSecret(location.hash);
    if (!secret) return false;
    try { sessionStorage.setItem(INVITE, secret); } catch (_) {}
    history.replaceState(null, '', accountUrl() + location.search);
    return true;
  }
  const pendingInvite = () => { try { return sessionStorage.getItem(INVITE); } catch (_) { return null; } };
  const dropInvite = () => { try { sessionStorage.removeItem(INVITE); } catch (_) {} $('join').hidden = true; };
  async function join() {
    const secret = pendingInvite(); if (!secret) return;
    try {
      const id = await A.acceptInvite(secret);
      dropInvite();
      if ((await A.projects()).some(p => p.id === id)) { location.assign('team.html#project=' + id); return; }   // a guest goes straight to the project
      status('You joined the company. Its saved work is listed below, and the tools now offer it in “Save to account”.', 'ok');
      await renderOrgs(); await renderWork();
    } catch (e) { fail(e); if (!/another email/i.test(String(e && e.message))) dropInvite(); }
  }

  async function home() {
    current = await A.user();
    if (!current) { showSignIn(); return; }
    show('home');
    $('who-email').textContent = current.email;
    const next = peekNext();
    $('back-link').hidden = next === 'account.html';
    $('back-link').href = next;
    renderIdentities(); renderMfa();
    $('join').hidden = !pendingInvite();
    let s = null;
    try { s = await A.settings(); } catch (e) { fail(e); }
    $('in-saving').checked = !!(s && s.save_to_account);
    $('saving-since').textContent = s && s.save_to_account && s.consented_at ? 'On since ' + new Date(s.consented_at).toLocaleDateString() + '.' : '';
    showNews(s);
    await renderOrgs();
    await renderWork();
    if (s && s.save_to_account && !s.imported_at) await offerImport();
    if (location.hash === '#signout') show('signout');
  }

  function renderIdentities() {
    const list = $('identity-list'); list.replaceChildren();
    const ids = current.identities || [];
    const names = { email: 'Email and password', google: 'Google', github: 'GitHub', azure: 'Microsoft' };
    for (const i of ids) {
      const li = make('li', {}, list);
      make('span', { textContent: names[i.provider] || i.provider }, li);
      if (i.identity_data && i.identity_data.email) make('span', { className: 'acct-meta', textContent: i.identity_data.email }, li);
      if (ids.some(other => other !== i && providers[other.provider])) {
        const b = make('button', { type: 'button', className: 'acct-link', textContent: 'Remove' }, li);
        b.addEventListener('click', async () => {
          if (!confirm(`Stop signing in with ${names[i.provider] || i.provider}?`)) return;
          try { const { error } = await (await A.auth()).unlinkIdentity(i); if (error) throw error; status('Removed.', 'ok'); await home(); } catch (e) { fail(e); }
        });
      }
    }
    for (const b of document.querySelectorAll('[data-link]')) b.hidden = !C.linkingReady || !providers[b.dataset.link] || ids.some(i => i.provider === b.dataset.link);
    $('link-row').hidden = !document.querySelector('[data-link]:not([hidden])');
    $('pw-block').hidden = !providers.email || !ids.some(i => i.provider === 'email');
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
    $('in-saving').disabled = true;
    try {
      const s = await A.setSettings({ save_to_account: on });
      status(on ? 'Saving to your account is on. The tools now show “Save to account”.' : 'Saving to your account is off. Saved work stays until you delete it.', 'ok');
      $('saving-since').textContent = on && s.consented_at ? 'On since ' + new Date(s.consented_at).toLocaleDateString() + '.' : '';
      if (on && !s.imported_at) await offerImport();
      if (!on) { $('import').hidden = true; offered = []; }
    } catch (e) { $('in-saving').checked = !on; fail(e); }
    finally { $('in-saving').disabled = false; }
  }

  // ---------- news by email ----------
  function showNews(s) {
    const on = !!(s && s.news_opt_in);
    $('in-news').checked = on;
    $('news-since').textContent = on && s.news_consented_at ? 'On since ' + new Date(s.news_consented_at).toLocaleDateString() + '.' : 'Off.';
  }
  async function newsChange() {
    const on = $('in-news').checked;
    $('in-news').disabled = true;
    try {
      showNews(await A.setSettings({ news_opt_in: on }));
      status(on ? 'News by email is on. Untick the box at any time to stop.' : 'News by email is off.', 'ok');
    } catch (e) { $('in-news').checked = !on; fail(e); }
    finally { $('in-news').disabled = false; }
  }

  // ---------- saved work ----------
  async function renderWork() {
    const list = $('work-list'); list.replaceChildren();
    const places = [...companies, ...projects], orgName = Object.fromEntries(places.map(o => [o.id, o.name]));
    let rows = [];
    try { rows = await A.list(); } catch (e) { fail(e); }
    $('work-empty').hidden = rows.length > 0;
    for (const r of rows) {
      const li = make('li', {}, list);
      make('span', { className: 'acct-tool', textContent: K.TOOLS[r.tool] || r.tool }, li);
      make('span', { className: 'acct-name', textContent: r.name }, li);
      make('span', { className: 'acct-meta', textContent: (r.org_id ? (orgName[r.org_id] || 'Company') + ' · ' : 'My work · ') + new Date(r.updated_at).toLocaleString() }, li);
      const open = make('a', { className: 'acct-link', textContent: 'Open', href: K.TOOL_PAGE[r.tool] + '?account-open=' + encodeURIComponent(r.id) + (r.tool === 'notes' ? '#notes' : '') }, li);
      open.setAttribute('aria-label', 'Open ' + r.name);
      const role = places.find(o => o.id === r.org_id)?.role;
      if (r.org_id && !K.canWrite(role)) continue;
      const rn = make('button', { type: 'button', className: 'acct-link', textContent: 'Rename' }, li);
      rn.addEventListener('click', async () => {
        const name = prompt('New file label (visible to the account service)', r.name); if (name === null) return;
        try { await A.rename(r.id, name); await renderWork(); } catch (e) { fail(e); }
      });
      if (r.org_id && !K.canManage(role) && r.saved_by !== current.id) continue;
      const del = make('button', { type: 'button', className: 'acct-link acct-danger', textContent: 'Delete' }, li);
      del.addEventListener('click', async () => {
        if (!confirm(r.org_id ? `Delete “${r.name}” from ${orgName[r.org_id] || 'the company'}? Everyone in it loses it.` : `Delete “${r.name}” from your account? Copies in your browsers are not touched.`)) return;
        try { await A.remove(r.id); await renderWork(); } catch (e) { fail(e); }
      });
    }
    $('b-import-again').hidden = !$('in-saving').checked;
  }

  // ---------- companies ----------
  let companies = [], projects = [];
  async function renderOrgs() {
    const box = $('org-list'); box.replaceChildren();
    try { [companies, projects] = await Promise.all([A.orgs(), A.projects()]); } catch (e) { companies = []; projects = []; fail(e); return; }
    if (!companies.length) make('p', { className: 'acct-small', textContent: 'You are not in any company yet.' }, box);
    for (const o of companies) box.append(await orgBlock(o));
    if (projects.length) {
      make('h3', { textContent: 'Shared projects' }, box); const ul = make('ul', { className: 'acct-list' }, box);
      for (const p of projects) {
        const li = make('li', {}, ul); make('span', { className: 'acct-name', textContent: p.name }, li);
        make('span', { className: 'acct-meta', textContent: p.guest ? `Guest of ${p.host_name} · ${K.GUEST_ROLES[p.role] || ''}` : `Project of ${p.host_name}` }, li);
        make('a', { className: 'acct-link', href: 'team.html#project=' + p.id, textContent: 'Open' }, li).setAttribute('aria-label', 'Open ' + p.name);
      }
    }
  }
  async function orgBlock(o) {
    const el = make('div', { className: 'acct-org' });
    make('h3', { textContent: o.name }, el);
    make('p', { className: 'acct-small', textContent: `Your role: ${K.ROLES[o.role] || o.role}` + (o.country ? ` · ${o.country}` : '') + (o.vat_number ? ` · VAT ${o.vat_number}` : '') + (o.require_mfa ? ' · two-factor required' : '') }, el);
    make('p', { className: 'acct-actions' }, el).append(make('a', { className: 'btn btn-quiet', href: 'team.html', textContent: 'Open the Team page' }));
    const manage = K.canManage(o.role), owner = o.role === 'owner';
    if (manage) {
      make('h4', { textContent: 'Profile' }, el);
      const f = make('form', { noValidate: true }, el);
      const field = (label, value, max) => { const l = make('label', { className: 'acct-field', textContent: label }, f); return make('input', { type: 'text', value: value || '', maxLength: max }, l); };
      const name = field('Company name', o.name, 120), country = field('Country (two letters)', o.country, 2), vat = field('VAT number', o.vat_number, 20);
      const mfaLabel = make('label', { className: 'acct-check' }, f), mfa = make('input', { type: 'checkbox', checked: o.require_mfa }, mfaLabel);
      mfaLabel.append(' Every member must sign in with two-factor to see this company');
      make('p', { className: 'acct-actions' }, f).append(make('button', { type: 'submit', className: 'btn btn-quiet', textContent: 'Save the profile' }));
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (name.value.trim().length < 2) { status('Give the company a name of at least 2 characters.', 'error'); return; }
        if (!K.countryOk(country.value)) { status('Country: two letters, for example PT or DE.', 'error'); return; }
        if (!K.vatOk(vat.value)) { status('VAT number: the country letters, then the number, for example PT123456789.', 'error'); return; }
        try { await A.updateOrg(o.id, { name: name.value, country: country.value, vat_number: vat.value, require_mfa: mfa.checked }); status('Profile saved.', 'ok'); await renderOrgs(); } catch (err) { fail(err); }
      });
    }
    make('h4', { textContent: 'Members' }, el);
    const ul = make('ul', { className: 'acct-list' }, el);
    try {
      for (const m of await A.members(o.id)) {
        const li = make('li', {}, ul);
        make('span', { className: 'acct-name', textContent: m.email + (current && m.user_id === current.id ? ' (you)' : '') }, li);
        const mayEdit = manage && !(current && m.user_id === current.id) && (owner || m.role !== 'owner');
        if (mayEdit) {
          const sel = make('select', {}, li); sel.setAttribute('aria-label', 'Role of ' + m.email);
          for (const r of owner ? ['owner', 'admin', 'member', 'viewer'] : ['admin', 'member', 'viewer']) sel.add(new Option(K.ROLES[r], r, false, r === m.role));
          sel.addEventListener('change', async () => {
            try { await A.setRole(o.id, m.user_id, sel.value); status('Role changed.', 'ok'); } catch (err) { fail(err); await renderOrgs(); }
          });
          make('button', { type: 'button', className: 'acct-link acct-danger', textContent: 'Remove', onclick: async () => {
            if (!confirm(`Remove ${m.email} from ${o.name}? They lose access to its work at once; what they saved stays in the company. Then set a new company passphrase on the Team page, because they know the current one.`)) return;
            try { await A.removeMember(o.id, m.user_id); await renderOrgs(); } catch (err) { fail(err); }
          } }, li);
        } else make('span', { className: 'acct-meta', textContent: K.ROLES[m.role] || m.role }, li);
      }
    } catch (err) { make('li', { className: 'acct-meta', textContent: K.explain(err) }, ul); }
    if (manage) {
      make('h4', { textContent: 'Invite a colleague' }, el);
      const f = make('form', { noValidate: true }, el);
      const row = make('div', { className: 'acct-row' }, f);
      const el1 = make('label', { className: 'acct-field', textContent: 'Their email' }, row), email = make('input', { type: 'email', maxLength: 254, autocomplete: 'off' }, el1);
      const el2 = make('label', { className: 'acct-field', textContent: 'Role' }, row), role = make('select', {}, el2);
      for (const r of ['member', 'viewer', 'admin']) role.add(new Option(K.ROLES[r], r));
      make('p', { className: 'acct-actions' }, f).append(make('button', { type: 'submit', className: 'btn btn-quiet', textContent: 'Make an invitation link' }));
      const out = make('div', { hidden: true }, f);
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!K.emailOk(email.value.trim())) { status('Enter their email address.', 'error'); return; }
        try {
          const link = await A.createInvite(o.id, email.value, role.value);
          out.replaceChildren();
          make('p', { className: 'acct-small', textContent: `Send this link to ${email.value.trim()} yourself (email, chat). It works once, only when signed in with that address, for 7 days. It is shown only now. Give the company passphrase another way, not in the same message.` }, out);
          const r2 = make('div', { className: 'acct-invite-link' }, out), input = make('input', { type: 'text', readOnly: true, value: link }, r2);
          input.setAttribute('aria-label', 'Invitation link');
          make('button', { type: 'button', className: 'btn btn-quiet', textContent: 'Copy', onclick: async () => {
            try { await navigator.clipboard.writeText(link); status('Link copied.', 'ok'); } catch (_) { input.select(); }
          } }, r2);
          out.hidden = false; email.value = '';
          await listInvites();
        } catch (err) { fail(err); }
      });
      const inv = make('ul', { className: 'acct-list' }, el);
      async function listInvites() {
        inv.replaceChildren();
        try {
          for (const i of (await A.invites(o.id)).filter(i => !i.accepted_at && new Date(i.expires_at) > new Date())) {
            const li = make('li', {}, inv);
            make('span', { className: 'acct-name', textContent: `${i.email} · ${K.ROLES[i.role]}` }, li);
            make('span', { className: 'acct-meta', textContent: 'open until ' + new Date(i.expires_at).toLocaleDateString() }, li);
            make('button', { type: 'button', className: 'acct-link', textContent: 'Withdraw', onclick: async () => {
              try { await A.withdrawInvite(i.id); await listInvites(); } catch (err) { fail(err); }
            } }, li);
          }
        } catch (err) { make('li', { className: 'acct-meta', textContent: K.explain(err) }, inv); }
      }
      await listInvites();
    }
    const actions = make('p', { className: 'acct-actions' }, el);
    make('button', { type: 'button', className: 'acct-link', textContent: 'Leave the company', onclick: async () => {
      if (!confirm(`Leave ${o.name}? You lose access to its work; what you saved there stays in the company.`)) return;
      try { await A.leaveOrg(o.id); status(`You left ${o.name}.`, 'ok'); await renderOrgs(); await renderWork(); } catch (err) { fail(err); }
    } }, actions);
    if (owner) make('button', { type: 'button', className: 'acct-link acct-danger', textContent: 'Delete the company', onclick: async () => {
      const typed = prompt(`This deletes ${o.name}, its members' access, all its saved work and the projects it shares, for everyone. Type the company name to confirm.`);
      if (typed === null) return;
      if (typed.trim() !== o.name) { status('The name did not match; nothing was deleted.', 'error'); return; }
      try { await A.deleteOrg(o.id); status(`${o.name} is deleted.`, 'ok'); await renderOrgs(); await renderWork(); } catch (err) { fail(err); }
    } }, actions);
    return el;
  }
  async function createOrgSubmit(event) {
    event.preventDefault();
    const name = $('org-name').value.trim(), country = $('org-country').value, vat = $('org-vat').value;
    if (name.length < 2) { status('Give the company a name of at least 2 characters.', 'error'); return; }
    if (!K.countryOk(country)) { status('Country: two letters, for example PT or DE.', 'error'); return; }
    if (!K.vatOk(vat)) { status('VAT number: the country letters, then the number, for example PT123456789.', 'error'); return; }
    try {
      await A.createOrg(name, country, vat);
      event.target.reset(); $('org-new').open = false;
      status(`${name} is created. You are its owner; invite colleagues below.`, 'ok');
      await renderOrgs();
    } catch (e) { fail(e); }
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
      showSignIn();
      status('Your account and personal work are deleted.', 'ok');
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
    if (!A.enabled) { show('pending'); return; }
    rememberNext();
    const invited = takeInviteFromAddress();
    const available = loadProviders().catch(() => ({}));
    const params = new URLSearchParams(location.search), link = K.emailLink(location.search);
    if (link) history.replaceState(null, '', accountUrl());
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
      providers = await available;
      if (params.has('code') && !data.session) throw Object.assign(new Error('pkce'), { code: 'otp_expired' });
      history.replaceState(null, '', accountUrl() + location.hash);   // the code or link is used: drop it from the address
      if (providerError) status('Sign-in was cancelled or refused by the provider.', 'error');
      if (link && link.type === 'recovery' && data.session) { show('newpw'); $('newpw').focus(); return; }
      if (link && link.type === 'email_change') status('Your new email address is confirmed.', 'ok');
      if (data.session) await afterSignIn(fresh); else {
        showSignIn();
        if (invited || pendingInvite()) status('You have an invitation to work together. Sign in, or create an account, with the email address it was sent to; then you can join.', 'ok');
      }
    } catch (e) {
      history.replaceState(null, '', accountUrl());
      providers = await available;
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
      try { const { error } = await (await A.auth()).linkIdentity({ provider: b.dataset.link, options: { redirectTo: accountUrl(), ...(b.dataset.link === 'azure' && { scopes: 'email' }) } }); if (error) throw error; } catch (e) { fail(e); }
    });
    $('b-mfa-on').addEventListener('click', mfaOn);
    $('b-mfa-off').addEventListener('click', mfaOff);
    $('f-enrol').addEventListener('submit', enrolSubmit);
    $('b-enrol-cancel').addEventListener('click', async () => {
      try { if (enrolling) await (await A.auth()).mfa.unenroll({ factorId: enrolling }); } catch (_) {}
      enrolling = null; await home();
    });
    $('in-saving').addEventListener('change', savingChange);
    $('in-news').addEventListener('change', newsChange);
    $('b-import').addEventListener('click', doImport);
    $('b-import-skip').addEventListener('click', skipImport);
    $('b-import-again').addEventListener('click', offerImport);
    $('b-export').addEventListener('click', doExport);
    $('b-delete').addEventListener('click', () => { $('f-delete').hidden = false; $('delete-confirm').focus(); });
    $('f-delete').addEventListener('submit', deleteSubmit);
    $('so-go').addEventListener('click', signOut);
    $('b-everywhere').addEventListener('click', signOutEverywhere);
    addEventListener('hashchange', () => {
      if (takeInviteFromAddress() && current) { $('join').hidden = false; $('join').scrollIntoView({ block: 'nearest' }); return; }
      if (location.hash === '#signout' && current) show('signout');
    });
    $('b-join').addEventListener('click', join);
    $('b-join-no').addEventListener('click', dropInvite);
    $('f-org-new').addEventListener('submit', createOrgSubmit);
  }

  // A restored history entry must not expose another account's saved-work list.
  addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  wire();
  start();
})();
