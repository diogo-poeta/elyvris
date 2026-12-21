// The finish belongs to the current session, never to an imported design.
(() => {
  'use strict';
  function bind(view) {
    const $ = id => document.getElementById(id);
    const classic = $('finish-classic'), lustre = $('finish-lustre'), dialog = $('finish-preview');
    const images = $('finish-images'), split = $('finish-split'), info = $('finish-info');
    const account = window.AccountClient, prompt = info.textContent;
    let owner = null, timer, request = 0;

    function select(id, unlocked) {
      owner = id;
      classic.setAttribute('aria-pressed', String(!owner));
      lustre.setAttribute('aria-pressed', String(!!owner));
      $('finish-lock').toggleAttribute('hidden', unlocked);
      lustre.title = unlocked ? 'Apply Lustre' : 'Preview Lustre';
      $('finish-status').textContent = owner ? 'Lustre active' : lustre.title;
      view.redraw();
    }
    function reset(unlocked = false) {
      ++request;
      clearTimeout(timer);
      lustre.removeAttribute('aria-busy');
      select(null, unlocked);
    }
    function compare() {
      images.style.setProperty('--split', split.value + '%');
      split.setAttribute('aria-valuetext', split.value + '% Classic, ' + (100 - split.value) + '% Lustre');
    }
    function preview(reason) {
      const pair = reason === 'gpu' ? null : view.preview();
      images.replaceChildren(...(pair || []));
      images.parentElement.hidden = !pair;
      split.value = '40'; compare();
      info.textContent = reason === 'gpu' ? 'Lustre is unavailable on this device. Classic is still available.' :
        !pair ? 'Add a shape to preview Lustre.' :
        reason === 'offline' ? 'Connect to verify paid access. Classic is still available.' : prompt;
      $('finish-login').hidden = !['guest', 'mfa'].includes(reason);
      $('finish-login').textContent = reason === 'mfa' ? 'Finish signing in' : 'Sign in';
      $('finish-login').href = window.AccountCore.signInHref('studio.html', location.hash);
      dialog.showModal();
    }
    async function check(apply) {
      const current = ++request;
      clearTimeout(timer);
      if (apply) lustre.setAttribute('aria-busy', 'true');
      let access;
      try { access = await account.verifiedAccess(); }
      catch (_) { access = { reason: 'offline' }; }
      if (current !== request) return;
      lustre.removeAttribute('aria-busy');
      if (apply && !view.prepareLustre()) { reset(); preview('gpu'); return; }
      if (!access.id || !access.studioLustre || (owner && owner !== access.id)) {
        reset();
        if (apply) preview(access.reason);
        return;
      }
      select(apply ? access.id : owner, true);
      if (owner) timer = setTimeout(() => check(false), Math.max(1000, Math.min(300000, access.expiresAt * 1000 - Date.now())));
    }
    $('finish-switch').hidden = false;
    classic.addEventListener('click', () => reset($('finish-lock').hasAttribute('hidden')));
    lustre.addEventListener('click', () => check(true));
    split.addEventListener('input', compare);
    $('finish-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => images.replaceChildren());
    window.addEventListener('offline', () => reset());
    window.addEventListener('pagehide', () => reset());
    window.addEventListener('storage', e => {
      if (!e.key || e.key === window.ACCOUNT_CONFIG.storageKey) reset();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && owner) check(false);
    });
    reset();
    if (account?.storedUser()) {
      check(false);
      account.auth().then(auth => auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || (owner && session?.user?.id !== owner)) reset();
      })).catch(() => reset());
    }
    return {
      active: () => !!owner,
      allowFigure(access) {
        if (!owner || (access?.id === owner && access.studioLustre)) return true;
        reset();
        preview(access?.reason);
        return false;
      }
    };
  }
  window.StudioFinish = Object.freeze({ bind });
})();
