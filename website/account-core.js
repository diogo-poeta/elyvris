'use strict';
// Elyvris accounts: small rules shared by the account page, the header menu and the tools.
// No network, no storage writes: plain functions, also loaded by the Node checks (scripts/check-accounts.cjs).
(function (root) {
  // Pages a sign-in may return to. Anything else returns to the account page itself.
  const PAGES = ['index.html', 'metal-films.html', 'studio.html', 'coating.html', 'atlas.html', 'research.html', 'services.html', 'play.html',
    'coating-report.html', 'coating-validation.html', 'team.html', 'case-uvc-coating.html', 'case-tio2-anapole.html', 'privacy.html', 'account.html'];
  const TOOLS = { studio: 'Studio', coating: 'Coatings', atlas: 'Atlas', notes: 'Notes' };
  const TOOL_PAGE = { studio: 'studio.html', coating: 'coating.html', atlas: 'atlas.html', notes: 'studio.html' };
  const PASSWORD_MIN = 12, PASSWORD_MAX = 72;   // 72: the longest password the Supabase server accepts

  // The page to return to after signing in: a known page name, optionally with a design link (#d=...) or one item of the Team page.
  // Never a full address, so a link cannot send someone to another site after they sign in.
  function safeNext(value) {
    if (typeof value !== 'string' || value.length > 16384) return 'account.html';
    const m = value.match(/^([a-z0-9-]+\.html)(#[A-Za-z0-9%._~!*'()&+=-]*)?$/);
    if (!m || !PAGES.includes(m[1])) return 'account.html';
    return m[1] + (m[2] && /^#(d=|notes$|item=[0-9a-f-]{36}$)/.test(m[2]) ? m[2] : '');
  }

  // A fragment never goes to the web host. In particular, keep coating designs out of query strings.
  function signInHref(page, hash) {
    const next = safeNext(page === 'notes.html' ? 'studio.html#notes' : page + (hash || ''));
    const [file, fragment] = next.split('#');
    return 'account.html?next=' + file + (fragment ? '#return=' + encodeURIComponent(fragment) : '');
  }

  // Why a new password cannot be used, or '' if it can. The server checks again, and also refuses
  // passwords found in data breaches when that check is turned on in the project.
  function passwordProblem(pw, email) {
    if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
    if (new TextEncoder().encode(pw).length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
    if (/^(.)\1+$/.test(pw)) return 'Use more than one repeated character.';
    if (email && pw.toLowerCase().includes(String(email).split('@')[0].toLowerCase()) && String(email).split('@')[0].length >= 4) return 'Do not use your email name in the password.';
    return '';
  }
  const emailOk = e => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  // The confirmation and reset links in the emails: ?token_hash=...&type=...
  function emailLink(search) {
    const p = new URLSearchParams(search || '');
    const hash = p.get('token_hash'), type = p.get('type');
    if (!hash || !/^[A-Za-z0-9_-]{6,200}$/.test(hash)) return null;
    if (!['signup', 'email', 'recovery', 'email_change'].includes(type)) return null;
    return { token_hash: hash, type };
  }

  // Who is signed in, read from the session kept in this browser (no network). Only for showing
  // the header menu: the server decides what the person may do.
  function storedUser(text) {
    try {
      const s = JSON.parse(text || 'null');
      const u = s && (s.user || (s.currentSession && s.currentSession.user));
      if (!u || typeof u.email !== 'string' || !s.refresh_token && !(s.currentSession && s.currentSession.refresh_token)) return null;
      return { email: u.email };
    } catch (_) { return null; }
  }

  // A saved item's name: one line, at most 120 characters.
  function cleanName(name, fallback) {
    const n = String(name || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    return n || fallback || 'Untitled';
  }

  // A note, or what changed in a version: several lines, at most 2,000 characters.
  const cleanNote = text => String(text || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, 2000);

  // Local work this browser holds, as items ready to copy into the account.
  // studioText: localStorage 'elyvris-studio-project-v1'; notes: the records of IndexedDB 'elyvris-notes'.
  function localItems(studioText, notes) {
    const out = [];
    try {
      const p = JSON.parse(studioText || 'null');
      if (p && p.format === 'elyvris-studio-project' && Array.isArray(p.shapes) && p.shapes.length) {
        out.push({ tool: 'studio', name: cleanName('Studio project, ' + String(p.saved || '').slice(0, 10), 'Studio project'),
          data: p, client_id: 'studio-local', format_version: Math.max(1, Math.floor(+p.version) || 1),
          summary: p.shapes.length + (p.shapes.length === 1 ? ' shape' : ' shapes') });
      }
    } catch (_) { /* nothing usable */ }
    for (const n of Array.isArray(notes) ? notes : []) {
      if (!n || typeof n.id !== 'string' || !Array.isArray(n.blocks)) continue;
      const empty = !String(n.title || '').trim() && n.blocks.every(b => b.type === 'text' && !String(b.text || '').trim());
      if (empty) continue;
      out.push({ tool: 'notes', name: cleanName(n.title, 'Untitled note'), data: n, client_id: ('note-' + n.id).slice(0, 80),
        format_version: 1, summary: n.blocks.length + (n.blocks.length === 1 ? ' block' : ' blocks') });
    }
    return out;
  }

  // Bytes of an item as the database stores it (roughly: the JSON text). Items over 1 MB are refused there.
  const sizeOf = data => new TextEncoder().encode(JSON.stringify(data)).length;
  const ITEM_MAX = 1048576 - 4096;

  // The file of "Download my data".
  function exportBundle(user, settings, rows, companies, when) {
    if (companies instanceof Date) { when = companies; companies = []; }
    return {
      kind: 'elyvris-account-export', exported: (when || new Date()).toISOString(),
      account: user ? { id: user.id, email: user.email, created_at: user.created_at, last_sign_in_at: user.last_sign_in_at,
        sign_in_methods: (user.identities || []).map(i => ({ provider: i.provider, created_at: i.created_at, email: i.identity_data && i.identity_data.email })),
        two_factor: (user.factors || []).filter(f => f.status === 'verified').map(f => ({ type: f.factor_type, created_at: f.created_at })) } : null,
      settings: settings || null,
      companies: (companies || []).map(c => ({ id: c.id, name: c.name, country: c.country, vat_number: c.vat_number, your_role: c.role })),
      saved_work: (rows || []).map(r => ({ id: r.id, tool: r.tool, name: r.name, format_version: r.format_version, company: r.org_id || null,
        created_at: r.created_at, updated_at: r.updated_at, data: r.data }))
    };
  }

  // Plain words for the errors the Auth server sends.
  function explain(error) {
    const code = error && (error.code || error.error_code) || '', msg = String(error && error.message || '');
    const known = {
      vault_locked: 'Check the work passphrase. The file may also have been changed or damaged.',
      vault_cancel: 'Cancelled. Your work has not changed.',
      no_company_key: 'There is no passphrase yet. An owner or admin of the company chooses it on the Team page.',
      old_key: 'This was saved before the passphrase was lost and replaced, so it cannot be opened.',
      not_allowed: 'Your role does not allow this.',
      too_big: 'This encrypted item exceeds 1 MB. Save it as a file instead.',
      invalid_credentials: 'The email or the password is wrong, or the email is not confirmed yet.',
      email_not_confirmed: 'The email or the password is wrong, or the email is not confirmed yet.',
      weak_password: 'This password is too weak or has appeared in a data breach. Choose another.',
      over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
      over_email_send_rate_limit: 'Too many emails were sent. Wait a few minutes and try again.',
      captcha_failed: 'The check that you are a person did not pass. Try again.',
      same_password: 'Choose a password different from the current one.',
      mfa_verification_failed: 'That code is not right. Codes change every 30 seconds.',
      reauthentication_needed: 'Sign in again first.',
      identity_already_exists: 'That sign-in method already belongs to another account.',
      single_identity_not_deletable: 'Keep at least one way to sign in.',
      otp_expired: 'This link has expired or was already used. Ask for a new one.'
    };
    if (known[code]) return known[code];
    if (/fetch|network|offline/i.test(msg)) return 'No connection to the account service. Check your connection and try again.';
    if (/rate limit/i.test(msg)) return known.over_request_rate_limit;
    if (/captcha/i.test(msg)) return known.captcha_failed;
    if (/sign in again/i.test(msg)) return 'For safety, sign in again (less than 10 minutes ago) to do this.';
    if (/account full/i.test(msg)) return 'Your account is full (500 items). Delete some saved work first.';
    if (/company full: at most 2000/i.test(msg)) return 'This company is full (2000 items). Delete some of its saved work first.';
    if (/company full: at most 50/i.test(msg)) return 'This company already has 50 members.';
    if (/at most 50 projects/i.test(msg)) return 'This company has 50 shared projects. Delete one you no longer need first.';
    if (/project full/i.test(msg)) return 'This project already has 200 coatings.';
    if (/name the company of the guest/i.test(msg)) return 'Write the company of the guest.';
    if (/too many notes/i.test(msg)) return 'This design already has 500 notes. Delete some first.';
    if (/company key was changed meanwhile/i.test(msg)) return 'Someone else set a new passphrase meanwhile. Reload the page.';
    if (/too many open invitations/i.test(msg)) return 'This company has 100 open invitations. Withdraw some first.';
    if (/at most 10 companies/i.test(msg)) return 'You can create at most 10 companies.';
    if (/company needs an owner|last owner/i.test(msg)) return 'A company needs an owner. Make someone else owner first, or delete the company.';
    if (/invitation is for another email/i.test(msg)) return 'This invitation is for another email address. Sign in with the address it was sent to.';
    if (/invitation is not valid/i.test(msg)) return 'This invitation is not valid any more: it was used, withdrawn or has expired (after 7 days). Ask for a new one.';
    if (/only owners and admins/i.test(msg)) return 'Only owners and admins of the company can do this.';
    if (/two-factor needed/i.test(msg)) return 'Turn on two-factor sign-in and sign in with it first: this company requires it.';
    if (/check constraint|violates check/i.test(msg)) return 'Something in the form is not in the expected format.';
    return 'Something went wrong. Try again in a moment.';
  }

  // Business accounts: roles in plain words, and the invitation secret from an #invite=... link.
  const ROLES = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer', commenter: 'Can comment' };
  const GUEST_ROLES = { commenter: 'Can comment', member: 'Can edit' };   // people of another company, in a shared project
  const canWrite = role => role === 'owner' || role === 'admin' || role === 'member';
  const canComment = role => canWrite(role) || role === 'commenter';
  const canManage = role => role === 'owner' || role === 'admin';
  function inviteSecret(hash) {
    const m = String(hash || '').match(/^#invite=([0-9a-f]{64})$/);
    return m ? m[1] : null;
  }
  const vatOk = v => !v || /^[A-Z]{2}[A-Z0-9]{2,13}$/.test(String(v).replace(/\s+/g, '').toUpperCase());
  const countryOk = c => !c || /^[A-Za-z]{2}$/.test(String(c).trim());

  const api = Object.freeze({ ROLES, GUEST_ROLES, canWrite, canComment, canManage, inviteSecret, vatOk, countryOk, PAGES, TOOLS, TOOL_PAGE, PASSWORD_MIN, PASSWORD_MAX, ITEM_MAX, safeNext, signInHref, passwordProblem, emailOk,
    emailLink, storedUser, cleanName, cleanNote, localItems, sizeOf, exportBundle, explain });
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AccountCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
