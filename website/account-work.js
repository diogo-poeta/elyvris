'use strict';
// "Save to account" and "From account" for a tool. Shown only to someone signed in who has turned on
// saving to the account. No work is sent unless
// the person presses Save. Opening an item uses the tool's own checks, as for a file.
(() => {
  const C = window.ACCOUNT_CONFIG, K = window.AccountCore, A = window.AccountClient;
  const make = (tag, props, parent) => { const n = Object.assign(document.createElement(tag), props || {}); if (parent) parent.append(n); return n; };
  const LINK = 'elyvris-account-linked-';

  // options: { tool, mount, get: () => ({ name, data, formatVersion, localId }), open: (data, row) => bool|Promise, status: (text, isError) => void }
  function attach(o) {
    if (!A || !A.enabled || !o.mount || !A.storedUser()) return null;
    const say = (text, bad) => o.status ? o.status(text, bad) : (note.textContent = text);
    const box = make('span', { className: 'acct-work', hidden: true }, o.mount);
    const note = make('span', { className: 'acct-work-note', role: 'status' });
    let accountId;
    const linkKey = local => LINK + accountId + '-' + o.tool + (local ? '-' + local : '');
    const linked = local => { try { return JSON.parse(sessionStorage.getItem(linkKey(local)) || 'null'); } catch (_) { return null; } };
    const setLinked = (local, row) => { try { row ? sessionStorage.setItem(linkKey(local), JSON.stringify({ id: row.id, revision: row.revision, name: row.name, orgId: row.org_id || null })) : sessionStorage.removeItem(linkKey(local)); } catch (_) {} };

    async function ready() {
      const s = await A.session();
      if (!s) return 'out';
      accountId = s.user.id;
      const lvl = await A.level();
      if (lvl.nextLevel === 'aal2' && lvl.currentLevel !== 'aal2') return 'mfa';
      const set = await A.settings();
      return set && set.save_to_account ? 'on' : 'off';
    }

    async function draw() {
      let state;
      try { state = await ready(); } catch (_) { state = 'error'; }
      box.replaceChildren();
      if (state === 'out' || state === 'error') { box.hidden = true; return state; }
      if (state === 'mfa') { make('a', { target: '_top', href: 'account.html', textContent: 'Finish signing in' }, box); box.hidden = false; return state; }
      if (state === 'off') {
        make('a', { target: '_top', href: 'account.html#saving', textContent: 'Save to account…', title: 'Turn on saving to your Elyvris account first' }, box);
        box.hidden = false; return state;
      }
      if (o.canSave !== false) make('button', { type: 'button', textContent: 'Save to account', onclick: saveDialog }, box);
      make('button', { type: 'button', textContent: 'From account', onclick: openDialog }, box);
      if (o.tool === 'coating') A.spaces().then(list => { if (list.length && !box.querySelector('.acct-team')) make('a', { className: 'acct-team', target: '_top', href: 'team.html', textContent: 'Team' }, box); }).catch(() => {});
      if (!o.status) box.append(note);
      box.hidden = false;
      return state;
    }

    function dialog(title) {
      const d = make('dialog', { className: 'acct-dialog' }, document.body);
      const inner = make('div', {}, d);
      make('h2', { textContent: title }, inner);
      d.addEventListener('close', () => d.remove());
      d.addEventListener('click', e => { if (e.target === d) d.close(); });
      return { d, inner };
    }

    async function saveDialog() {
      let item;
      try { item = await o.get(); } catch (e) { say('Nothing to save: ' + e.message, true); return; }
      if (!item) return;
      if (K.sizeOf(item.data) > K.ITEM_MAX) { say('Too large to save in the account (over 1 MB). Save it as a file instead.', true); return; }
      const link = linked(item.localId);
      const { d, inner } = dialog('Save to your account');
      make('p', { className: 'acct-small', textContent: 'The content is encrypted in this browser. The account service can read the label, so keep private details out of it.' }, inner);
      const field = make('label', { className: 'acct-field', textContent: 'File label' }, inner);
      const name = make('input', { type: 'text', maxLength: 120, value: link ? link.name : K.TOOLS[o.tool] + ' · ' + new Date().toLocaleString() }, field);
      // Business accounts: a new item can go to "My work" or to a company where this person may write.
      let where = null, writable = [];
      try { writable = (await A.spaces()).filter(c => K.canWrite(c.role) && (!c.project || o.tool === 'coating')); } catch (_) { writable = []; }
      if (writable.length) {
        const w = make('label', { className: 'acct-field', textContent: link ? 'Save as new to' : 'Save to' }, inner);
        where = make('select', {}, w);
        where.add(new Option('My work', ''));
        for (const c of writable) where.add(new Option(c.project ? `${c.name} (project ${c.guest ? 'of ' + c.host_name : 'with guests'})` : `${c.name} (shared with its members)`, c.id));
      }
      const existing = link && (!link.orgId || writable.some(c => c.id === link.orgId));
      if (existing) {
        const destination = link.orgId ? writable.find(c => c.id === link.orgId).name : 'My work';
        make('p', { className: 'acct-small', textContent: 'Save changes updates the copy in “' + destination + '”.' }, inner);
      }
      // Coatings of a company keep their versions: a few words help the colleagues who follow them.
      let what = null;
      if (o.tool === 'coating' && writable.length) {
        const f = make('label', { className: 'acct-field', textContent: 'What did you change? (optional, for the others)' }, inner);
        what = make('input', { type: 'text', maxLength: 300 }, f);
        const show = () => { f.hidden = !(where.value || (existing && link.orgId)); };
        where.addEventListener('change', show); show();
      }
      const row = make('p', { className: 'acct-actions' }, inner);
      if (existing) make('button', { type: 'button', className: 'btn', textContent: 'Save changes', onclick: () => go(true) }, row);
      make('button', { type: 'button', className: link ? 'btn btn-quiet' : 'btn', textContent: link ? 'Save as new' : 'Save', onclick: () => go(false) }, row);
      make('button', { type: 'button', className: 'acct-link', textContent: 'Cancel', onclick: () => d.close() }, row);
      d.showModal(); name.select();
      async function go(update) {
        for (const b of row.querySelectorAll('button')) b.disabled = true;
        const payload = { name: name.value, data: item.data, formatVersion: item.formatVersion, note: what ? what.value : '', orgId: update ? link.orgId : (where?.value || null) };
        try {
          let saved;
          try {
            if ((await A.session())?.user.id !== accountId) throw new Error('sign in again');
            saved = await A.save(o.tool, update ? { ...payload, id: link.id, revision: link.revision } : payload);
          } catch (e) {
            if (!(e && e.code === 'conflict')) throw e;
            if (confirm('This item was changed on another device since you opened it. Replace that version with yours? (Cancel keeps both: yours is saved as a new item.)')) saved = await A.save(o.tool, { ...payload, id: link.id, force: true });
            else saved = await A.save(o.tool, { ...payload, orgId: where?.value || null });
          }
          setLinked(item.localId, saved);
          d.close();
          const company = saved.org_id && writable.find(c => c.id === saved.org_id);
          say(company ? `Saved “${saved.name}” to ${company.name}.` + (company.project ? ' Everyone in the project, guests too, sees it on the Team page.' : o.tool === 'coating' ? ' Your colleagues see it on the Team page.' : '') : `Saved “${saved.name}” to your account.`);
        } catch (e) {
          if (e.code === 'vault_cancel' || e.code === 'vault_locked') {
            for (const b of row.querySelectorAll('button')) b.disabled = false;
            if (e.code === 'vault_locked') make('p', { role: 'alert', textContent: K.explain(e) }, inner);
            return;
          }
          d.close();
          say(e && e.code === 'too_big' ? 'Too large to save in the account (over 1 MB).' : K.explain(e), true);
        }
      }
    }

    async function openDialog() {
      const { d, inner } = dialog('Open from your account');
      const list = make('ul', { className: 'acct-list' }, inner);
      make('li', { className: 'acct-meta', textContent: 'Loading…' }, list);
      const row = make('p', { className: 'acct-actions' }, inner);
      make('a', { className: 'acct-link', target: '_top', href: 'account.html#work', textContent: 'All saved work' }, row);
      make('button', { type: 'button', className: 'acct-link', textContent: 'Close', onclick: () => d.close() }, row);
      d.showModal();
      try {
        const [rows, companies] = await Promise.all([A.list(o.tool), A.spaces().catch(() => [])]);
        const orgName = Object.fromEntries(companies.map(c => [c.id, c.name]));
        list.replaceChildren();
        if (!rows.length) make('li', { className: 'acct-meta', textContent: 'Nothing saved for this tool yet.' }, list);
        for (const r of rows) {
          const li = make('li', {}, list);
          make('button', { type: 'button', className: 'acct-pick', textContent: r.name, onclick: async () => { d.close(); await openId(r.id); } }, li);
          make('span', { className: 'acct-meta', textContent: (r.org_id ? (orgName[r.org_id] || 'Company') : 'My work') + ' · ' + new Date(r.updated_at).toLocaleString() }, li);
        }
      } catch (e) { list.replaceChildren(); make('li', { className: 'acct-meta', textContent: K.explain(e) }, list); }
    }

    async function openId(id) {
      try {
        const row = await A.get(id);
        if (row.tool !== o.tool) throw new Error('Wrong tool');
        const ok = await o.open(row.data, row);
        if (ok === false) return;
        let local = null;
        try { local = row.tool === 'notes' && row.data && typeof row.data.id === 'string' ? row.data.id.slice(0, 80) : ((await o.get()) || {}).localId; } catch (_) {}
        setLinked(local, row);
        say(`Opened “${row.name}” from your account.`);
      } catch (e) { say(K.explain(e), true); }
    }

    // A link from the account page: tool.html?account-open=<id>
    const params = new URLSearchParams(location.search);
    const skip = o.acceptLink === false || (location.hash === '#notes' && o.tool !== 'notes');
    const wanted = skip ? null : params.get('account-open');
    draw().then(state => {
      if (!wanted) return;
      params.delete('account-open');
      history.replaceState(history.state, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash);
      if (state === 'on' || state === 'off') { if (/^[0-9a-f-]{36}$/i.test(wanted)) openId(wanted); }
      else if (state === 'mfa') say('Finish signing in (two-factor) to open saved work.', true);
    });
    return { refresh: draw };
  }

  window.AccountWork = Object.freeze({ attach });
})();
