/* Sends every old Elyvris address to the same page on the new site.
 * Work saved only in this browser cannot move by itself, so it is offered as a file first. */
(async () => {
  'use strict';
  const NEW_SITE = 'https://elyvris.com';
  const path = location.pathname.replace(/^\/elyvris(?=\/|$)/, '') || '/';
  const target = NEW_SITE + path + location.search + location.hash;
  const link = document.getElementById('go');
  if (link) link.href = target;

  // The old Studio kept an offline copy of itself. Remove it.
  try {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const name of await caches.keys()) if (name.startsWith('elyvris-')) await caches.delete(name);
  } catch (_) { /* nothing was kept */ }

  // The Studio saves its opening example by itself; that is not the visitor's work.
  const EXAMPLE = '[{"type":"box","material":"sio2","x":0,"y":0,"z":-300,"sx":2199,"sy":2199,"sz":600,"tint":"#f6f2ea"},{"type":"box","material":"tio2","x":-733,"y":-733,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":-733,"y":0,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":-733,"y":733,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":0,"y":-733,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":0,"y":0,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":0,"y":733,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":733,"y":-733,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":733,"y":0,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"},{"type":"box","material":"tio2","x":733,"y":733,"z":50,"sx":190,"sy":160,"sz":100,"tint":"#ffc72e"}]';
  let project = null, notes = [];
  try { project = localStorage.getItem('elyvris-studio-project-v1'); } catch (_) {}
  try { notes = await readNotes(); } catch (_) {}
  try {
    const p = JSON.parse(project);
    if (p && !p.code && !p.keptCode && JSON.stringify(p.shapes) === EXAMPLE) project = null;
  } catch (_) { /* keep it: better one question too many than lost work */ }
  // Only the pages where that work belongs stop to ask; every other link goes straight on.
  if (!/\/(studio|notes)\.html$/.test(path)) { project = null; notes = []; }
  if (!project && !notes.length) { location.replace(target); return; }

  document.getElementById('drafts').hidden = false;
  const button = (id, show, action) => { const b = document.getElementById(id); b.hidden = !show; b.addEventListener('click', action); };
  button('save-project', !!project, () => download('elyvris-studio-project.json', project));
  button('save-notes', notes.length > 0, async () => download('elyvris-notes.json', JSON.stringify(
    { format: 'elyvris-notes', version: 1, saved: new Date().toISOString(), notes: await Promise.all(notes.map(plain)) })));

  async function readNotes() {
    if (!(await indexedDB.databases()).some(d => d.name === 'elyvris-notes')) return [];
    const db = await new Promise((ok, no) => { const r = indexedDB.open('elyvris-notes'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    return new Promise((ok, no) => { const r = db.transaction('notes').objectStore('notes').getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  }
  const dataURL = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  async function plain(note) {
    return { ...note, blocks: await Promise.all(note.blocks.map(async b => b.type === 'image' ? { ...b, blob: undefined, data: await dataURL(b.blob) } : b)) };
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
    document.body.append(a); a.click(); a.remove();
  }
})();
