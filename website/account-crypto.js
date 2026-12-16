'use strict';
// Version 1 stores only the encrypted content. Public labels and service metadata remain searchable.
// No account password, provider token or persisted key is used for work encryption.
(function (root) {
  const utf8 = new TextEncoder();
  const fail = code => Object.assign(new Error(code), { code });
  const random = size => crypto.getRandomValues(new Uint8Array(size));
  function encode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
  }
  const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const associated = (tool, scope) => utf8.encode(JSON.stringify(['elyvris-work', 1, tool, scope]));
  async function derive(phrase, salt) {
    if (!crypto.subtle || !phrase || phrase.trim().length < 16 || salt.length !== 16) throw fail('vault_locked');
    const material = await crypto.subtle.importKey('raw', utf8.encode(phrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  // An import batch can reuse the derived key. Each item always gets an independent random IV.
  async function writer(phrase) {
    const salt = random(16), key = await derive(phrase, salt);
    return async (data, tool, scope) => {
      const iv = random(12);
      const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: associated(tool, scope) },
        key, utf8.encode(JSON.stringify(data)));
      return { elyvris_vault: 1, salt: encode(salt), iv: encode(iv), ciphertext: encode(new Uint8Array(body)) };
    };
  }
  async function decrypt(box, tool, scope, phrase) {
    try {
      if (box?.elyvris_vault !== 1 || typeof box.ciphertext !== 'string' || box.ciphertext.length > 1048576) throw fail('vault_locked');
      const iv = decode(box.iv);
      if (iv.length !== 12) throw fail('vault_locked');
      const key = await derive(phrase, decode(box.salt));
      const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: associated(tool, scope) },
        key, decode(box.ciphertext));
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch (_) { throw fail('vault_locked'); }
  }

  // A native dialog rather than prompt() keeps the passphrase masked. Remove inputs on every exit.
  function ask({ create, shared, label }) {
    return new Promise((resolve, reject) => {
      const add = (parent, tag, props) => {
        const node = Object.assign(document.createElement(tag), props);
        parent.append(node); return node;
      };
      const d = add(document.body, 'dialog', { className: 'acct-dialog acct-vault' });
      const box = add(d, 'div', {});
      const heading = create ? 'Protect your work' : 'Unlock your work';
      d.setAttribute('aria-label', heading);
      add(box, 'h2', { textContent: heading });
      add(box, 'p', { textContent: label });
      add(box, 'p', { className: 'acct-small', textContent: create
        ? 'Use a separate passphrase of at least 16 characters, such as five random words. Keep it safe. Elyvris cannot recover it.'
        : 'Enter the work passphrase you used when saving. Your sign-in password is separate.' });
      if (shared) add(box, 'p', { className: 'acct-small', textContent: 'Use a company passphrase. Share it privately with authorised colleagues outside Elyvris. Never share a personal passphrase.' });
      const form = add(box, 'form', { noValidate: true, autocomplete: 'off' });
      const field = text => add(add(form, 'label', { className: 'acct-field', textContent: text }), 'input',
        { type: 'password', required: true, maxLength: 256, autocomplete: 'off', spellcheck: false });
      const first = field('Work passphrase'), second = create ? field('Repeat passphrase') : null;
      const error = add(form, 'p', { role: 'alert' });
      const actions = add(form, 'div', { className: 'acct-actions' });
      add(actions, 'button', { type: 'submit', className: 'btn', textContent: create ? 'Encrypt and save' : 'Unlock' });
      add(actions, 'button', { type: 'button', className: 'acct-link', textContent: 'Cancel', onclick: () => d.close() });
      let answer;
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (first.value.trim().length < 16) { error.textContent = 'Use at least 16 characters.'; return; }
        if (second && first.value !== second.value) { error.textContent = 'Passphrases do not match.'; return; }
        answer = first.value;
        d.close();
      });
      d.addEventListener('close', () => {
        form.reset(); d.remove();
        if (answer) resolve(answer); else reject(fail('vault_cancel'));
      }, { once: true });
      d.showModal(); first.focus();
    });
  }
  const api = Object.freeze({ writer, decrypt, ask });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccountVault = api;
})(typeof window !== 'undefined' ? window : globalThis);
