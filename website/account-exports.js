'use strict';
// A feature of the hosted interface. Source, canvases and local calculations are public.
// Keep the export callbacks private and check the session at use, even on a restored tab.
(() => {
  const A = window.AccountClient, K = window.AccountCore;
  const make = (parent, tag, props) => {
    const node = Object.assign(document.createElement(tag), props);
    parent.append(node);
    return node;
  };
  function explain(reason) {
    if (document.querySelector('.acct-export-prompt')) return;
    const dialog = make(document.body, 'dialog', { className: 'acct-dialog acct-export-prompt' });
    dialog.setAttribute('aria-labelledby', 'acct-export-title');
    const box = make(dialog, 'div', {});
    const unavailable = reason === 'offline';
    make(box, 'h2', { id: 'acct-export-title', textContent: unavailable ? 'Could not verify your account' :
      reason === 'mfa' ? 'Finish signing in' : 'Sign in to export' });
    make(box, 'p', { textContent: unavailable ? 'Check your connection and try again. Your work is still in this browser.' :
      'A free account lets you download files to your device. Saving an encrypted copy to your account is a separate choice.' });
    const row = make(box, 'div', { className: 'acct-actions' });
    if (!unavailable) {
      const file = location.pathname.split('/').pop();
      make(row, 'a', { className: 'btn', href: K.signInHref(file, location.hash), target: '_top',
        textContent: reason === 'mfa' ? 'Enter security code' : 'Sign in or create account' });
    }
    make(row, 'button', { type: 'button', className: 'acct-link', textContent: 'Keep working', onclick: () => dialog.close() });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
  }

  function bind(button, action) {
    const guest = !A?.storedUser();
    button.classList.toggle('acct-locked', guest);
    if (guest) button.setAttribute('aria-description', 'Sign in to export');
    let busy = false;
    button.addEventListener('click', async () => {
      if (busy) return;
      if (!A?.storedUser()) { explain('guest'); return; }
      busy = true;
      button.setAttribute('aria-busy', 'true');
      try {
        const session = await A.session();
        if (!session) { explain('guest'); return; }
        // Verify this exact token and its MFA level, not just the cached header state.
        const auth = await A.auth();
        const { data, error } = await auth.getUser(session.access_token);
        if (error && (!error.status || error.status >= 500)) throw error;
        const user = data?.user;
        if (error || !user?.email_confirmed_at || user.is_anonymous || user.id !== session.user.id) {
          explain('guest'); return;
        }
        const level = await A.level();
        const needsMfa = user.factors?.some(f => f.status === 'verified') || level.nextLevel === 'aal2';
        if (needsMfa && level.currentLevel !== 'aal2') { explain('mfa'); return; }
        if ((await A.session())?.access_token !== session.access_token) { explain('guest'); return; }
      } catch (_) {
        explain('offline'); return;
      } finally {
        busy = false;
        button.removeAttribute('aria-busy');
      }
      await action();
    });
  }
  window.AccountExports = Object.freeze({ bind });
})();
