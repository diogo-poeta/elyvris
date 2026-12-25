'use strict';
// Only encrypted content is stored. Public labels and service metadata remain searchable.
// Personal work (format 1): a key derived from a passphrase, asked each time and never kept.
// Company work (format 2): one random company key, itself encrypted with the company passphrase. After
// the passphrase is typed once, this browser keeps the key in a form scripts can use but not read out,
// until sign-out or a time limit. No account password or provider token is used for any of this.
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
  const okPhrase = phrase => typeof phrase === 'string' && phrase.trim().length >= 16;
  async function derive(phrase, salt) {
    if (!crypto.subtle || !okPhrase(phrase) || salt.length !== 16) throw fail('vault_locked');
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

  // ---------- company key ----------
  // wrapped: { v, salt, iv, key, older }. 'key' is the random company key encrypted with the passphrase.
  // 'older' holds the keys before it, encrypted with this one, so a new passphrase also opens earlier work.
  const aes = (raw, uses) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, uses);
  const bound = (...parts) => utf8.encode(JSON.stringify(parts));
  async function lock(key, bytes, aad) {
    const iv = random(12);
    return { iv: encode(iv), ciphertext: encode(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, bytes))) };
  }
  async function unlock(key, box, aad) {
    const iv = decode(box.iv);
    if (iv.length !== 12) throw fail('vault_locked');
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, decode(box.ciphertext)));
  }
  // A new company key as generation `gen`. `older`: { generation: raw key } from openCompanyKey.
  async function newCompanyKey(org, gen, phrase, older) {
    const salt = random(16), outer = await derive(phrase, salt), raw = random(32);
    const wrapped = { v: 1, salt: encode(salt), key: await lock(outer, raw, bound('elyvris-company-key', 1, org, gen)) };
    const before = Object.fromEntries(Object.entries(older || {}).map(([g, k]) => [g, encode(k)]));
    wrapped.older = await lock(await aes(raw, ['encrypt']), utf8.encode(JSON.stringify(before)), bound('elyvris-company-older', 1, org, gen));
    return { wrapped, keys: { ...older, [gen]: raw } };
  }
  // The company keys this passphrase opens, as { generation: raw key }.
  async function openCompanyKey(org, gen, wrapped, phrase) {
    try {
      if (wrapped?.v !== 1) throw fail('vault_locked');
      const raw = await unlock(await derive(phrase, decode(wrapped.salt)), wrapped.key, bound('elyvris-company-key', 1, org, gen));
      if (raw.length !== 32) throw fail('vault_locked');
      const before = JSON.parse(new TextDecoder().decode(await unlock(await aes(raw, ['decrypt']), wrapped.older, bound('elyvris-company-older', 1, org, gen))));
      return { ...Object.fromEntries(Object.entries(before).map(([g, k]) => [g, decode(k)])), [gen]: raw };
    } catch (_) { throw fail('vault_locked'); }
  }
  // The keys of a shared project, to seal with the key of its host company, so that colleagues there need no second passphrase.
  const packKeys = keys => Object.fromEntries(Object.entries(keys).map(([g, k]) => [g, encode(k)]));
  const unpackKeys = packed => Object.fromEntries(Object.entries(packed).map(([g, k]) => [g, decode(k)]));
  const usable = raw => aes(raw, ['encrypt', 'decrypt']);
  // `place` says what the content is and where it belongs: a box moved elsewhere does not open.
  async function seal(data, gen, key, place) {
    const box = await lock(key, utf8.encode(JSON.stringify(data)), bound('elyvris-company', 2, gen, ...place));
    return { elyvris_vault: 2, gen, ...box };
  }
  async function open(box, key, place) {
    try {
      if (box?.elyvris_vault !== 2 || typeof box.ciphertext !== 'string' || box.ciphertext.length > 1048576) throw fail('vault_locked');
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await unlock(key, box, bound('elyvris-company', 2, box.gen, ...place))));
    } catch (_) { throw fail('vault_locked'); }
  }

  // Easy to read out and type: twelve random syllables, 80 possible each (about 75 bits).
  function suggest() {
    const C = 'bdfgklmnprstvzjh', V = 'aeiou', out = [];
    while (out.length < 12) { const [b] = random(1); if (b < 240) out.push(C[b % 16] + V[Math.floor(b / 16) % 5]); }
    return [0, 3, 6, 9].map(i => out.slice(i, i + 3).join('')).join('-');
  }

  // ---------- keys kept in this browser ----------
  const STORE = 'elyvris-company-keys';
  function store(mode, work) {
    return new Promise((resolve, reject) => {
      const o = indexedDB.open(STORE, 1);
      o.onupgradeneeded = () => o.result.createObjectStore('keys');
      o.onerror = () => reject(o.error);
      o.onsuccess = () => {
        const t = o.result.transaction('keys', mode), r = work(t.objectStore('keys'));
        t.oncomplete = () => { o.result.close(); resolve(r && r.result); };
        t.onerror = t.onabort = () => { o.result.close(); reject(t.error); };
      };
    });
  }
  const session = new Map();   // when the browser refuses storage, keys last as long as the page
  async function keep(user, org, keys, hours) {
    const until = Date.now() + hours * 3600e3;
    for (const [gen, raw] of Object.entries(keys)) {
      const id = [user, org, gen].join(':'), item = { key: await usable(raw), until };
      session.set(id, item);
      try { await store('readwrite', s => s.put(item, id)); } catch (_) {}
    }
  }
  async function kept(user, org, gen) {
    const id = [user, org, gen].join(':');
    let item = session.get(id);
    if (!item) { try { item = await store('readonly', s => s.get(id)); } catch (_) {} }
    if (!item) return null;
    if (item.until < Date.now()) { session.delete(id); try { await store('readwrite', s => s.delete(id)); } catch (_) {} return null; }
    session.set(id, item);
    return item.key;
  }
  async function forget() { session.clear(); try { await store('readwrite', s => s.clear()); } catch (_) {} }

  // ---------- questions ----------
  const K = word => word[0].toUpperCase() + word.slice(1);
  const add = (parent, tag, props) => { const node = Object.assign(document.createElement(tag), props); parent.append(node); return node; };
  // Asks for the passphrase of a company or shared project, or for a new one. `attempt(answers)` does the work while the dialog is
  // open, so a wrong passphrase can be corrected in place.
  function askCompany({ create, change, company, project, attempt }) {
    const of = project ? 'project' : 'company', others = project ? 'guests' : 'colleagues';
    return new Promise((resolve, reject) => {
      const d = add(document.body, 'dialog', { className: 'acct-dialog acct-vault acct-company-key' });
      const box = add(d, 'div', {}), heading = change ? `New ${of} passphrase` : create ? `Choose the ${of} passphrase` : `${K(of)} passphrase`;
      d.setAttribute('aria-label', heading);
      add(box, 'h2', { textContent: heading });
      add(box, 'p', { textContent: create ? (project ? `It protects the project “${company}”. Each guest types it once in their browser; your colleagues do not need it. Do not use your company passphrase.` : `One passphrase protects everything ${company} shares here. Each colleague types it once in their browser.`)
        : `Type it once. This browser then opens and saves the work of ${company} until you sign out.` });
      const form = add(box, 'form', { noValidate: true, autocomplete: 'off' });
      const field = (text, type) => add(add(form, 'label', { className: 'acct-field', textContent: text }), 'input', { type, maxLength: 256, autocomplete: 'off', spellcheck: false });
      let old = null, lost = null;
      if (change) {
        old = field('Current passphrase', 'password');
        const l = add(form, 'label', { className: 'acct-check' });
        lost = add(l, 'input', { type: 'checkbox' }); l.append(' We lost the current passphrase. Start again: work saved until now can no longer be opened.');
        lost.addEventListener('change', () => { old.disabled = lost.checked; });
      }
      const first = field(create ? 'New passphrase' : `${K(of)} passphrase`, create ? 'text' : 'password');
      let stored = null;
      if (create) {
        first.value = suggest();
        const row = add(form, 'p', { className: 'acct-actions' });
        add(row, 'button', { type: 'button', className: 'acct-link', textContent: 'Copy', onclick: async () => { try { await navigator.clipboard.writeText(first.value); } catch (_) { first.select(); } } });
        add(row, 'button', { type: 'button', className: 'acct-link', textContent: 'Suggest another', onclick: () => { first.value = suggest(); } });
        add(form, 'p', { className: 'acct-small', textContent: `Keep it in your password manager and give it to ${others} by another channel than the invitation. Elyvris never receives it and cannot recover it.` });
        const l = add(form, 'label', { className: 'acct-check' });
        stored = add(l, 'input', { type: 'checkbox' }); l.append(' I have stored it in a safe place');
      }
      const error = add(form, 'p', { role: 'alert' }), actions = add(form, 'div', { className: 'acct-actions' });
      const go = add(actions, 'button', { type: 'submit', className: 'btn', textContent: create ? 'Use this passphrase' : 'Open' });
      add(actions, 'button', { type: 'button', className: 'acct-link', textContent: 'Cancel', onclick: () => d.close() });
      let done = false, result;
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!okPhrase(first.value)) { error.textContent = create ? 'Use at least 16 characters.' : `The ${of} passphrase has at least 16 characters.`; return; }
        if (stored && !stored.checked) { error.textContent = 'Store it first, then tick the box.'; return; }
        if (old && !lost.checked && !okPhrase(old.value)) { error.textContent = 'Type the current passphrase, or tick that you lost it.'; return; }
        go.disabled = true; error.textContent = '';
        try { result = await attempt({ phrase: first.value.trim(), old: old && !lost.checked ? old.value.trim() : null }); done = true; d.close(); }
        catch (e) { error.textContent = e && e.code === 'vault_locked' ? (change ? 'The current passphrase is not right.' : `That is not the ${of} passphrase.`) : root.AccountCore.explain(e); }
        finally { go.disabled = false; }
      });
      d.addEventListener('close', () => { form.reset(); d.remove(); done ? resolve(result) : reject(fail('vault_cancel')); }, { once: true });
      d.showModal(); (old || first).focus();
    });
  }

  // A native dialog rather than prompt() keeps the passphrase masked. Remove inputs on every exit.
  function ask({ create, shared, label }) {
    return new Promise((resolve, reject) => {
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
  const api = Object.freeze({ writer, decrypt, ask, newCompanyKey, openCompanyKey, packKeys, unpackKeys, usable, seal, open, suggest, keep, kept, forget, askCompany });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccountVault = api;
})(typeof window !== 'undefined' ? window : globalThis);
