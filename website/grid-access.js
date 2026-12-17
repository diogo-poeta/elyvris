'use strict';
// Check the Elyvris account before starting Grid. Grid's private data still requires
// its own session and its own server permissions. Never pass tokens between them.
(() => {
  const account = window.AccountClient;
  const $ = id => document.getElementById(id);
  const login = $('access-login'), message = $('access-message');
  const ownerKey = 'grid-elyvris-owner';
  let owner, timer, stopped = false;

  function forgetGrid() {
    try {
      sessionStorage.removeItem('grid-auth');
      sessionStorage.removeItem(ownerKey);
    } catch (_) { /* no saved Grid session */ }
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    forgetGrid();
    $('main').hidden = $('wall').hidden = true;
    location.reload();
  }

  function retry() {
    if (stopped) return;
    message.textContent = 'Grid could not open. Check your connection and try again.';
    login.textContent = 'Try again';
    login.href = location.href;
    login.hidden = false;
  }

  async function check() {
    const access = await account.verifiedAccess();
    if (stopped) return false;
    if (!access.id || (owner && owner !== access.id)) {
      if (owner) stop();
      else {
        forgetGrid();
        message.textContent = access.reason === 'mfa' ? 'Finish two-factor sign-in to continue.' :
          'Sign in to Elyvris to continue. Grid is still in development.';
        login.hidden = false;
      }
      return false;
    }
    owner = access.id;
    clearTimeout(timer);
    const remaining = access.expiresAt * 1000 - Date.now();
    timer = setTimeout(() => check().catch(stop), Math.max(1000, Math.min(remaining || 300000, 300000)));
    return true;
  }

  function load(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = false;
      script.onload = resolve;
      script.onerror = reject;
      script.src = source.getAttribute('src');
      document.head.append(script);
    });
  }

  async function start() {
    if (window.top !== window.self) return;
    if (!account?.storedUser()) { forgetGrid(); return; }
    login.hidden = true;
    message.textContent = 'Checking your account…';
    if (!await check()) return;
    const auth = await account.auth();
    auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || session?.user?.id !== owner) stop();
      else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setTimeout(() => check().catch(stop), 0);
      }
    });
    try {
      if (sessionStorage.getItem(ownerKey) !== owner) forgetGrid();
      sessionStorage.setItem(ownerKey, owner);
    } catch (_) { /* storage disabled */ }
    window.addEventListener('storage', event => {
      if (!event.key || event.key === window.ACCOUNT_CONFIG.storageKey || event.key === 'elyvris-account-remember') {
        check().catch(stop);
      }
    });
    window.addEventListener('pagehide', () => { $('main').hidden = $('wall').hidden = true; });
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    message.textContent = 'Opening Grid…';
    const modules = [...$('grid-modules').content.querySelectorAll('script')];
    const entry = modules.pop();
    await Promise.all(modules.map(load));
    if (stopped) return;
    document.body.classList.add('locked');
    $('grid-access').hidden = true;
    $('wall').hidden = $('gateLayer').hidden = false;
    await load(entry);
  }

  start().catch(() => {
    document.body.classList.remove('locked');
    $('wall').hidden = $('gateLayer').hidden = true;
    $('grid-access').hidden = false;
    retry();
  });
})();
