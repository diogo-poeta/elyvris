'use strict';
// Header: "Sign in", or the account menu when someone is signed in in this browser.
// It only reads whether a session is kept here; it makes no network request and loads nothing else.
(() => {
  const C = window.ACCOUNT_CONFIG, K = window.AccountCore;
  if (!C || !C.enabled || !K || window.top !== window.self) return;
  const header = document.querySelector('header.top .top-in');
  if (!header) return;

  function storedUser() {
    let remembered = false;
    try { remembered = localStorage.getItem('elyvris-account-remember') === '1'; } catch (_) {}
    try { return K.storedUser((remembered ? localStorage : sessionStorage).getItem(C.storageKey)); } catch (_) { return null; }
  }
  // The page to come back to after signing in, with the design link of Coatings or Atlas.
  function here() {
    const page = location.pathname.split('/').pop() || 'index.html';
    return K.safeNext(page + (location.hash.startsWith('#d=') ? location.hash : ''));
  }
  const ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';

  const box = document.createElement('div');
  box.className = 'acct-menu';
  const user = storedUser();
  if (!user) {
    const a = document.createElement('a');
    a.href = 'account.html'; a.setAttribute('aria-label', 'Sign in to Elyvris (optional)');
    a.innerHTML = ICON + '<span class="acct-word">Sign in</span>';
    const point = () => { a.href = 'account.html?next=' + encodeURIComponent(here()); };
    a.addEventListener('pointerenter', point); a.addEventListener('focus', point); a.addEventListener('click', point);
    box.append(a);
  } else {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Account menu');
    const initial = document.createElement('span');
    initial.className = 'acct-initial'; initial.textContent = (user.email[0] || '?');
    const word = document.createElement('span');
    word.className = 'acct-word'; word.textContent = 'Account';
    b.append(initial, word);
    const pop = document.createElement('div');
    pop.className = 'acct-pop'; pop.hidden = true; pop.id = 'acct-pop';
    b.setAttribute('aria-controls', pop.id);
    const who = document.createElement('p'); who.textContent = 'Signed in as ' + user.email; pop.append(who);
    for (const [text, href] of [['Saved work', 'account.html#work'], ['Account and security', 'account.html'], ['Sign out', 'account.html#signout']]) {
      const a = document.createElement('a'); a.href = href; a.textContent = text; pop.append(a);
    }
    const toggle = open => { pop.hidden = !open; b.setAttribute('aria-expanded', String(open)); };
    b.addEventListener('click', () => toggle(pop.hidden));
    document.addEventListener('click', e => { if (!box.contains(e.target)) toggle(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { toggle(false); b.focus(); } });
    box.append(b, pop);
  }
  header.append(box);
})();
