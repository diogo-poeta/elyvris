'use strict';
// Team page: the coatings a company shares, who changed them, every version and the notes beside them.
// Content is opened in this browser with the company key (account-crypto.js); this file only shows it.
// It records nothing about the people who look: "new" marks are kept in this browser alone.
(() => {
  const A = window.AccountClient, K = window.AccountCore, E = window.CoatingEngine, C = window.CoatingCompare;
  const $ = id => document.getElementById(id);
  const make = (tag, props, parent) => { const n = Object.assign(document.createElement(tag), props || {}); if (parent) parent.append(n); return n; };
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const SVG = 'http://www.w3.org/2000/svg', POLL = 60000;

  let core = null, me = null, companies = [], company = null, canSave = false;
  let members = {}, rows = [], noteRows = [], person = '', selected = null;
  let history = [], against = null, locked = false, turn = 0;   // turn: answers that arrive after another click are dropped

  // ---------- words ----------
  function status(text, kind = '') { const s = $('status'); s.textContent = text; s.dataset.kind = kind; }
  const fail = e => { if (!(e && e.code === 'vault_cancel')) status(K.explain(e), 'error'); };
  const email = id => members[id] || '';
  const name = id => id === me.id ? 'You' : email(id).split('@')[0] || 'Someone who left';
  function when(iso) {
    const t = new Date(iso), min = (Date.now() - t) / 60000;
    if (min < 1) return 'just now';
    if (min < 60) return `${Math.floor(min)} min ago`;
    if (min < 60 * 20 && t.toDateString() === new Date().toDateString()) return `${Math.floor(min / 60)} h ago`;
    return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(t.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  }
  const badge = (id, parent) => make('span', { className: 'who', textContent: (email(id)[0] || '?'), title: email(id) || 'No longer in the company', ariaHidden: 'true' }, parent);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // ---------- what is new, kept in this browser ----------
  const seenKey = () => `elyvris-team-seen-${me.id}-${company.id}`;
  let seen = null;
  function loadSeen() { try { seen = JSON.parse(localStorage.getItem(seenKey()) || 'null'); } catch (_) { seen = null; } }
  function saveSeen() { try { localStorage.setItem(seenKey(), JSON.stringify(seen)); } catch (_) {} }
  // The newest thing a colleague did to an item: a save or a note.
  const latest = r => Math.max(r.updated_by !== me.id ? +new Date(r.updated_at) : 0, ...noteRows.filter(n => n.work_id === r.id && n.written_by !== me.id).map(n => +new Date(n.created_at)));
  const isNew = r => latest(r) > (seen.items[r.id] || seen.since);
  function markSeen(r) { seen.items = Object.fromEntries(Object.entries(seen.items).filter(([id]) => rows.some(x => x.id === id))); seen.items[r.id] = Math.max(Date.now(), latest(r)); saveSeen(); }

  // ---------- one message instead of the room ----------
  function gate(title, text, ...actions) {
    $('room').hidden = true; $('gate').hidden = false;
    $('gate-title').textContent = title; $('gate-text').textContent = text; $('gate-actions').replaceChildren();
    actions.forEach(([label, go], i) => {
      const n = typeof go === 'string' ? make('a', { href: go }) : make('button', { type: 'button', onclick: go });
      n.className = i ? 'btn btn-quiet' : 'btn'; n.textContent = label; $('gate-actions').append(n);
    });
  }

  // ---------- list ----------
  function read(design) { try { return { ok: C.read(design, core) }; } catch (e) { return { error: e.message || 'This design cannot be read.' }; } }
  function spark(parent, d) {
    const svg = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
    svg.setAttribute('viewBox', '0 0 100 50'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    if (d && d.covered) {
      const key = E.GOALS[d.goal.kind].key, n = 48;
      const y = Array.from({ length: n + 1 }, (_, i) => E.at(d.stack, d.span.from + (d.span.to - d.span.from) * i / n, d.goal.angle, d.goal.pol)[key]);
      const top = d.goal.kind === 'ar' ? Math.max(0.01, ...y) : 1;
      p.setAttribute('d', y.map((v, i) => `${i ? 'L' : 'M'}${(i / n * 100).toFixed(1)} ${(48 - 46 * v / top).toFixed(1)}`).join(''));
    }
    svg.append(p); parent.append(svg);
  }
  function drawList() {
    const box = $('items'); box.replaceChildren();
    const shown = rows.filter(r => !person || r.updated_by === person || r.saved_by === person || noteRows.some(n => n.work_id === r.id && n.written_by === person));
    for (const r of shown) {
      const b = make('button', { type: 'button', className: 't-pick', onclick: () => select(r.id, true) }, make('li', {}, box));
      if (selected === r.id) b.setAttribute('aria-current', 'true');
      make('b', { textContent: r.name }, b);
      make('small', { textContent: r.ok ? (r.ok.covered ? `${C.cap(E.GOALS[r.ok.goal.kind].mean)} ${C.percent(r.ok.result.mean, r.ok.goal)}, ${r.ok.goal.from} to ${r.ok.goal.to} nm` : C.line(r.ok)) : r.design ? 'Cannot be read' : 'Encrypted' }, b);
      const notes = noteRows.filter(n => n.work_id === r.id).length;
      make('small', { className: isNew(r) ? 't-new' : '', textContent: `${name(r.updated_by)}, ${when(r.updated_at)}` + (notes ? ` · ${count(notes, 'note', 'notes')}` : '') }, b);
      spark(b, r.ok);
    }
    $('no-items').hidden = shown.length > 0;
    $('no-items').textContent = rows.length ? 'Nothing from this colleague yet.' : '';
  }
  function drawPeople() {
    const box = $('people'); box.replaceChildren();
    const ids = Object.keys(members); box.hidden = ids.length < 2;
    for (const id of ids) {
      const b = make('button', { type: 'button', title: email(id), onclick: () => { person = person === id ? '' : id; drawPeople(); drawList(); } }, box);
      b.setAttribute('aria-pressed', String(person === id));
      badge(id, b); b.append(name(id));
    }
  }

  // ---------- one coating ----------
  const drafts = new Map();   // a note being written stays with its coating
  const current = () => rows.find(r => r.id === selected);
  function select(id, byHand) {
    selected = id; against = null; history = [];
    const r = current();
    try { window.history.replaceState(null, '', '#item=' + id); } catch (_) {}
    if (byHand) { status(''); markSeen(r); if (matchMedia('(max-width: 900px)').matches) $('item').focus(); }
    drawList(); drawItem(); $('notes').replaceChildren(); $('versions').replaceChildren(); $('note').value = drafts.get(id) || '';
    loadTalk();
  }
  function drawItem() {
    const r = current(), d = r.ok;
    $('item-title').textContent = r.name;
    $('item-line').textContent = d ? `${C.line(d)}. ` : '';
    $('item-line').append(`Last saved by ${name(r.updated_by) === 'You' ? 'you' : name(r.updated_by)}, ${when(r.updated_at)}` + (r.saved_by !== r.updated_by ? `; started by ${name(r.saved_by) === 'You' ? 'you' : name(r.saved_by)}` : ''));
    $('open').href = 'coating.html?account-open=' + encodeURIComponent(r.id);
    $('report').hidden = $('table').hidden = !d; $('item-view').hidden = !d;
    const problem = d ? d.problem : r.error || 'This browser cannot open this design. It was saved with an earlier passphrase; open it in Coatings and save it again.';
    $('item-problem').hidden = !problem; $('item-problem').textContent = problem;
    if (!d) return;
    $('report').href = 'coating-report.html#d=' + encodeURIComponent(JSON.stringify(r.design));
    figures(d); chart(); stack(d);
  }
  function figures(d) {
    const box = $('figures'), g = E.GOALS[d.goal.kind]; box.replaceChildren();
    const put = (k, v, sub) => { const x = make('div', {}, box); make('dt', { textContent: k }, x); make('dd', { textContent: v }, x); if (sub) make('dd', { className: 'fig-sub', textContent: sub }, x); };
    if (d.result) { put(g.mean, C.percent(d.result.mean, d.goal), `${d.goal.from} to ${d.goal.to} nm`); put(g.worst, C.percent(d.result.worst, d.goal)); }
    put('Total thickness', d.total.toFixed(1) + ' nm', count(d.stack.layers.length, 'layer', 'layers'));
  }
  function stack(d) {
    const c = (d.goal.from + d.goal.to) / 2, n = m => m.nk(Math.min(m.range[1], Math.max(m.range[0], c))).n;
    const s = d.covered ? E.spectrum(d.stack, { from: d.goal.from, to: d.goal.to, step: 2, angle: d.goal.angle, pol: d.goal.pol }) : null;
    const mean = k => s ? s.reduce((a, p) => a + p[k], 0) / s.length : null;
    window.CoatingStack.render($('t-stack'), { layers: d.stack.layers.map(l => ({ label: l.material.label, thickness: l.thickness, n: n(l.material), metal: l.material.role === 'metal' })),
      substrate: { label: d.stack.substrate.label, n: n(d.stack.substrate) }, angle: d.goal.angle, R: mean('R'), T: mean('T') });
  }
  // The design of today and, dashed, the version it is compared with (or the bare substrate).
  function chart() {
    const r = current(), d = r && r.ok; if (!d || !d.covered || !$('t-chart').parentElement.clientWidth) { if ($('t-chart').parentElement) $('t-chart').parentElement.hidden = !!d && !d.covered; return; }
    $('t-chart').parentElement.hidden = false;
    const v = against != null && history.find(x => x.number === against), then = v && v.ok && v.ok.covered ? v.ok : null;
    const mats = [d, ...(then ? [then] : [])].flatMap(x => [x.stack.substrate, ...x.stack.layers.map(l => l.material)]);
    const pad = Math.max(20, (d.span.to - d.span.from) * 0.1);
    const view = { from: Math.max(d.span.from - pad, ...mats.map(m => m.range[0])), to: Math.min(d.span.to + pad, ...mats.map(m => m.range[1])) };
    const opt = { ...view, step: Math.max(0.25, (view.to - view.from) / 500), angle: d.goal.angle, pol: d.goal.pol }, key = E.GOALS[d.goal.kind].key;
    const o = { view, band: { from: d.goal.from, to: d.goal.to }, key, full: d.goal.kind !== 'ar', block: d.goal.block || null, target: d.goal.kind === 'split' ? d.goal.share : null, scale: 'band', fx: true, ratio: 0.44,
      design: E.spectrum(d.stack, opt), bare: E.spectrum(then ? then.stack : { layers: [], substrate: d.stack.substrate }, opt),
      colours: { ink: css('--text-2'), grid: css('--line'), beam: css('--beam'), ring: css('--surface'), bandFill: 'rgba(239, 182, 83, .09)', bandEdge: 'rgba(239, 182, 83, .4)', tolFill: 'rgba(163, 140, 217, .28)', limit: css('--danger'),
        blockFill: 'rgba(236, 231, 220, .035)', areaTop: 'rgba(239, 182, 83, .2)', glow: 'rgba(239, 182, 83, .6)', cursor: 'rgba(236, 231, 220, .3)' } };
    if (then) o.ymax = Math.max(window.CoatingChart.scale(o), window.CoatingChart.scale({ ...o, design: o.bare }));
    const plot = window.CoatingChart.draw($('t-chart'), o);
    const q = key === 'T' ? 'Transmittance' : 'Reflectance';
    $('lg-now').textContent = `${q}, latest version`; const bare = then ? 0 : E.meanR({ layers: [], substrate: d.stack.substrate }, d.goal, 2);
    $('lg-then').textContent = then ? `Version ${v.number}` : 'Bare substrate' + (d.goal.kind === 'ar' && bare > plot.ymax ? `, ${C.percent(bare, d.goal)}: above the chart` : '');
    $('t-chart').setAttribute('aria-label', `${q} against wavelength: the latest version and ${then ? 'version ' + v.number : 'the bare substrate'}`);
  }

  // ---------- notes and versions ----------
  async function loadTalk() {
    const r = current(), mine = ++turn;
    try {
      const [notes, versions] = await Promise.all([A.notes(r.id, company.id), A.versions(r.id, company.id)]);
      if (mine !== turn) return;
      history = versions.map(v => ({ ...v, ...(v.design ? read(v.design) : {}) }));
      drawNotes(notes); drawVersions(); chart();
    } catch (e) { if (mine === turn) fail(e); }
  }
  const by = (li, id, iso, extra) => { badge(id, li); const s = make('span', { className: 't-by' }, li); make('b', { textContent: name(id) }, s); s.append(`${extra || ''}, ${when(iso)}`); s.title = new Date(iso).toLocaleString('en-GB'); };
  function drawNotes(notes) {
    const box = $('notes'); box.replaceChildren();
    if (!notes.length) make('li', { className: 't-none', textContent: K.canWrite(company.role) ? 'No notes yet. Ask a question or say what to try next.' : 'No notes yet.' }, box);
    for (const n of notes) {
      const li = make('li', {}, box); by(li, n.written_by, n.created_at);
      make('p', { textContent: n.text == null ? 'This note cannot be opened with the current passphrase.' : n.text }, li);
      if (n.written_by === me.id && K.canWrite(company.role) || K.canManage(company.role)) {
        const p = make('p', { className: 't-do' }, li);
        make('button', { type: 'button', textContent: 'Delete', onclick: async () => {
          if (!confirm('Delete this note for everyone in the company?')) return;
          try { await A.removeNote(n.id); await refresh(true); } catch (e) { fail(e); }
        } }, p);
      }
    }
  }
  function drawVersions() {
    const box = $('versions'); box.replaceChildren();
    history.forEach((v, i) => {
      const li = make('li', {}, box), before = history[i + 1];
      by(li, v.saved_by, v.saved_at, i ? ` saved version ${v.number}` : ` saved version ${v.number}, the latest`);
      if (v.note) make('p', { textContent: v.note }, li);
      if (!v.ok) { make('p', { className: 't-diff', textContent: v.error || 'Saved with an earlier passphrase' }, li); return; }
      const diff = before && before.ok ? C.changes(before.ok, v.ok) : [];
      make('p', { className: 't-diff', textContent: before && before.ok ? diff.join('\n') || 'The design is the same' : v.number === 1 ? C.line(v.ok) : '' }, li);
      if (!i) return;
      const p = make('p', { className: 't-do' }, li), on = against === v.number;
      const cmp = make('button', { type: 'button', textContent: on ? 'Shown in the chart' : 'Compare', onclick: () => { against = on ? null : v.number; drawVersions(); chart(); } }, p);
      cmp.setAttribute('aria-pressed', String(on));
      make('a', { className: 'acct-link', textContent: 'Open', href: 'coating.html#d=' + encodeURIComponent(JSON.stringify(v.design)) }, p).setAttribute('aria-label', `Open version ${v.number} in Coatings`);
      if (K.canWrite(company.role) && canSave) make('button', { type: 'button', textContent: 'Bring back', onclick: () => bringBack(v) }, p).setAttribute('aria-label', `Make version ${v.number} the latest again`);
    });
  }
  async function bringBack(v) {
    const r = current();
    if (!confirm(`Make version ${v.number} the latest again? Nothing is lost: the versions after it stay in the list.`)) return;
    try {
      await A.save('coating', { id: r.id, revision: r.revision, name: r.name, data: v.design, formatVersion: r.format_version, orgId: company.id, note: `Back to version ${v.number}` });
      against = null; await refresh(true); status(`Version ${v.number} is the latest again.`, 'ok');
    } catch (e) {
      if (e && e.code === 'conflict') { await refresh(true); status('A colleague saved this coating meanwhile. The page now shows their version.', 'error'); } else fail(e);
    }
  }
  async function addNote(event) {
    event.preventDefault();
    const text = K.cleanNote($('note').value), r = current(), b = $('note-form').querySelector('button');
    if (!text) { $('note').focus(); return; }
    b.disabled = true;
    try { await A.addNote(r.id, company.id, text); drafts.delete(r.id); if (selected === r.id) $('note').value = ''; await refresh(true); } catch (e) { fail(e); }
    finally { b.disabled = false; }
  }

  // ---------- loading ----------
  const stamp = (list, notes) => JSON.stringify([list.map(r => [r.id, r.revision, r.name]), notes.map(n => n.id)]);
  async function load() {
    const org = company.id;
    const [list, notes, people] = await Promise.all([A.teamWork(org), A.noteIndex(org), A.members(org)]);
    if (company.id !== org) return false;
    noteRows = notes; members = Object.fromEntries(people.map(m => [m.user_id, m.email]));
    rows = list.map(r => ({ ...r, ...(r.design ? read(r.design) : {}) }));
    return true;
  }
  // Colleagues' changes appear by themselves: once a minute while the page is in view, and on coming back to it.
  let busy = false;
  async function refresh(force) {
    if (busy && !force || !company || locked || $('room').hidden && !force) return;
    busy = true;
    try {
      if ((await A.session())?.user.id !== me.id) { location.reload(); return; }   // signed out in another tab
      if (!force) { const [list, notes] = await Promise.all([A.teamList(company.id), A.noteIndex(company.id)]); if (stamp(list, notes) === stamp(rows, noteRows)) return; }
      const before = current();
      if (!await load()) return;
      if (!rows.length) { room(); return; }
      if (!current()) { select(rows[0].id); if (before) status(`“${before.name}” was deleted.`); }
      else { if (document.visibilityState === 'visible' && document.hasFocus()) markSeen(current()); drawPeople(); drawList(); drawItem(); await loadTalk(); }
    } catch (e) { if (force) fail(e); } finally { busy = false; }
  }
  function room() {
    if (!rows.length) {
      const write = K.canWrite(company.role);
      gate(`Nothing shared in ${company.name} yet`, write ? `Design a coating, press “Save to account” and choose ${company.name}. It then appears here for your colleagues.` : 'When a colleague saves a coating to the company, it appears here.', ...(write ? [['Design a coating', 'coating.html']] : []));
      return;
    }
    $('gate').hidden = true; $('room').hidden = false;
    drawPeople();
    const m = location.hash.match(/^#item=([0-9a-f-]{36})$/), wanted = m && rows.find(r => r.id === m[1]);
    if (m && !wanted) status('The coating of this link is not in this company, or was deleted.', 'error');
    select((wanted || rows[0]).id);
    if (wanted) markSeen(wanted);
  }
  async function enter() {
    locked = true; person = ''; selected = null;
    $('people').hidden = true; $('key-row').hidden = true; $('manage').hidden = !K.canManage(company.role);
    loadSeen();
    if (!seen || typeof seen.since !== 'number' || !seen.items) { seen = { since: Date.now(), items: {} }; saveSeen(); }
    const row = await A.keyRow(company.id), manage = K.canManage(company.role);
    if (!row) {
      if (manage) gate('Choose the company passphrase', `It encrypts what ${company.name} shares, before it leaves the browser. You choose it once and give it to your colleagues; each of them types it once.`, ['Choose the passphrase', unlock]);
      else gate('Almost ready', `An owner or admin of ${company.name} still has to choose the company passphrase on this page.`);
      return;
    }
    $('key-row').hidden = !manage;
    if (!await A.companyKey(company.id, null, true)) {
      gate(`Open the work of ${company.name}`, 'Type the company passphrase once. This browser then remembers it until you sign out. If you do not have it, ask a colleague.', ['Type the passphrase', unlock]);
      return;
    }
    locked = false;
    if (await load()) room();
  }
  async function unlock() {
    try { await A.companyKey(company.id); status(''); await enter(); } catch (e) { fail(e); }
  }
  async function newKey() {
    try { await A.changeCompanyKey(company.id); await enter(); status('The new company passphrase is set. Give it to your colleagues; each types it once.', 'ok'); } catch (e) { fail(e); }
  }

  async function start() {
    if (!A || !A.enabled) { gate('Accounts are not available here', 'The Team page needs an Elyvris account.'); return; }
    if (!A.storedUser()) { gate('Follow the coatings of your company together', 'Shared designs, who changed what, every earlier version, and notes beside each one. Sign in with your own account.', ['Sign in', K.signInHref('team.html', location.hash)]); return; }
    try {
      const s = await A.session();
      if (!s) { gate('Sign in again', 'Your sign-in has ended.', ['Sign in', K.signInHref('team.html', location.hash)]); return; }
      me = s.user;
      const lvl = await A.level();
      if (lvl.nextLevel === 'aal2' && lvl.currentLevel !== 'aal2') { gate('Finish signing in', 'Your account uses two-factor sign-in.', ['Enter the code', 'account.html']); return; }
      const [set, list, materials] = await Promise.all([A.settings(), A.orgs(), fetch('coating-materials.json?v=4').then(r => r.json())]);
      core = E.library(materials); companies = list; canSave = !!(set && set.save_to_account);
      if (!companies.length) { gate('Start with your company', 'Create a company and invite your colleagues, or open the invitation link a colleague sent you.', ['Create a company', 'account.html#companies']); return; }
      let last = null; try { last = localStorage.getItem('elyvris-team-company-' + me.id); } catch (_) {}
      const sel = $('company'); for (const c of companies) sel.add(new Option(c.name, c.id));
      company = companies.find(c => c.id === last) || companies[0]; sel.value = company.id;
      sel.hidden = companies.length < 2; if (companies.length === 1) $('team-title').textContent = company.name;
      sel.addEventListener('change', async () => {
        company = companies.find(c => c.id === sel.value); try { localStorage.setItem('elyvris-team-company-' + me.id, company.id); } catch (_) {}
        try { window.history.replaceState(null, '', location.pathname); } catch (_) {}
        status(''); talkOff(); try { await enter(); } catch (e) { fail(e); }
      });
      talkOff();
      $('note-form').addEventListener('submit', addNote);
      $('note').addEventListener('input', () => drafts.set(selected, $('note').value));
      $('new-key').addEventListener('click', newKey);
      $('link').addEventListener('click', async () => {
        const url = `${location.origin}${location.pathname}#item=${selected}`;
        try { await navigator.clipboard.writeText(url); status('Link copied. It opens only for members of the company.', 'ok'); } catch (_) { status(url); }
      });
      $('table').addEventListener('click', () => {
        const r = current(), a = make('a', { href: URL.createObjectURL(new Blob(['\ufeff' + C.table(r.ok)], { type: 'text/csv' })), download: 'elyvris-layer-table.csv' }, document.body);
        a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      });
      new ResizeObserver(() => { if (!$('room').hidden) chart(); }).observe($('t-chart').parentElement);
      addEventListener('hashchange', () => { const m = location.hash.match(/^#item=([0-9a-f-]{36})$/), r = m && rows.find(x => x.id === m[1]); if (r && r.id !== selected) select(r.id, true); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
      setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL);
      await enter();
    } catch (e) { gate('The page could not load', K.explain(e), ['Try again', () => location.reload()]); }
  }
  // Notes follow the same rules as saving: a role that may write, and saving turned on.
  function talkOff() {
    const write = K.canWrite(company.role);
    $('note-form').hidden = !write || !canSave; $('note-off').hidden = write && canSave; $('note-off').replaceChildren();
    if (!write) $('note-off').textContent = 'You can follow this company. Writing needs the role Member.';
    else if (!canSave) $('note-off').append(make('a', { href: 'account.html#saving', textContent: 'Turn on saving to your account' }), ' to write notes.');
  }
  // A page brought back by the Back button must not show work after someone signed out.
  addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  start();
})();
