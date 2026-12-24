/*
 * What Nu knows about Diogo's four articles and two theses.
 *
 *   await NuPapers.answer(tidy, { last, onResearch, raw })   an answer with its sources, or null
 *   NuPapers.notes(text)     the notes that fit, for the small AI
 *   NuPapers.offer(text)     a question about the same subject, for a button under a general answer
 *
 * The texts are in nu-papers.json. Each one names the pages it comes from, and
 * scripts/check-nu-papers.py looks for every number on those pages. Nu does not write
 * anything new here: it chooses a text. If there is none, it searches the word in
 * nu-papers-index.json and gives the pages, or it says nothing.
 *
 * "last" is what the previous answer was about, so "simpler", "how was it made?" and
 * "tell me more" work: { work, note, given } with the parts that were already told.
 */
(() => {
  'use strict';
  const FILES = { data: 'nu-papers.json?v=2', index: 'nu-papers-index.json?v=1' };
  const loaded = {}, ready = {};
  function load(name) {
    loaded[name] ||= fetch(FILES[name]).then((r) => { if (!r.ok) throw new Error(`${FILES[name]}: ${r.status}`); return r.json(); }).then((x) => (ready[name] = x)).catch((problem) => { delete loaded[name]; throw problem; });
    return loaded[name];
  }
  const plain = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[‘’`´']/g, '').replace(/[?!.,;:\s]+$/, '').trim();
  const word = (pattern) => new RegExp(`(?:^|[^a-z0-9])(?:${pattern})(?![a-z0-9])`);
  const all = (pattern, text) => new Set([...text.matchAll(new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, 'g'))].map((m) => m[0]));

  // ---- What is being asked about a work
  const PARTS = [
    ['cite', word('cite|citation|bibtex|doi|how (?:do|can|should) i (?:cite|quote|reference)')],
    ['why', word('why (?:does|do|is|are|should|would)(?: \\w+){0,5} (?:matters?|important|useful|care|good|interesting|relevant)|why bother|matters?|so what|used for|good for|useful|applications?|purpose|motivation|the point')],
    ['who', word('who (?:wrote|made|did|are|is|supervised|else)|authors?|co-?authors?|supervisors?|supervised|written by|when (?:was|did)|which (?:year|university)|what year|where was (?:it|the \\w+) (?:done|written|published)')],
    ['limits', word('limits?|limitations?|weak(?:ness(?:es)?| points?| spots?)|problems?|downsides?|drawbacks?|shortcomings?|the catch|whats wrong|what is wrong|critici\\w+|caveats?|not (?:shown|proven|proved)|missing')],
    ['next', word('next steps?|what(?: is| comes)? next|future|outlook|left to do|still to do|to be done|plans?|continue the work')],
    ['how', word('how (?:was|were|did|do|does|is|has|have)|methods?|methodology|set-?up|techniques?|measured|made with|which (?:software|tools?)')],
    ['result', word('find|finds|found|findings?|results?|conclusions?|conclude[sd]?|discover\\w*|outcomes?|achieve\\w*|main point|take-?away|prove[sd]?|shows?|numbers')],
    ['simple', word('simple|simpler|simply|easy|easier|eli5|like i am \\w+|for (?:a |my )?(?:kids?|child(?:ren)?|dumm(?:y|ies)|beginners?|grandma|mom|mum)|in short|short version|tl;?dr|summar\\w+|sum up|in one sentence|dont (?:get|understand)|do not (?:get|understand)|plain english|too (?:hard|complicated)|layman\\w*')],
    ['what', word('about|what is|what are|explain|describe|topic|subject|tell me|idea|goal|aim|why')],
  ];
  const ORDER = ['simple', 'what', 'why', 'how', 'result', 'limits', 'next', 'who'];
  const partOf = (t) => PARTS.find(([, words]) => words.test(t))?.[0];
  const LABEL = { why: 'Why does it matter?', simple: 'Simpler', what: 'What is it about?', how: 'How was it done?', result: 'What did it find?', limits: 'What are the limits?', next: 'What comes next?', who: 'Who wrote it?' };

  const SUBJECT = [['ol-2024', 'anapoles?'], ['msc-2021', 'metals?|metallic|transparen\\w*|silver|gold|mos2|tmdcs?'], ['eti-2026', 'btex|sips|gas(?:es)?|benzene|sensors?'], ['oe-2025', 'vuv|vacuum[- ](?:uv|ultraviolet)|(?:nano)?membranes?|light source|photoioni[sz]ation'], ['ome-2026', 'energy velocity|slow[- ]light|films?|tio2|\\bald\\b']];
  const NOUN = word('papers?|articles?|thes[ie]s|dissertations?|publications?|(?:the|his|this|that) (?:study|work)|works|research');
  const NAMES = `(?:(?:${SUBJECT.map(([, words]) => words).join('|')}) )?(?:papers?|articles?|thes[ie]s|dissertations?)`;
  const HIS = word('diogos?|poeta|he|his|him|himself|they|them|their|papers?|articles?|thes[ie]s|dissertations?|publications?|research');
  const COMMAND = /^(?:open|go|take me|bring|visit|download|read)\b|^(?:show|see|find|give)(?: me)?(?: (?:the|his|diogos?|your|a|an))?(?: [a-z0-9-]+){0,3} (?:papers?|articles?|thes[ie]s|pdf|page)$/;
  const LIST = /\b(?:list|all|how many|which|what)\b.*\b(?:papers|articles|publications|theses|(?:has|did|does) (?:diogo|he|you) (?:written?|publish(?:ed)?))\b|^(?:his |diogos? )?(?:papers|articles|publications|theses|research)$|\bwhat does diogo (?:do|research|study|work on)\b|\bwhat is (?:his|diogos) research(?: about)?\b/;

  // "the anapole paper", "the thesis", "this one"
  function workIn(t, last) {
    const named = Object.entries(ready.data.works).find(([, w]) => word(w.words).test(t))?.[0];
    if (named) return named;
    if (NOUN.test(t)) {
      if (word('(?:this|that|it|same|the) (?:one|paper|article|thesis|work|study)').test(t) && last && (!/thesis/.test(t) || /phd|msc/.test(last.work))) return last.work;
      const about = !/thes[ie]s/.test(t) && SUBJECT.find(([, words]) => word(words).test(t))?.[0];
      if (about) return about;
      if (word('(?:the|his|diogos?|your|that|this) (?:thesis|dissertation)|^thesis').test(t)) return 'phd-2026';
    }
    return null;
  }

  function sourcesOf(list, own) {
    return list.map((s) => (s.length === 2 ? s : [own, s[0]])).map(([id, page]) => {
      const w = ready.data.works[id], printed = page + w.first - 1;
      return { work: w.name, page: printed > 0 ? `p. ${printed}` : `PDF p. ${page}`, file: `${w.file}#page=${page}` };
    });
  }
  const chip = (id) => ready.data.notes.find((n) => n.id === id)?.q;
  const noteById = (id) => ready.data.notes.find((n) => n.id === id);

  function tellNote(note, last) {
    const given = [...(last?.given || []), note.id];
    const next = (note.next || []).filter((id) => !given.includes(id)).map(chip);
    return { say: note.say, plain: note.plain, sources: sourcesOf(note.from), chips: [...(note.more ? ['Tell me more'] : []), ...next].slice(0, 3), about: { work: note.from[0][0], note: note.id, given } };
  }
  function tellMore(note, last) {
    return { say: note.more, sources: sourcesOf(note.moreFrom || note.from), chips: (note.next || []).filter((id) => !last.given.includes(id)).map(chip).slice(0, 3), about: { ...last, given: [...last.given, note.id + '+'] } };
  }
  function tellPart(work, part, last) {
    const w = ready.data.works[work], given = [...(last?.work === work ? last.given : []), part];
    if (part === 'cite') return { say: `${w.cite}\nhttps://doi.org/${w.doi}`, plain: true, chips: [], about: { work, given } };
    const left = ['result', 'why', 'how', 'limits', 'simple', 'next', 'what'].filter((p) => !given.includes(p));
    return { say: w[part].say, plain: w[part].plain, sources: sourcesOf(w[part].from, work), chips: left.slice(0, 3).map((p) => LABEL[p]), about: { work, given } };
  }
  function tellList() {
    return { say: 'four articles n two theses. tiny bricks that trap uv light, a laser that smells molecules, slow light in tio₂, n metal u can see through. pick one, i did the readin’.',
      chips: ['The anapole paper, simply', 'The BTEX paper, simply', 'The VUV source paper, simply', 'The energy velocity paper, simply', 'The PhD thesis, simply', 'The MSc thesis, simply'], about: null };
  }

  // The best note for a question. "free" notes have words that nobody uses by accident;
  // the others need a sign that the question is about Diogo's work.
  const SPECIAL = /^(?:sips|btex|ethanolamine|eucalyptol|mos2|mose2|vuv)$/;
  function bestNote(t, { last, onResearch, work }) {
    const same = plain(t), exact = ready.data.notes.find((n) => plain(n.q) === same);
    if (exact) return exact;
    const his = HIS.test(t), near = last && [...(noteById(last.note)?.next || []), last.note];
    // "What is slow light?" asks for the general meaning: nu-knowledge.js has that.
    const meaning = !his && !work && !last && /^(?:what (?:is|are)|define|explain|whats) (?:an? |the )?[a-z0-9-]+(?: [a-z0-9-]+)?(?: \||$)/.test(t);
    let best = null, high = 0;
    for (const n of ready.data.notes) {
      const hits = all(n.must, t);
      if (!hits.size) continue;
      const hints = [...all(n.hint, t)].filter((h) => ![...hits].some((m) => m === h)).length, here = near?.includes(n.id) || (last && n.from.some(([w]) => w === last.work));
      const special = [...all(n.hint, t)].filter((h) => SPECIAL.test(h)).length;      // "how low can the BTEX sensor go?"
      if (!n.free && !special && !((his || onResearch || work || here) && (hints || here || work || hits.size > 1))) continue;
      if (meaning && !n.free) continue;
      if (n.his && !his && !work && !here) continue;
      const score = Math.max(...[...hits].map((h) => h.length)) / 12 + hits.size * 0.5 + hints + (work && n.from.some(([w]) => w === work) ? 1.5 : 0) + (here ? 0.5 : 0);
      if (score > high) { high = score; best = n; }
    }
    return best;
  }

  // ---- "Where does he mention lithography?"
  const WHERE = /\b(?:where|which pages?|what pages?|on what page|does (?:he|diogo|the \w+)(?: \w+)?|do (?:they|the \w+)|did (?:he|diogo))\b.*\b(?:mentions?|talks?|writes?|says?|said|about|discuss(?:es)?|appears?|cites?|uses?|explains?|finds?|words?)\b|\b(?:search|look up|look for|find)\b.*\b(?:in|inside)\b.*\b(?:papers?|articles?|thes[ie]s)\b/;
  const FIRST = /\b(?:best|favou?rite|which|what|where)\b.*\b(?:papers?|articles?|read|start)\b.*\b(?:first|start|begin|read)\b|\b(?:best|favou?rite|easiest|shortest) (?:one|papers?|articles?)\b|\bwhere (?:do|should) i (?:start|begin)\b/;
  const OPINION = /\b(?:what do you think|do you like|did you like|your opinion|(?:is|are|was) (?:it|the \w+|his \w+)(?: \w+)? (?:any )?good)\b/;
  const EMPTY = new Set('where which what who how why when page pages does do did he his him diogo diogos they the a an is are was were in on of for to and or about with his from this that it mention mentions mentioned talk talks talking write writes wrote written say says said discuss discusses appear appears cite cites use uses used explain explains find finds found word words search look up phd msc thesis theses paper papers article articles work works research like quickly please good interesting anything something any there have has can you me i tell show please nu inside poeta dissertation publication publications between exactly ever actually really know think also some much many'.split(' '));
  async function search(t, work, asked) {
    const terms = [...new Set((t.match(/[a-z][a-z0-9]{2,}/g) || []).filter((w) => !EMPTY.has(w)))].slice(0, 4);
    if (!terms.length || (!asked && terms.some((w) => w.length < 5))) return null;
    const index = await load('index').catch(() => null);
    if (!index) return null;
    const pages = (term) => {      // "metasurfaces" also finds "metasurface"
      const stem = term.length > 5 ? term.replace(/(?:ies|es|s)$/, '') : term, found = {};
      for (const [w, where] of Object.entries(index.words)) if (w === term || (stem.length > 3 && w.startsWith(stem) && w.length - stem.length < 4))
        for (const part of where.split(';')) { const [k, list] = part.split(':'); (found[index.works[k]] ||= new Set()); list.split(',').forEach((p) => found[index.works[k]].add(Number(p))); }
      return found;
    };
    const each = terms.map(pages), every = {};
    for (const id of index.works) {
      const list = [...(each[0][id] || [])].filter((p) => each.every((f) => f[id]?.has(p))).sort((a, b) => a - b);
      if (list.length) every[id] = list;
    }
    // Not in the work that was named: then say so, and give the others.
    const other = asked && work && !every[work] && Object.keys(every).length, here = !work || other ? every : every[work] ? { [work]: every[work] } : {};
    const what = `“${terms.join(' ')}”`, entries = Object.entries(here).sort((a, b) => b[1].length - a[1].length);
    if (!entries.length) return asked ? { say: `${what}: not in his texts. i skip the reference lists. so either he didn’t write about it or he calls it smth else.`, chips: ['Which papers are there?'], about: null } : null;
    const count = entries.reduce((n, [, list]) => n + list.length, 0);
    if (!asked && count > 25) return null;      // a common word: the pages would not help
    return { say: `${other ? `not in ${ready.data.works[work].short}. but ` : asked ? '' : 'got no ready answer for that one, but i searched. '}${what} is on ${count === 1 ? 'one page' : `${count} pages`}. ${count === 1 ? 'here:' : 'start here:'}`,
      sources: entries.slice(0, 3).flatMap(([id, list]) => sourcesOf(list.slice(0, entries.length > 1 ? 2 : 4).map((p) => [id, p]))), chips: [], about: { work: entries[0][0], given: [] } };
  }

  const QUESTION = /^(?:what|whats|why|how|who|when|where|which|is|are|do|does|did|can|could|should|was|were|has|have|explain|describe|define|tell|teach|summar\w+|sum up|give me|show me|and|but|so|any|list|cite|search|look|find)\b/;
  async function answer(input, { last = null, onResearch = false, raw = '' } = {}) {
    try { await load('data'); } catch { return null; }
    // The corrected text and the original one: the spelling helper does not know "eucalyptol".
    const t = input, both = `${t} | ${plain(raw)}`, words = t.split(' ').length, asks = QUESTION.test(t) || /\?\s*$/.test(raw), part = partOf(t);
    const exact = ready.data.notes.find((n) => plain(n.q) === plain(raw));
    if (exact) return tellNote(exact, last);
    if (COMMAND.test(t)) return null;

    // Short follow-ups on the last answer
    if (last && words <= 9) {
      const note = noteById(last.note);
      if (/^(?:tell me |say |a bit |some |give me )?more(?: about (?:it|that|this))?$|^(?:go on|continue|keep going|and then|and|elaborate|what else|anything else)$/.test(t)) {
        if (note?.more && !last.given.includes(note.id + '+')) return tellMore(note, last);
        const other = note?.next?.find((id) => !last.given.includes(id));
        if (other) return tellNote(noteById(other), last);
        const left = ORDER.find((p) => !last.given.includes(p));
        return left ? tellPart(last.work, left, last) : { say: 'that’s all i got on this one. the pdf has the rest, n it’s got pictures.', sources: sourcesOf([[last.work, 1]]), chips: ['Which papers are there?'], about: last };
      }
      if (/\b(?:source|which page|what page|where (?:does it|do they|did u|did you)|prove it|are you sure|you sure|says who|really)\b/.test(t) && !WHERE.test(t)) return { say: 'don’t trust me. check:', sources: note ? sourcesOf(note.from) : sourcesOf(ready.data.works[last.work][last.given.findLast((g) => ORDER.includes(g)) || 'what'].from, last.work), chips: [], about: last };
      const about = !workIn(both, null) && !SUBJECT.some(([, names]) => word(names).test(t)) && part;      // a new subject is not a follow-up
      if (about && part !== 'what' && !(bestNote(both, { last, onResearch }) && !/^(?:how was it|how did|what are the limits|what did it|what comes|who wrote|simpler)/.test(t)) && (words <= 4 || word('it|this|that|they|he').test(t) || asks)) {
        if (part === 'simple' && last.given.includes('simple')) return { say: 'that was my simple one. ask me about one word in it n i’ll go from there.', chips: ready.data.notes.filter((n) => n.from[0][0] === last.work).slice(0, 3).map((n) => n.q), about: last };
        return tellPart(last.work, part, last);
      }
    }

    if (OPINION.test(t) && (workIn(both, last) || HIS.test(t))) { const id = workIn(both, last) || 'phd-2026'; return { say: 'honest? it’s about light doin’ weird stuff in tiny places. i’m literally light’s frequency. i’m biased.', chips: [`${{ 'phd-2026': 'The PhD thesis', 'msc-2021': 'The MSc thesis', 'ol-2024': 'The anapole paper', 'oe-2025': 'The VUV source paper', 'eti-2026': 'The BTEX paper', 'ome-2026': 'The energy velocity paper' }[id]}, simply`], about: { work: id, given: [] } }; }
    if (LIST.test(t) && !workIn(both, null) && !WHERE.test(t)) return tellList();
    if (FIRST.test(t) && !workIn(both, null)) return { say: 'start with optics letters. four pages, one idea, nice pictures. then the phd if u got a weekend.', sources: sourcesOf([['ol-2024', 1]]), chips: ['The anapole paper, simply', 'The PhD thesis, simply'], about: { work: 'ol-2024', given: [] } };
    // "btex limits", "anapole results"
    if (onResearch && (words <= 4 || /^(?:the )?limits? of\b/.test(t)) && part && !['what', 'simple'].includes(part) && !workIn(both, null) && !(part === 'why' && bestNote(both, { last, onResearch }))) { const id = SUBJECT.find(([, names]) => word(names).test(t))?.[0]; if (id) return tellPart(id, part, last); }
    // "What is the future of the sensor?" on the Research page: the subject says which work.
    const work = workIn(both, last) || ((onResearch || word('diogos?|he|his').test(t)) && asks && part && !['what', 'simple'].includes(part) && !bestNote(both, { last, onResearch }) && SUBJECT.find(([, words]) => word(words).test(t))?.[0]) || null;
    if (!asks && !work && !onResearch) return null;
    if (WHERE.test(t) && /\b(?:mention\w*|pages?|search|look|cites?|words?|appears?|discuss\w*|where)\b/.test(t)) { const found = await search(plain(raw) || t, workIn(both, null), true); if (found) return found; }
    // "What did the PhD find?" is about the whole work; "what did the PhD find about black TiO2?" is about
    // one thing. So the name of the work is taken out before looking for a note.
    let rest = both;
    if (work) for (const name of [ready.data.works[work].words, NAMES]) rest = rest.replace(new RegExp(`(?<![a-z0-9])(?:${name})(?![a-z0-9])`, 'g'), ' ');
    const note = bestNote(rest, { last, onResearch, work });
    const yesNo = /^(?:is|are|do|does|did|can|has|have|was|were|any)\b/.test(t);
    if (note && work && yesNo && !note.from.some(([w]) => w === work)) { const found = await search(rest.split('|').pop(), work, true); if (found) return found; }      // "does he talk about lasers in the MSc?"
    if (note && !(work && part === 'who' && note.id === 'coauthors')) return tellNote(note, last);
    if (work) {
      const w = ready.data.works[work], first = sourcesOf([[work, 1]]);
      if (/\bhow (?:long|many pages|big)\b|\bnumber of pages\b/.test(t)) return { say: `${w.pages} pages. ${w.pages > 50 ? 'i can do it in three sentences.' : 'one coffee.'}`, sources: first, chips: [LABEL.simple], about: { work, given: [] } };
      if (/\b(?:download|pdf|free|read it|where can i read)\b/.test(t)) return { say: 'it’s free. whole pdf, no login:', sources: first, chips: [LABEL.simple], about: { work, given: [] } };
      if (/\blanguage\b/.test(t)) return { say: 'english.', sources: first, chips: [LABEL.simple], about: { work, given: [] } };
      // Words that are left over are the real question: "did he use machine learning in the thesis?"
      const clear = part && part !== 'what';
      const found = !clear && await search(rest.split('|').pop(), work, yesNo);
      return found || tellPart(work, part || 'what', last);
    }
    if (asks && word('the (?:paper|article)|(?:papers|articles)').test(t)) return tellList();
    // About his work, but no note fits: the pages can still help.
    if (asks && word('diogos?|he|his|thes[ie]s|papers?|articles?').test(t) && word('thes[ie]s|papers?|articles?|research').test(t)) return search(plain(raw) || t, null, false);
    return null;
  }

  function matching(text) {
    if (!ready.data) return [];
    const t = plain(text);
    return ready.data.notes.map((n) => [n, all(n.must, t).size && (n.free ? 1 : 0) + all(n.must, t).size + all(n.hint, t).size]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  }
  const PLACES = (n) => n.from.map(([id, p]) => `${ready.data.works[id].name}, PDF page ${p}`).join('; ');
  const notes = (text) => matching(text).slice(0, 3).map((n) => `About Diogo's work: ${n.say} (${PLACES(n)})`);
  // Only for subjects that a general answer and his work share.
  const OFFERS = [['anapole', 'anapoles?'], ['slow-thg', 'third[- ]harmonic|\\bthg\\b'], ['how-slow', 'slow light'], ['menp', 'toroidal'], ['fano', 'fano'], ['metasurface', 'metasurfaces?'], ['sips', 'photoelectric|ioni[sz]\\w*'], ['plasmons', 'plasmons?'], ['ald', 'thin films?|atomic layer'], ['how-slow', 'group velocity|speed of light'], ['bandgap', 'band ?gaps?']];
  const offer = (text) => { const id = ready.data && OFFERS.find(([, words]) => word(words).test(plain(text)))?.[0]; return id ? chip(id) : null; };

  // One of the ready questions, for example from a button: these come before everything else.
  const mine = (text) => !!ready.data?.notes.some((n) => plain(n.q) === plain(text));

  window.NuPapers = { mine, load: () => load('data').catch(() => null), answer, notes, offer };
})();
