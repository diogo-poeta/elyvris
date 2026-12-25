/*
 * A short note about the last result, saved as a file by the visitor.
 *
 *   NuNote.read('save it as a jpg', { page })   -> { format: 'jpg' }; null: the sentence is not about a note
 *   NuNote.write(turns, { page, own })          -> { id, text, link, picture } or null: there is nothing to write about yet
 *   NuNote.file(note, 'png' | 'jpg' | 'txt')    -> a Blob
 *
 * The note repeats what Nu answered (the lines with a tick, equations, sources) and what the page shows; it adds no new
 * claim. The chart is a copy of the one on the page, with its legend below it. It is only used while the page still
 * shows what the answer was about: "state" is compared for that. If the page shows something else by now, the note is
 * about the page, with the figures printed there.
 *
 * Everything happens in this browser. The note is kept in this tab until it is closed or a new chat starts.
 * Tool pages ask for a free account before a file is saved, like every download there. Home and Research have no connection
 * to the accounts, and their notes are text only, so they save at once.
 * Pages: Atlas (spectrum) and Coatings (reflectance) have a chart. The Studio exports its own figures.
 */
(() => {
  'use strict';
  const PICTURE = 'elyvris-nu-note';      // the chart of the last note, in this tab
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------------ Reading the request
  const START = /^(?:(?:hey|yo|ok|okay|so|nu|please|pls|now)[ ,]+)*(?:(?:can|could|would|will) (?:you|u) (?:please |pls )?|i (?:want|need) (?:you|u) to |i(?:'d| would) like (?:you|u) to )?(?:please |pls )?/i;
  const FORMAT = { png: 'png', jpg: 'jpg', jpeg: 'jpg', image: 'png', picture: 'png', text: 'txt', txt: 'txt', pdf: 'pdf' };
  const AS = '(?:,? (?:and )?(?:save (?:it|this|that) )?(?:as|in|into|to) (?:an? |the )?(png|jpe?g|image|picture|text|txt|pdf)(?: file| format)?)?';
  const ASK = new RegExp(`^(?:(?:(?:make|write|prepare|create|do|give|take|draft|get|save|keep|add)(?: up)?(?: me| us)?|i (?:want|need)) (?:an?|the|one|another|some)? ?|(?:an?|one|another) )(?:short |quick |small |little |brief |nice )*(?:notes?|summary|memo)(?: (?:of|about|on|from|for|with) (.+?))?${AS}(?: for me| please| pls)?$`, 'i');
  const THIS = '(?:this|it|that|(?:the|this|that|your|my) (?:last )?(?:note|answer|result|results|summary))';
  const SAVE = new RegExp(`^(?:save|export|download|turn|convert|make|give me) ${THIS}(?: down)?(?: as| into| to| in)? (?:an? )?(png|jpe?g|image|picture|text|txt|pdf|note)(?: file| format)?(?: for me| please| pls)?$`, 'i');
  const BARE = /^(?:notes?|note (?:this|that|it)(?: down)?|write (?:this|that|it) down|summari[sz]e (?:this|that|it))$/i;
  const OWN = /^(?:(?:(?:make|write|take|add) (?:me )?a )?note(?: to self)?|write down|note down)(?: ?[:,] ?| that )(\S.*)$/is;
  // "A note about this design" is about the last answer; "a note about anapoles" is a question first.
  const HERE = /^(?:all )?(?:this|that|it|these|those|(?:this|that|the|these|my|your|our) (?:last |whole )?(?:results?|answers?|design|coating|mirror|filter|splitter|spectrum|graph|chart|plot|curve|sphere|page|screen|peak|dip|layers?|one|test|calculation|chat))(?: here| now)?$|^what (?:you|u|i|we|is)\b/i;

  function single(text, { page, noted }) {
    const t = text.replace(START, '');
    const own = OWN.exec(t);
    if (own) return { own: own[1].trim() };
    if (BARE.test(t)) return {};
    let m = SAVE.exec(t);
    // In the Studio "save it as a png" means the drawing, which has its own button. After a note it means the note.
    if (m) return m[1].toLowerCase() === 'note' ? (noted ? { again: true } : {}) : page === 'studio' && !noted ? null : { format: FORMAT[m[1].toLowerCase()], again: true };
    m = ASK.exec(t);
    if (!m) return null;
    const about = m[1]?.trim(), format = m[2] && { format: FORMAT[m[2].toLowerCase()] };
    return { ...format, ...(about && !HERE.test(about) && { job: `tell me about ${about}` }) };
  }
  // noted: the last answer was a note.
  function read(raw, { page = '', noted = false } = {}) {
    const text = String(raw).trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
    const whole = single(text, { page, noted });
    if (whole) return whole;
    // "Design a mirror from 500 to 600 nm with 8 layers and write me a note": the job first, then the note.
    for (const cut of text.matchAll(/(?:[,;.] ?| )(?:and then|and|then) (?:also )?/gi)) {
      const tail = single(text.slice(cut.index + cut[0].length), { page, noted: true });
      if (tail && cut.index && !tail.own && !tail.job) return { job: text.slice(0, cut.index), ...(tail.format && { format: tail.format }) };
    }
    return null;
  }

  // ------------------------------------------------------------------ What the page shows
  const coating = () => { const now = window.ElyvrisCoating?.read(); return now?.ready ? now : null; };
  const sphere = () => window.NuTools?.context().sphere || null;
  // A short text that changes when the design or the sphere on the page changes.
  function state(page) {
    if (page === 'coating') { const now = coating(); return now && JSON.stringify([now.goal, now.on, now.layers.map((l) => [l.material, l.thickness])]); }
    if (page === 'atlas') { const now = window.NuTools.context(); return now.sphere ? JSON.stringify([now.sphere, now.second || null]) : null; }
    return null;
  }
  const GOAL = { hr: 'Mirror', ar: 'Anti-reflection coating', bs: 'Beam splitter', split: 'Beam splitter', filter: 'Edge filter' };
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const option = (id) => $(id)?.selectedOptions?.[0]?.textContent.trim();
  function shown(page) {
    if (page === 'coating') {
      const now = coating();
      if (!now) return null;
      const g = now.goal, name = GOAL[g.goal ?? g.kind ?? g.type] || 'Coating', stack = window.ElyvrisCoating.stack();
      return { title: `${name}, ${g.from} to ${g.to} nm, ${many(now.layers.length, 'layer')} on ${now.on}`,
        lines: [`Layers, from the air side: ${now.layers.map((l, i) => `${stack.layers[i].material.label || l.material} ${Number(l.thickness.toFixed(1))} nm`).join('; ')}.`, `Angle of incidence ${g.angle}°.`] };
    }
    if (page === 'atlas' && sphere()) {
      const now = sphere(), medium = option('medium'), second = window.NuTools.context().second;
      return { title: `Sphere of ${option('particle') || now.material} in ${medium || now.medium}, radius ${now.radius} nm`, lines: second ? [`Compared with ${option('particle-b')} in ${option('medium-b')}, same radius.`] : [] };
    }
    return null;
  }
  // The figures that the page prints under its chart, for a note without an answer of Nu.
  function figures(page) {
    const pairs = page === 'coating' ? [...document.querySelectorAll('#figures > div')].map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.firstChild?.textContent])
      : [['Strongest scattering at', $('st-peak')?.textContent], ['Q_sca there', $('st-q')?.textContent], ['Dominant mode', $('st-dom')?.textContent]];
    return pairs.filter(([name, value]) => name && value && value.trim() !== '–').map(([name, value]) => `${name.trim()}: ${value.trim()}.`);
  }

  // The chart with its legend below it, on one canvas.
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  function legend(page) {
    if (page === 'atlas') return [...document.querySelectorAll('#spec-readout > span')].map((item) => {
      const line = item.querySelector('.line-swatch');
      return { text: item.title, colour: line.style.borderColor, dash: { dashed: [6, 4], dotted: [2, 3], dashdot: [8, 3, 2, 3] }[line.className.split(' ')[1]] || [], b: /^B /.test(item.textContent) };
    }).map(({ b, ...item }) => ({ ...item, text: b ? `Sphere B: ${item.text}` : item.text }));
    return [...document.querySelectorAll('.legend .lg')].filter((item) => !item.hidden).map((item) => {
      const css = getComputedStyle(item, '::before'), area = css.borderTopStyle === 'none' || css.borderTopWidth === '0px';
      return { text: item.textContent, colour: area ? css.backgroundColor : css.borderTopColor, dash: css.borderTopStyle === 'dashed' ? [6, 4] : [], area };
    });
  }
  function chart(page) {
    const from = $({ atlas: 'spectrum', coating: 'chart' }[page]);
    if (!from?.width || !from.clientWidth) return null;
    if (page === 'coating') window.ElyvrisCoating.settle();      // never a curve in the middle of its movement
    const name = page === 'coating' ? `${$('t-result').textContent} against wavelength` : '', head = name ? 34 : 0;      // the axis of this chart has no name of its own
    const w = from.clientWidth, h = from.clientHeight + head, k = 2, out = document.createElement('canvas'), g = out.getContext('2d'), font = `13px ${SANS}`;
    g.font = font;
    const items = []; let x = 12, row = 0;
    for (const item of legend(page)) {
      const wide = 34 + g.measureText(item.text).width + 20;
      if (x + wide > w && x > 12) { x = 12; row++; }
      items.push({ ...item, x, row }); x += wide;
    }
    out.width = Math.round(w * k); out.height = Math.round((h + 14 + (row + 1) * 22) * k);
    g.scale(k, k); g.fillStyle = '#11161D'; g.fillRect(0, 0, out.width, out.height);
    g.drawImage(from, 0, head, w, h - head);
    g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#ECE7DC'; g.fillText(name, 12, 18); g.lineWidth = 2;
    for (const item of items) {
      const y = h + 16 + item.row * 22;
      g.strokeStyle = g.fillStyle = item.colour;
      if (item.area) g.fillRect(item.x, y - 5, 26, 10); else { g.setLineDash(item.dash); g.beginPath(); g.moveTo(item.x, y); g.lineTo(item.x + 26, y); g.stroke(); g.setLineDash([]); }
      g.fillStyle = '#ECE7DC'; g.fillText(item.text, item.x + 34, y);
    }
    return out.toDataURL('image/png');
  }

  // ------------------------------------------------------------------ Writing the note
  const solid = (turn) => turn.who === 'nu' && !turn.note && (turn.fact || turn.card || turn.sources?.length || turn.results?.some((r) => r.ok));
  const first = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  // Nu writes in small letters; a note may go to a colleague. "n" stays: it can be the refractive index.
  const tidy = (text) => text.replace(/\bu\b(?! *=)/g, 'you').replace(/\bur\b/g, 'your').replace(/(^|[.!?] )([a-zà-ÿ])/g, (all, before, letter) => before + letter.toUpperCase());
  function sources(list) {      // "Optics Letters, p. 7199, p. 7200; ..."
    const works = new Map();
    for (const s of list) works.set(s.work, [...(works.get(s.work) || []), s.page]);
    return [...works].map(([work, pages]) => `${work}, ${pages.join(', ')}`).join('; ');
  }
  function write(turns, { page, own = '' }) {
    // The page comes first: an answer about another design, or from another page, is not what the visitor sees now.
    const now = state(page), last = own ? -1 : turns.findLastIndex(solid), old = now && last >= 0 && (turns[last].seen ? turns[last].seen !== now : turns[last].page !== page);
    const at = old ? -1 : last, turn = turns[at], said = turn && turns.slice(0, at).findLast((t) => t.who === 'you')?.text, question = said && (read(said, { page })?.job || said);
    const same = turn ? Boolean(now && turn.seen === now) : Boolean(now);      // is the answer about what the page shows?
    const work = turn?.work, ball = sphere(), other = work?.kind === 'sphere' && ball && (work.block !== ball.material || work.medium !== ball.medium || work.radius !== ball.radius);
    const here = same && !other ? shown(page) : null;
    if (!turn && !own && !here) return null;
    const lines = [own ? 'My note' : here?.title || first((question || 'Note').replace(/^tell me about /i, '')), new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), ''];
    if (own) lines.push(first(own), '');
    if (own && here) lines.push(`On the page: ${here.title}.`);
    if (turn) {
      if (here && question) lines.push(`Asked: ${first(question)}`, '');
      const facts = (turn.results || []).filter((r) => r.ok).map((r) => r.text);
      if (facts.length) lines.push(...facts); else if (!turn.card) lines.push(tidy(turn.text));
      if (turn.card) {
        const c = turn.card;
        lines.push(...[c.name && first(c.name), c.method, ...(c.eq || []), ...(c.where && !c.method ? c.where.map(([s, what]) => `${s}: ${what}`) : []), ...(c.numbers || []).map(([s, what]) => `${s}: ${what}`),
          c.assume && `Assumed: ${c.assume.join(' ')}`, c.valid && `Valid: ${c.valid}`, c.fails && `Limits: ${c.fails}`, ...(c.list || [])].filter(Boolean));
      }
      if (turn.sources?.length) lines.push('', `Source: ${sources(turn.sources)}`);
    }
    if (here && !turn) lines.push(...figures(page), '');
    if (here?.lines.length) lines.push(...(turn ? [''] : []), ...here.lines);
    const id = `${Date.now()}`, picture = here && chart(page);
    let kept = false;
    try { sessionStorage.removeItem(PICTURE); if (picture) { sessionStorage.setItem(PICTURE, JSON.stringify({ id, picture })); kept = true; } } catch { /* storage full or blocked: a note without the chart */ }
    return { id, text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), link: here ? location.href : page === 'home' ? '' : location.href.replace(/#.*$/, ''), picture: kept };
  }

  const pictureOf = (note) => { try { const kept = JSON.parse(sessionStorage.getItem(PICTURE)); return note.picture && kept?.id === note.id ? kept.picture : null; } catch { return null; } };

  // ------------------------------------------------------------------ The file
  const CHECK = 'Written by Nu on Elyvris. Nu can make mistakes: check important results.';
  function wrap(g, text, wide) {      // lines that fit; a word that is too long is cut
    const out = [];
    for (const part of text.split('\n')) {
      let line = '';
      for (let word of part.split(' ')) {
        while (g.measureText(word).width > wide) { let n = word.length; while (n > 1 && g.measureText(word.slice(0, n)).width > wide) n--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
        const longer = line ? `${line} ${word}` : word;
        if (g.measureText(longer).width > wide) { out.push(line); line = word; } else line = longer;
      }
      out.push(line);
    }
    return out;
  }
  async function draw(note) {
    const W = 760, M = 36, wide = W - 2 * M, k = 2, data = pictureOf(note), out = document.createElement('canvas'), g = out.getContext('2d');
    const image = data && await new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = data; });
    const [title, ...rest] = note.text.trim().split('\n'), small = [CHECK, ...(note.link ? [note.link.replace(/#.*$/, '')] : [])].join('\n');
    const FONT = { title: '500 25px Georgia, "Times New Roman", serif', body: `16px ${SANS}`, small: `13px ${SANS}` };
    const parts = [];
    let y = M;
    const text = (font, words, step, colour) => { g.font = FONT[font]; for (const line of wrap(g, words, wide)) { parts.push({ font, line, y: y + step / 2, colour }); y += line ? step : step * 0.55; } };
    text('title', title, 33, '#F2EEE5'); y += 4;
    text('body', rest.join('\n'), 25, '#D9D6CF'); y += 18;
    const top = y, high = image ? wide * image.height / image.width : 0;
    if (image) y += high + 20;
    const rule = y; y += 12;
    text('small', small, 20, '#B4B8BF'); y += M - 14;
    out.width = W * k; out.height = Math.ceil(y * k);
    g.scale(k, k); g.fillStyle = '#131B23'; g.fillRect(0, 0, W, y);
    if (image) g.drawImage(image, M, top, wide, high);
    g.fillStyle = '#EFB653'; g.fillRect(M, rule, wide, 1);
    g.textBaseline = 'middle';
    for (const part of parts) { g.font = FONT[part.font]; g.fillStyle = part.colour; g.fillText(part.line, M, part.y); }
    return out;
  }
  async function file(note, format) {
    if (format === 'txt') return new Blob([[note.text.trim(), '', CHECK, note.link].join('\n').trim() + '\n'], { type: 'text/plain;charset=utf-8' });
    const canvas = await draw(note);
    return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('The browser could not make the picture.'))), format === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));
  }
  async function save(note, format) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(await file(note, format));
    a.download = `elyvris-note-${new Date().toLocaleDateString('sv')}.${format}`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const forget = () => { try { sessionStorage.removeItem(PICTURE); } catch { /* nothing was kept */ } };

  window.NuNote = { read, write, state, file, save, forget, pictureOf, CHECK };
})();
