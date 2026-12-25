/*
 * Nu shows its working, for spheres: the Mie formula, the numbers of this sphere and the assumptions behind each peak.
 *
 *   "how did you get that?"                -> the card of the answer Nu just gave
 *   "how is the scattering calculated?", "how did you find the peak?", "how do you know it is a plasmon?",
 *   "how did you get the width?", "which refractive index did you use?", "what did you assume?"
 *   "show me the maths of the peak at 577 nm"
 *
 *   NuSphere.read(sentence, help)            -> { part, wave } or null
 *   await NuSphere.show(part, record, wave)  -> { say, card, sources, chips } or { problem }
 *
 * record: which sphere and which peak an answer was about (made by nu-why.js, nu-goal.js and nu-tools.js):
 *   { kind: 'sphere', ask, block, medium, radius, wave, own, tag, ... }. Without a wavelength: the highest point, as on the Atlas page.
 *
 * Every number is calculated when the card is asked for, from the Atlas files. The Mie coefficients are calculated here a second
 * time, in another way than in atlas-mie.js (a power series for psi, a continued fraction for the inside), and the steps are shown
 * only if both give the same. Printed numbers get enough digits to give the printed result again by hand.
 *
 * Formulas: Cachorro & Salcedo, arXiv:physics/0103052, Eqs. 1 to 3, in the notation of Bohren & Huffman. The names of the peaks
 * follow the label rules 1.5 of the Elyvris Resonance Atlas (A1 to A3 for resonances, B1 for anapoles, B4 for Kerker points).
 * Convention: exp(-i w t), N = n + ik, as in atlas-mie.js. Lengths in nm, wavelengths in vacuum.
 */
(() => {
  'use strict';
  const G = window.NuGoal, Why = window.NuWhy, W = window.NuWorking;
  if (!G || !Why || !W) return;
  const { plus, less, times, over, size2, round } = W;
  const PARTS = { calc: 'How is the scattering calculated?', peak: 'How did you find the peak?', name: 'How do you know what it is?', width: 'How did you get the width?', move: 'How did you follow the peak?', search: 'How did you find the sphere?', index: 'Which refractive indices?', assume: 'What did you assume?' };
  const FIRST = { why: 'calc', dip: 'calc', atlas: 'calc', width: 'width', spectrum: 'peak', change: 'move', goal: 'search', rank: 'search' };      // the card for "how did you get that?"
  const DIP = 'How did you find the dip?';
  const FROM = {
    mie: { work: 'Cachorro & Salcedo, J. Electromagn. Waves Appl. 5, 913 (1991)', page: 'Eqs. 1–3 (other sign of i)', file: 'https://arxiv.org/abs/physics/0103052' },
    maier: [{ work: 'Maier, Plasmonics (2007)', page: 'ch. 5, Eq. 5.8, p. 68', file: 'https://doi.org/10.1007/0-387-37825-1' }],
    maierOrder: [{ work: 'Maier, Plasmonics (2007)', page: 'ch. 5, Eqs. 5.1–5.4, p. 67', file: 'https://doi.org/10.1007/0-387-37825-1' }, { work: 'Maier, Plasmonics (2007)', page: 'Eq. 5.28, p. 86', file: 'https://doi.org/10.1007/0-387-37825-1' }],
    kerker: { work: 'Kerker et al., J. Opt. Soc. Am. 73, 765 (1983)', page: 'first Kerker condition', file: 'https://doi.org/10.1364/JOSA.73.000765' },
    atlas: { work: 'Elyvris Atlas', page: 'Method & checks: 14 published spheres, recalculated', file: 'atlas.html' },
  };
  const DATA_FROM = {
    Si_Green2008: ['Green (2008)', '10.1016/j.solmat.2008.06.009'], TiO2_Jolivet2023: ['Jolivet et al. (2023)', '10.1016/j.apsusc.2022.155214'], Au_JohnsonChristy1972: ['Johnson & Christy (1972)', '10.1103/PhysRevB.6.4370'], Ag_JohnsonChristy1972: ['Johnson & Christy (1972)', '10.1103/PhysRevB.6.4370'],
    Au_McPeak2015: ['McPeak et al. (2015)', '10.1021/ph5004237'], Ag_McPeak2015: ['McPeak et al. (2015)', '10.1021/ph5004237'], Al_Rakic1995: ['Rakić (1995)', '10.1364/AO.34.004755'], Ge_AspnesStudna1983: ['Aspnes & Studna (1983)', '10.1103/PhysRevB.27.985'], GaP_AspnesStudna1983: ['Aspnes & Studna (1983)', '10.1103/PhysRevB.27.985'],
    water: ['Hale & Querry (1973)', '10.1364/AO.12.000555'], silica: ['Malitson (1965)', '10.1364/JOSA.55.001205'],
  };

  // ------------------------------------------------------------------ The reader
  const SYMBOL = { lambda: 'λ', psi: 'ψ', xi: 'ξ', epsilon: 'ε', 'q sca': 'Q_sca', qsca: 'Q_sca', a: 'a', b: 'b', a1: 'a', b1: 'b', an: 'a', bn: 'b', d1: 'D', dn: 'D' };
  // help.last: the record of the last sphere answer. help.fresh: it was Nu's last message. help.here: on the Atlas page.
  function read(input, { last, fresh, here } = {}) {
    if (!last && !here) return null;
    let t = W.clean(input), wave = null;
    if (t.split(' ').length > 16 || /\b(?:coatings?|mirrors?|layers?|films?|filters?|splitters?|reflect\w*|cylinders?|pillars?|studio|thesis|papers?|articles?|grid|metasurfaces?|rainbow|favou?rite|life|sky)\b/.test(t)) return null;
    if (/^(?:how|why) (?:do|can|could|should|would) (?:i|we|you|u)\b(?! (?:know|get (?:it|this|that)|calculate (?:it|this|that))\b)|\binstead\b|^how (?:many|much|big|large|small|long)\b/.test(t)) return null;
    t = t.replace(/ (?:at|near|around) (\d{3,4}(?:\.\d+)?) ?(?:nm)?\b/, (_, w) => { wave = Number(w); return ''; });
    if (/\d{3,}/.test(t)) return null;      // a new size or a second wavelength: another job
    const did = /\b(?:did|have) (?:you|u)\b|\b(?:you|u) (?:did|got|get|use|used|made|chose|picked|found|took|assum\w*|calculate\w*)\b|\byour\b/.test(t);
    const done = !/\b(?:an?|spheres|particles)\b/.test(t) && /\b(?:the|this|that|it|its|these)\b/.test(t) && /\b(?:calculated|computed|worked out|found|chosen|simulated|obtained|derived)\b/.test(t);
    const to = (part) => ({ part, ...(wave && { wave }) });
    if (/\b(?:refractive index|index|n|k) of (?!the (?:sphere|particle|material|medium)\b)/.test(t)) return null;

    if (fresh && !wave) {
      const about = t.match(/^what (?:is|are|does|do) (?:the )?(?:symbol |letter )?(lambda|psi|xi|epsilon|[λψξε]|q ?sca|an|bn|a1|b1|d1|dn|[abdmnrx])(?: (?:mean|stand for|here))?$/);
      if (about) return to(`symbol ${SYMBOL[about[1]] || (about[1] === 'd' ? 'D' : about[1])}`);
      if (/^(?:is|are|was|were) (?:it|this|that|these|those) .*\b(?:measured|measurements?|real|simulat\w*|calculated|experiment\w*)\b|^how (?:accurate|reliable|exact|sure|good) (?:is|are) (?:it|this|that|these|those|you|u)$|^can i (?:trust|believe) (?:it|this|that|these|those)$/.test(t)) return to('assume');
      if (/^(?:what|which theory|which method) did (?:you|u) use$|^(?:did (?:you|u) use|is (?:it|this|that)) (?:the )?mie(?: theory)?$/.test(t)) return to('calc');
      const number = t.match(/^(?:why|what does|what is|where does|how did (?:you|u) get)(?: (?:is it|is|only|just|the|that|it))* (\d+(?:\.\d+)?) ?(?:%|percent)(?: (?:mean|come from))?$/);
      if (number) return to(last?.ask === 'goal' && number[1] === '1' ? 'search' : 'calc');
      if (/^which (?:refractive )?(?:index|indices)\b/.test(t)) return to('index');
    }
    if ((fresh || here) && /^(?:what|which) (?:are|were) (?:the|your) assumptions$/.test(t) || (did && /\bassum\w*|\b(?:left out|leave out|ignored?|neglect\w*|not include\w*)\b/.test(t))) return to('assume');
    const KIND = '(?:plasmon|mie resonance|resonance|anapole|kerker point|(?:electric|magnetic) (?:di|quadru|octu)pole)';
    if ((fresh || (here && !wave && /\b(?:this|the) (?:peak|resonance|dip)\b/.test(t))) && new RegExp(`^(?:how (?:do|did) (?:you|u) (?:know|tell)|why (?:do (?:you|u) (?:call|say)|is)|what makes|is|are you sure) (?:that )?(?:it|this|that|the peak|this peak|the resonance)(?: (?:is|was|called|really))*(?: an?| the)? ${KIND}$|^how (?:do|did) (?:you|u) know (?:what (?:it|this|that|the peak|this peak) is|which (?:multipole|mode|resonance) (?:it|this) is)$`).test(t)) return to('name');

    if ((did || done) && /\b(?:how|where|why|which|what|show|explain|walk|tell)\b/.test(t)) {
      if (/\b(?:refractive|index|indices|material data|n and k|optical constants)\b/.test(t)) return to('index');
      if (/\b(?:width|linewidth|fwhm|q factor|quality factor|narrow|broad)\b/.test(t)) return to('width');
      if (/\b(?:follow\w*|moves?|moved|shift\w*)\b/.test(t)) return to('move');
      if (last?.goal && /\b(?:find|found|choose|chose|chosen|pick|picked|search\w*) (?:it|this|that|the (?:sphere|particle|radius|size|material))\b|\b(?:sphere|radius|size|material) (?:was |is )?(?:found|chosen)\b/.test(t)) return to('search');
      if (/\b(?:peaks?|resonances?|dips?|maximum|minimum|position)\b/.test(t)) return to(wave ? 'calc' : 'peak');
      if (/\b(?:scatter\w*|spectrum|curves?|percent\w*|shares?|mie|coefficients?|multipoles?|dipoles?|quadrupoles?|q|q ?sca|efficiency|theory)\b/.test(t)) return to('calc');
    }
    // "show me the maths of the peak at 577 nm"
    if ((fresh || here) && /^(?:show|give|explain|tell)(?: me)? (?:the |your )?(?:work|workings?|maths?|calculation|numbers|formula) (?:for|of|behind) (?:the|this|that) (?:peaks?|resonance|dip|spectrum)$/.test(t)) return to('calc');
    if (!fresh) return null;
    return W.plainly(t) ? to(wave ? 'calc' : last?.part || FIRST[last?.ask] || 'calc') : null;
  }

  // ------------------------------------------------------------------ Numbers
  const SUB = (n) => [...String(n)].map((c) => '₀₁₂₃₄₅₆₇₈₉'[c]).join('');
  const say = (x) => String(x).replace('-', '−'), fix = (v, k = 3) => { const s = v.toFixed(k); return say(s.includes('.') ? s.replace(/\.?0+$/, '') : s).replace(/^−0$/, '0'); };
  const cx = ([a, b], k) => (Number(b.toFixed(k)) === 0 ? fix(a, k) : `${fix(a, k)} ${b < 0 ? '−' : '+'} ${fix(Math.abs(b), k)}i`);
  const nm = (v, k = 1) => `${fix(v, k)} nm`, whole = (v) => String(Math.round(v)), percent = (v) => `${G.percent(v)} %`;
  const Qs = (v) => (v >= 0.0005 || v === 0 ? fix(v) : 'below 0.001');

  // psi_n(x) for real x, as a power series; every term from the one before.
  function psi(n, x) {
    let term = x; for (let k = 1; k <= n; k++) term *= x / (2 * k + 1);
    let sum = term; for (let k = 1; k < 200; k++) { term *= -x * x / (2 * k * (2 * n + 2 * k + 1)); sum += term; if (Math.abs(term) < 1e-18 * Math.abs(sum)) break; }
    return sum;
  }
  // psi'/psi inside the sphere, from the continued fraction of psi_(n-1)/psi_n.
  function inside(n, z) {
    let A = over([2 * (n + 90 + Math.ceil(Math.sqrt(size2(z)))) + 1, 0], z);
    for (let k = n + 89 + Math.ceil(Math.sqrt(size2(z))); k >= n; k--) A = less(over([2 * k + 1, 0], z), over([1, 0], A));
    return less(A, over([n, 0], z));
  }
  // One coefficient from its parts. What is printed goes through this too.
  function coefficient(kind, m, D, [p, dp], [xi, dxi]) {
    const [f, g] = kind === 'a' ? [D, m] : [times(m, D), [1, 0]];
    return over(less(times(f, [p, 0]), times(g, [dp, 0])), less(times(f, xi), times(g, dxi)));
  }
  // The whole sphere at one wavelength, with every step.
  function mie(d, wave, radius) {
    const { index, outside } = G.optics(d, wave), x = 2 * Math.PI * radius * outside / wave, m = [index[0] / outside, index[1] / outside], z = m.map((v) => v * x), N = Math.floor(x + 4 * Math.cbrt(x) + 2), orders = [];
    let below = -Math.sin(x), chi = Math.cos(x);
    for (let n = 1; n <= N; n++) {
      [below, chi] = [chi, (2 * n - 1) * chi / x - below];
      const p = psi(n, x), dp = psi(n - 1, x) - n * p / x, dchi = below - n * chi / x, D = inside(n, z), out = [[p, dp], [[p, -chi], [dp, -dchi]]];
      orders.push({ n, D, psi: out[0], xi: out[1], a: coefficient('a', m, D, ...out), b: coefficient('b', m, D, ...out) });
    }
    const sum = (f) => orders.reduce((s, o) => s + (2 * o.n + 1) * f(o), 0) * 2 / x ** 2;
    let back = [0, 0]; for (const o of orders) back = plus(back, less(o.a, o.b).map((v) => v * (2 * o.n + 1) * (o.n % 2 ? -1 : 1)));
    return { wave, radius, x, m, index, outside, N, orders, Q: sum((o) => size2(o.a) + size2(o.b)), ext: sum((o) => o.a[0] + o.b[0]), back: size2(back) / x ** 2 };
  }
  const orderOf = (tag) => G.channel(tag).j + 1, kindOf = (tag) => (tag[0] === 'E' ? 'a' : 'b');
  const share = (s, kind, n) => (2 / s.x ** 2) * (2 * n + 1) * size2(s.orders[n - 1][kind]);

  // The same sphere from atlas-mie.js. The steps may be shown only if both agree.
  function agree(d, s) {
    const q = G.at(d, s.wave, s.radius), same = (u, v) => Math.abs(u - v) <= 1e-8 * Math.max(Math.abs(v), 1e-6);
    return same(s.Q, q.Q_sca) && same(s.ext, q.Q_ext) && same(s.back, q.Q_back) && s.orders.every((o, j) => same(share(s, 'a', o.n), q.Q_sca_a[j]) && same(share(s, 'b', o.n), q.Q_sca_b[j]));
  }

  // ------------------------------------------------------------------ The sphere of the answer
  const symbolOf = (d) => Why.element(d), sphereText = (d, r) => `${symbolOf(d)} sphere, radius ${r} nm, in ${d.medium}`;
  const WORLD = 'One perfect, uniform sphere, alone in a uniform surrounding. No substrate, no neighbours, no oxide shell.';
  const LIGHT = 'The light is a plane wave. The surrounding does not absorb.';
  const DATA = 'The refractive index comes from published measurements on crystals or films. I assume it is the same in a small sphere.';
  const TINY = 'In very small metal spheres (radius below about 10 nm) the electrons also hit the surface, and real plasmons are broader. That is not included.';
  const SIM = 'All of this is simulation, not a measurement.';
  const metalLine = (d, r) => (Why.metallic(d) && r <= 15 ? [TINY] : []);

  const highest = (d, r) => { let best = { Q: -1 }; for (let i = 0; i < d.n.length; i++) { const wave = d.wavelength_nm.start + i * d.wavelength_nm.step, Q = G.at(d, wave, r).Q_sca; if (Q > best.Q) best = { wave, Q }; } return best.wave; };

  const EQ = { size: 'x = 2π·r·n_m/λ,  m = n/n_m', a: 'aₙ = (D·ψₙ − m·ψₙ′)/(D·ξₙ − m·ξₙ′)', b: 'bₙ = (m·D·ψₙ − ψₙ′)/(m·D·ξₙ − ξₙ′)', sca: 'Q_sca = (2/x²)·Σ(2n+1)·(|aₙ|\u2060²+|bₙ|\u2060²)', back: 'Q_back = (1/x²)·|Σ(2n+1)·(−1)ⁿ·(aₙ−bₙ)|\u2060²', ext: 'Q_ext = (2/x²)·Σ(2n+1)·Re(aₙ+bₙ)' };
  const WHERE = [
    ['λ', 'wavelength in vacuum (nm)'], ['r', 'radius of the sphere (nm)'], ['n, n_m', 'refractive index of the sphere (n + ik; k is absorption) and of the surrounding (no unit)'], ['x, m', 'size parameter, and index of the sphere compared with its surrounding (no unit)'],
    ['a, b', 'aₙ, bₙ: electric and magnetic multipole; order 1 is the dipole, 2 the quadrupole, 3 the octupole (no unit)'], ['ψ, ξ', 'waves at the surface, outside: ψₙ the incoming light, ξₙ the scattered light. ψ₁(x) = sin x/x − cos x. A prime is the slope'], ['D', 'ψₙ′/ψₙ inside the sphere, at m·x'],
    ['Q_sca', 'scattered light, compared with the light that falls on the disc π·r² (no unit)'],
  ];

  // The coefficient that matters, step by step.
  function steps(s, tag) {
    const n = orderOf(tag), kind = kindOf(tag), o = s.orders[n - 1], c = o[kind], q = share(s, kind, n), i = SUB(n), rows = [];
    let k = 3, r;
    for (; k < 13; k++) {
      const D = round(o.D, k), m = round(s.m, k), p = round(o.psi, k), xi = o.xi.map((v) => round(v, k)), again = coefficient(kind, m, D, p, xi), x = Number(s.x.toFixed(k)), sq = Number(size2(c).toFixed(k)), nMed = Number(s.outside.toFixed(6));
      r = { D, m, p, xi, c: round(c, k), x, sq };
      if (cx(again, 3) === cx(c, 3) && q < 0.0005 && k > 3) break;      // almost nothing left, as at an anapole: no digits that mean nothing
      if (cx(again, 3) === cx(c, 3) && fix(size2(again)) === fix(size2(c)) && fix(size2(r.c)) === fix(size2(c)) && Qs((2 / x ** 2) * (2 * n + 1) * sq) === Qs(q) && Math.abs(2 * Math.PI * s.radius * nMed / s.wave - x) < 0.51 * 10 ** -k + 1e-6) break;
    }
    rows.push(['x', `2π·${fix(s.radius, 2)}${s.outside === 1 ? '' : `·${fix(s.outside, 6)}`}/${fix(s.wave, 2)} = ${fix(s.x, k)}`], ['m', cx(s.m, k)]);
    rows.push([`D${i}`, cx(o.D, k)], [`ψ${i}, ψ${i}′`, o.psi.map((v) => fix(v, k)).join(', ')], [`ξ${i}, ξ${i}′`, o.xi.map((v) => cx(v, k)).join(', ')]);
    rows.push([`${kind}${i}`, `${cx(c, k)}, |${kind}${i}|² ${q < 0.0005 && size2(c) < 0.0005 ? 'is' : '='} ${q < 0.0005 ? Qs(size2(c)) : fix(size2(c), k)}. 1 is the most a sphere without gain can reach.`]);
    rows.push([G.modeName(tag), `(2/x²)·${2 * n + 1}·|${kind}${i}|² = ${Qs(q)}`]);
    return rows;
  }
  const others = (s, tag) => { const list = Why.strongest(G.at(s.d, s.wave, s.radius)).filter((c) => c.tag !== tag && c.share >= 0.001).slice(0, 4); return list.map((c) => `${G.modeName(c.tag)} ${Qs(c.part)}`).join(', '); };

  function calc({ d, record, at }) {
    if (record.special === 'kerker' && !at.asked) return kerker({ d, record, at });
    const s = { d, ...mie(d, at.wave, at.radius) }, right = agree(d, s), list = Why.strongest(G.at(d, at.wave, at.radius)), tag = at.tag || list[0].tag, q = G.at(d, at.wave, at.radius), mine = list.find((c) => c.tag === tag);
    const rows = [['λ', `${nm(at.wave, 2)}${at.why ? `, ${at.why}` : ''}`], ['n, n_m', `${symbolOf(d)} ${cx(s.index, 6)}, ${d.medium} ${fix(s.outside, 6)}`]];
    if (right) rows.push(...steps(s, tag)); else rows.push([G.modeName(tag), Qs(mine.part)]);
    const rest = others(s, tag);
    if (rest) rows.push(['the others', rest]);
    rows.push(['Q_sca', `${Qs(q.Q_sca)} in all, orders 1 to ${s.N}. The ${G.modeName(tag)} gives ${percent(mine.share)}.`]);
    return {
      say: at.moved ? 'same maths, for the sphere after the change:' : 'maxwell did the work. i did the sums:',
      card: {
        name: `scattering: ${sphereText(d, at.radius)}`,
        method: 'Outside and inside the sphere the light is a sum of multipoles. At the surface both sides must fit together. That gives how strong each multipole answers: exact Mie theory. Then all of them are added.',
        eq: [EQ.size, EQ.a, EQ.b, EQ.sca], where: WHERE, numbers: rows, assume: [WORLD, LIGHT, DATA, ...metalLine(d, at.radius), SIM],
      },
      sources: [FROM.mie, FROM.atlas],
    };
  }

  function kerker({ d, record, at }) {
    const s = { d, ...mie(d, at.wave, at.radius) }, right = agree(d, s), q = G.at(d, at.wave, at.radius), rows = [['λ', nm(at.wave, 2)], ['x', `2π·${at.radius}${s.outside === 1 ? '' : `·${fix(s.outside, 6)}`}/${fix(at.wave, 2)} = ${fix(s.x, 4)}`]];
    if (right) for (const o of s.orders.slice(0, 2)) rows.push([`a${SUB(o.n)}, b${SUB(o.n)}`, `${cx(o.a, 4)}, ${cx(o.b, 4)}`]);
    rows.push(['Q_back', `${Qs(q.Q_back)}, against Q_sca = ${Qs(q.Q_sca)}: a ratio of ${fix(q.Q_back / q.Q_sca, 4)}`]);
    return {
      say: 'electric n magnetic, almost twins. backwards they cancel:',
      card: { name: `first Kerker point: ${sphereText(d, at.radius)}`, method: 'Straight back, the electric and the magnetic multipoles have opposite signs. Where a₁ and b₁ are nearly equal, they cancel there. The Atlas marks the lowest point if Q_back is at most 1 % of Q_sca.', eq: [EQ.size, EQ.a, EQ.b, EQ.back], where: [...WHERE, ['Q_back', 'light scattered straight back (no unit)']], numbers: rows, assume: [WORLD, LIGHT, DATA, SIM] },
      sources: [FROM.mie, FROM.kerker, FROM.atlas],
    };
  }

  // Where the peak is: the grid, three points, one parabola.
  function peak({ d, record, at }) {
    const step = d.wavelength_nm.step, start = d.wavelength_nm.start, count = d.n.length, range = `${whole(start)} to ${whole(start + step * (count - 1))} nm`, all = Why.features(d, at.radius), peaks = all.filter((f) => f.kind === 'peak');
    const hit = all.map((f) => ({ ...f, off: Math.abs(f.wave - at.wave) })).sort((x, y) => x.off - y.off)[0], rows = [['grid', `Q_sca at ${count} wavelengths, ${range}, one every ${step} nm`]], grid = record.ask === 'atlas' && !at.asked;
    let eq = []; const place = hit?.kind === 'dip' ? 'λ_dip' : 'λ_top';
    if (grid) rows.push(['highest', `${nm(at.wave)}, with Q_sca = ${Qs(G.at(d, at.wave, at.radius).Q_sca)}. The Atlas shows the highest of these points, to 1 nm.`]);
    if (hit && hit.off <= step) {
      const i = Math.round((hit.wave - start) / step), mid = [i - 1, i, i + 1].find((j) => j > 0 && j < count - 1 && (hit.kind === 'peak' ? 1 : -1) * (Q(j) - Q(j - 1)) > 0 && (hit.kind === 'peak' ? 1 : -1) * (Q(j) - Q(j + 1)) >= 0), three = [mid - 1, mid, mid + 1].map(Q);
      const top = (v) => step * (v[0] - v[2]) / (2 * (v[0] - 2 * v[1] + v[2])), w = start + mid * step;
      let k = 3; while (k < 14 && !(Math.abs(top(three.map((v) => Number(v.toFixed(k)))) - top(three)) <= 0.004)) k++;      // “not <=”: three equal numbers give no number at all
      eq = [`${place} = λ₀ + h·(Q₋ − Q₊)/(2·(Q₋ − 2·Q₀ + Q₊))`];
      const wide = [w - step, w, w + step];
      rows.push(['Q₋, Q₀, Q₊', `${three.map((v) => fix(v, k)).join(', ')} at ${wide.join(', ')} nm`], [place, `${w} ${top(three) < 0 ? '−' : '+'} ${fix(Math.abs(top(three)), 2)} = ${nm(w + top(three), 2)}`]);
    }
    if (peaks.length) rows.push([peaks.length === 1 ? 'one peak' : `${peaks.length} peaks`, peaks.map((f) => `${whole(f.wave)} nm (${Qs(f.Q)})`).join(', ')]); else rows.push(['peaks', 'none that stands out']);
    function Q(j) { return G.at(d, start + j * step, at.radius).Q_sca; }
    return {
      say: 'looked at every nanometre. then between them:',
      card: {
        name: `${hit?.kind === 'dip' && hit.off <= step ? 'the dip and the peaks' : 'the peaks'}: ${sphereText(d, at.radius)}`,
        method: `I calculate the scattering at every ${step === 1 ? 'nanometre' : `${step} nm`}. A peak is a point higher than both neighbours that stands out by at least 2 % of the highest value.${eq.length ? ' A parabola through three points gives its place between them.' : ''}`,
        ...(eq.length && { eq, where: [['h', `step of the grid: ${step} nm`], ['λ₀', 'the grid point of the peak (nm)'], ['Q₋, Q₀, Q₊', 'Q_sca at the point before, at it, and after it (no unit)']] }),
        numbers: rows, assume: ['2 % is my choice: smaller bumps are left out.', 'A peak of the sum can sit a little beside the peak of its strongest multipole, because the others add a slope.', DATA],
      },
      sources: [FROM.atlas],
    };
  }

  // What the peak is called, by the rules of the Atlas.
  function name({ d, record, at }) {
    if (record.anapole && !at.asked) return anapole({ d, record, at });
    if (at.kind === 'dip' || (record.ask === 'dip' && !at.asked)) return { say: 'a dip is no resonance of its own. its the gap between them. the atlas has no name for this one.', chips: [PARTS.calc, DIP] };
    const list = Why.strongest(G.at(d, at.wave, at.radius)), tag = at.tag || list[0].tag, n = orderOf(tag), own = at.own || Why.climb((w) => G.at(d, w, at.radius), at.wave, tag, 25, G.range(d)) || at.wave, { index: [re, im], outside } = G.optics(d, own), eps = [re * re - im * im, 2 * re * im], out = outside ** 2, limit = -(n + 1) / n * out;
    const label = Why.label(d, at.radius, own, tag), electric = tag[0] === 'E', there = Why.strongest(G.at(d, own, at.radius)), here = there.find((c) => c.tag === tag), most = there[0], rows = [[most.tag === tag ? 'strongest' : 'this multipole', `${G.modeName(tag)}: ${percent(here.share)} of the scattering at ${nm(own)}`], ...(most.tag === tag ? [] : [['strongest there', `${G.modeName(most.tag)}: ${percent(most.share)}`]]), ['ε', `(${cx([re, im], 4)})² = ${cx(eps, 2)}`]], eq = ['ε = (n + ik)²'];
    let verdict;
    if (eps[0] >= 0) {
      const depth = own / (2 * Math.PI * im), fits = 2 * at.radius * re / own, wave = fits > 0.6 && depth > at.radius;
      verdict = `Re ε is positive, so by the rule this is a Mie resonance, not a plasmon.${wave ? ' A wave fits into the sphere.' : ' But the picture of a wave that fits into the sphere is a poor one here.'}`;
      eq.push('fit = 2r·n/λ'); rows.push(['fit', `2·${at.radius}·${fix(re, 3)}/${fix(own, 1)} = ${fix(fits, 2)} wavelengths in the diameter`]);
      if (depth < 2 * at.radius) rows.push(['depth', `inside, the field falls to 37 % within λ/(2π·k) = ${whole(depth)} nm`]);
    } else if (electric) {
      const far = eps[0] <= limit, calm = Math.abs(eps[1]) < Math.abs(eps[0]);
      eq.push('plasmon, rule 1: Re ε ≤ −(l + 1)/l·ε_m', 'plasmon, rule 2: |Im ε| < |Re ε|');
      rows.push(['rule 1', `Re ε = ${fix(eps[0], 2)}, and −${n + 1}/${n}·${fix(out, 3)} = ${fix(limit, 2)}: ${far ? 'negative enough' : 'not negative enough'}`], ['rule 2', `|Im ε| = ${fix(eps[1], 2)}, |Re ε| = ${fix(-eps[0], 2)}: ${calm ? 'the swing is only weakly damped' : 'too much loss for a clear swing'}`]);
      verdict = far && calm ? 'Both rules hold: a plasmon.' : 'One rule fails: a feature of the metal, not a plasmon.';
      if (n === 1 && far && calm && at.radius > 5) {
        const tiny = Why.features(d, 5).filter((f) => f.kind === 'peak').sort((x, y) => y.Q - x.Q)[0];
        if (tiny) rows.push(['tiny sphere', `with radius 5 nm the peak is at ${nm(tiny.wave)}`]);
      }
    } else verdict = 'Re ε is negative, and this multipole is magnetic: currents run in loops in the metal. The Atlas calls that a magnetic mode, not a plasmon.';
    rows.push(['so', verdict], ['Atlas label', label || 'none: this peak is not on its list']);
    return {
      say: 'names have rules. these ones:',
      card: {
        name: `what it is: ${sphereText(d, at.radius)}, ${whole(own)} nm`,
        method: 'First: which multipole makes the peak? Then the permittivity ε of the material there decides between a plasmon and a Mie resonance.', eq,
        where: [['ε, ε_m', 'permittivity of the sphere, and of the surrounding: n_m² (no unit)'], ['n, k', 'refractive index and absorption of the material (no unit)'], ...(eps[0] < 0 && electric ? [['l', 'order: 1 for a dipole, 2 for a quadrupole (no unit)']] : []), ['λ, r', 'wavelength in vacuum, and radius (nm)'], ['Re, Im', 'real and imaginary part']],
        numbers: rows, assume: ['These are the naming rules of the Elyvris Atlas, version 1.5. Another author can draw the line elsewhere.', ...(eps[0] < 0 && electric ? [
          'Rule 1 comes from the theory of a very small sphere with little loss. There a plasmon sits where Re ε is equal to the limit.',
          'A larger size moves it to more negative Re ε. Loss can move it too: a tiny gold sphere in air peaks near Re ε = −3.9, not −2 (data of Johnson and Christy). So the Atlas accepts every value below the limit.',
          ...(n > 1 ? ['Maier prints rule 1 for the dipole only: −2·ε_m. For a higher order it follows from his Eqs. 5.1 to 5.4, and from Eq. 5.28 for a sphere without a core.'] : []),
          'Rule 2 is a choice of the Atlas. It is not from Maier.'] : [])],
      },
      sources: [...(eps[0] < 0 && electric ? n > 1 ? FROM.maierOrder : FROM.maier : []), FROM.atlas],
    };
  }

  function anapole({ d, record }) {
    const wave = record.anapole, r = record.radius, s = mie(d, wave, r), right = agree(d, s), part = (w) => Why.partOf(G.at(d, w, r), 'ED'), here = G.at(d, wave, r), rows = [['λ', nm(wave, 2)], ['x', fix(s.x, 4)]];
    if (right) rows.push(['a₁', `${cx(s.orders[0].a, 4)}, |a₁|² ${size2(s.orders[0].a) < 0.0005 ? 'is' : '='} ${Qs(size2(s.orders[0].a))}`]);
    rows.push(['electric dipole', `Q = ${Qs(part(wave))}; 20 nm before it ${Qs(part(wave - 20))}, 20 nm after it ${Qs(part(wave + 20))}`], ['share', `${percent(part(wave) / here.Q_sca)} of the scattering there (Q_sca = ${Qs(here.Q_sca)})`]);
    return {
      say: 'silent outside. busy inside:',
      card: {
        name: `electric anapole: ${sphereText(d, r)}`, method: 'The Atlas marks an electric anapole when three things hold: the electric dipole nearly cancels its toroidal part (at most 10 % is left), its scattering has a minimum there, and the electric energy inside is at least that of the same volume of incoming light.',
        eq: [EQ.a, 'anapole: a₁ ≈ 0, with field inside'], where: WHERE, numbers: rows, assume: ['Here I check only the minimum of a₁. The other two rules were checked when the Atlas was made.', 'Only the electric dipole goes silent. The other multipoles still scatter.', WORLD, DATA, SIM],
      },
      sources: [{ work: 'Miroshnichenko et al., Nat. Commun. 6, 8069 (2015)', page: 'anapole in a sphere', file: 'https://doi.org/10.1038/ncomms9069' }, FROM.atlas],
    };
  }

  function width({ d, at }) {
    const f = (w) => G.at(d, w, at.radius), tag = at.tag || Why.strongest(f(at.wave))[0].tag, own = Why.climb(f, at.wave, tag, 25, G.range(d)) ?? at.wave, edges = Why.edges(f, own, tag, G.range(d)), top = Why.partOf(f(own), tag), q = f(own), rows = [['top', `${G.modeName(tag)} at ${nm(own, 2)}: Q = ${Qs(top)}, so half is ${Qs(top / 2)}`]];
    if (edges) rows.push(['half height', `at ${nm(edges[0], 2)} and at ${nm(edges[1], 2)}`], ['Δλ', `${fix(edges[1], 2)} − ${fix(edges[0], 2)} = ${nm(edges[1] - edges[0], 2)}`], ['quality factor', `${fix(own, 2)}/${fix(edges[1] - edges[0], 2)} = ${fix(own / (edges[1] - edges[0]), 1)}`]);
    else rows.push(['half height', `not reached on both sides between ${G.range(d).map(whole).join(' and ')} nm, so I give no width`]);
    rows.push(['absorbed', `(Q_ext − Q_sca)/Q_ext = (${Qs(q.Q_ext)} − ${Qs(q.Q_sca)})/${Qs(q.Q_ext)}: ${percent(Math.max(0, 1 - q.Q_sca / q.Q_ext))} of the light that is taken out`]);
    return {
      say: 'cut it at half height. measured the gap:',
      card: {
        name: `the width: ${sphereText(d, at.radius)}`, method: `I take only the ${G.modeName(tag)}, without the other multipoles, and walk down both sides in steps of 0.25 nm until it has lost half of its height.`,
        eq: ['quality factor = λ₀/Δλ', EQ.sca, EQ.ext], where: [['λ₀', 'top of this multipole (nm)'], ['Δλ', 'full width at half height (nm)'], ['Q_sca, Q_ext', 'light scattered, and light taken out in all: scattered and absorbed (no unit)'], ...WHERE.filter(([k]) => k === 'a, b' || k === 'x, m')],
        numbers: rows, assume: ['λ₀/Δλ is a good quality factor for a narrow line. For a broad or lopsided one it is only a rough number.', 'A real sample with many sizes has a broader peak.', DATA],
      },
      sources: [FROM.mie, FROM.atlas],
    };
  }

  async function move({ d, record }) {
    const { radius: r, from, to, tag, toRadius = r, toMedium } = record, end = toMedium ? await G.block(`${d.particle}__${toMedium}`) : d, went = Why.follow(d, r, from, tag, { to: toRadius, medium: toMedium ? end : null });
    if (!went) return { problem: 'I cannot follow that peak any more. Ask me about the new sphere.' };
    const n = went.path.length, x0 = 2 * Math.PI * r * G.optics(d, from).outside / from, x1 = 2 * Math.PI * toRadius * G.optics(end, went.wave).outside / went.wave, some = [...new Set([0.25, 0.5, 0.75, 1].map((f) => Math.max(1, Math.round(n * f))))];
    const rows = [['start', `${sphereText(d, r)}: ${nm(from)}`], ['steps', `${n}${toRadius !== r ? `, each ${fix(Math.abs(toRadius - r) / n, 2)} nm of radius` : ''}${toMedium ? `${toRadius !== r ? ' and' : ', each'} 1/${n} of the way from the index of ${d.medium} to that of ${toMedium}` : ''}`], ['on the way', some.map((i) => `step ${i}: ${nm(went.path[i - 1])}`).join(', ')], ['end', `${sphereText(end, toRadius)}: ${nm(went.wave)}, a shift of ${say(fix(went.wave - from, 1))} nm`], ['x', `${fix(x0, 3)} at the start, ${fix(x1, 3)} at the end`]];
    return {
      say: 'small steps. never let it out of my sight:',
      card: {
        name: `following the ${G.modeName(tag)}`, method: `I change the sphere little by little and look for the top of the same multipole within 14 nm each time. So I cannot jump to another peak by mistake. Each step is the full Mie calculation.`,
        eq: ['x = 2π·r·n_m/λ'], where: [['x', 'size parameter: size of the sphere compared with the wavelength (no unit)'], ['r', 'radius (nm)'], ['n_m', 'refractive index of the surrounding (no unit)'], ['λ', 'wavelength of the top, in vacuum (nm)']],
        numbers: rows, assume: [...(!toMedium && toRadius !== r ? ['If the refractive index were the same at every wavelength, x would stay the same and λ would grow exactly with the radius. The difference in x shows how much the index changes.'] : []), 'The peak followed is that of one multipole. The total can peak a little beside it.', WORLD, DATA],
      },
      sources: [FROM.mie, FROM.atlas],
    };
  }

  async function search({ record }) {
    const { goal } = record, result = await G.find(goal), medium = goal.medium || 'air';
    if (result.list) {
      const rows = []; for (const m of result.list) { const d = await G.load(m.material, medium), s = mie(d, goal.wave, goal.radius); rows.push([G.NAME[m.material], `n = ${cx(s.index, 3)}, x = ${fix(s.x, 3)}: Q_sca = ${Qs(s.Q)}, Q_ext = ${Qs(s.ext)}, Q_abs = ${Qs(Math.max(0, s.ext - s.Q))}`]); }
      return {
        say: 'calculated every one. then sorted:', card: { name: `spheres with radius ${goal.radius} nm in ${medium}, at ${nm(goal.wave)}`, method: `Exact Mie theory for each material of the Atlas that has data there. ${goal.rank === 'Q_abs' ? 'Absorption is what is taken out minus what is scattered.' : ''}`.trim(), eq: [EQ.size, EQ.sca, EQ.ext, ...(goal.rank === 'Q_abs' ? ['Q_abs = Q_ext − Q_sca'] : [])], where: [...WHERE, ['Q_ext', 'light taken out in all: scattered and absorbed (no unit)']], numbers: rows, assume: [WORLD, LIGHT, DATA, SIM] }, sources: [FROM.mie, FROM.atlas],
      };
    }
    const best = result.best; if (!best) return { problem: 'That search found nothing, so there is nothing to show.' };
    const d = await G.load(best.material, medium), lo = goal.wave * 0.99, hi = goal.wave * 1.01, what = goal.special === 'anapole' ? 'anapoles' : goal.special === 'kerker' ? 'Kerker points' : 'peaks';
    const rows = [['wanted', `${nm(goal.wave)} ± 1 %: ${nm(lo)} to ${nm(hi)}`], [G.NAME[best.material], `${best.seen} fitting ${what === 'peaks' && best.seen === 1 ? 'peak' : what} on its list, radius ${best.radii[0]}${best.radii[1] === best.radii[0] ? '' : ` to ${best.radii[1]}`} nm`], ['smallest group', `radius ${best.group[0]}${best.group[1] === best.group[0] ? '' : ` to ${best.group[1]}`} nm`], ['chosen', `radius ${best.radius} nm, at ${nm(best.peak, 2)}: ${best.from ? 'all of these fit, this one scatters most' : 'the closest'}`]];
    if (goal.special !== 'kerker') rows.push(['share', `${best.part < 0.0005 ? '' : `${Qs(best.part)}/${Qs(best.Q_sca)} = `}${percent(best.share)} of the scattering there`]); else rows.push(['ratio', `Q_back/Q_sca = ${fix(best.Q_back / best.Q_sca, 4)}`]);
    if (result.others.length) rows.push(['other materials', result.others.map((m) => `${G.NAME[m.material]}, radius ${m.radius} nm (${goal.special === 'kerker' ? `ratio ${fix(m.Q_back / m.Q_sca, 4)}` : goal.special ? percent(m.share) : `Q = ${Qs(m.part)}`})`).join('; ')]);
    const free = !goal.tags && !goal.special;
    return {
      say: 'no guessing. there’s a list:',
      card: {
        name: `the search: ${sphereText(d, best.radius)}`,
        method: `The Atlas lists where every multipole peaks, for each radius from 5 to 300 nm. I take the ones within 1 % of your wavelength${free ? ' that give at least half of the scattering' : ''}, start with the smallest sphere, and keep the closest of the neighbouring radii.${result.others.length ? (goal.special ? ` Between materials: the ${goal.special === 'kerker' ? 'least light straight back' : 'weakest electric dipole'} first.` : ' Between materials: the strongest first.') : ''}`,
        numbers: rows, assume: ['1 % and “at least half” are my choices.', 'Whole nanometres of radius only. The smallest sphere has the simplest peak, so I prefer it to larger ones.', WORLD, DATA, SIM],
      },
      sources: [FROM.atlas],
    };
  }

  function index({ d, at }) {
    const { index: [n, k], outside } = G.optics(d, at.wave), short = (s) => s.replace(/^\s*1\) /, '').replace(/ \(Numerical data.*$| See also.*$| 2\) .*$/s, '').trim();
    const rows = [[symbolOf(d), `n = ${fix(n, 4)}, k = ${k && k < 1e-4 ? 'below 0.0001' : fix(k, 4)}`], ['data', short(d.particle_reference)], [d.medium, `n_m = ${fix(outside, 4)}${d.medium === 'air' ? '. I take air as exactly 1 (the real value is about 1.0003)' : ''}`], ...(d.medium === 'air' ? [] : [['data', short(d.medium_reference)]])];
    return {
      say: 'borrowed. from people who measured it.', card: { name: `refractive indices at ${nm(at.wave)}`, numbers: rows, assume: ['Between the wavelengths of the table I use a straight line.', DATA, `Another data set can move a peak by several nanometres.${/^A[ug]_/.test(d.particle) ? ' For gold and silver the Atlas has two sets: compare them.' : ''}`] },
      sources: [d.particle, d.medium].filter((id) => DATA_FROM[id]).map((id) => ({ work: DATA_FROM[id][0], page: id === d.medium ? d.medium : symbolOf(d), file: `https://doi.org/${DATA_FROM[id][1]}` })),
    };
  }

  const assume = ({ d, at }) => ({
    say: 'fair question. fine print:',
    card: { name: sphereText(d, at.radius), assume: [WORLD, LIGHT, DATA, ...(Why.metallic(d) ? [TINY] : []), 'The position is the top of the scattering curve. Absorption or the field inside can peak at another wavelength.', 'The pictures I use for the cause, like “a wave that fits inside”, help to understand. The numbers come from the full calculation.', SIM] },
    sources: [FROM.atlas],
  });

  // ------------------------------------------------------------------ The answer
  const CARDS = { calc, peak, name, width, move, search, index, assume };
  async function show(part, record, wave = null) {
    if (!record?.block) return { problem: 'I do not know which sphere you mean. Show one in the Atlas first.' };
    if (part.startsWith('symbol ')) {
      const letter = part.slice(7), row = [...WHERE, ['ε', 'permittivity: refractive index squared, (n + ik)² (no unit)']].find(([s]) => s.split(/,\s*/).includes(letter));
      return row ? { say: 'that one:', card: { where: [row] }, sources: [], chips: [PARTS.calc] } : { problem: 'That letter is not on my card.' };
    }
    await G.ready();
    if ((part === 'move' && !record.to) || (part === 'search' && !record.goal)) part = 'calc';
    const moved = record.ask === 'change' && part !== 'move', medium = (moved && record.toMedium) || record.medium, radius = (moved && record.toRadius) || record.radius, d = await G.block(`${record.block}__${medium}`), [lo, hi] = G.range(d);
    let at = { radius, wave: moved ? record.to : record.wave, tag: record.tag, own: moved ? null : record.own, moved };
    if (wave) {      // "the peak at 577 nm": the nearest one, as in nu-why.js
      if (wave < lo || wave > hi) return { problem: `My data go from ${whole(lo)} to ${whole(hi)} nm.` };
      const { hit, closest } = Why.findPeak(d, { radius, wave });
      at = { radius, wave: hit ? hit.wave : wave, asked: true, moved, kind: hit?.kind, why: hit ? `the ${hit.kind}` : `no peak there${closest ? `; the nearest one is at ${whole(closest.wave)} nm` : ''}` };
    } else if (!at.wave) at = { ...at, wave: highest(d, radius), tag: null, own: null, why: 'where the total is highest' };
    else at.why = moved ? `the top of the ${G.modeName(record.tag)}` : { why: 'the peak', width: 'the peak', dip: 'the dip', spectrum: 'the highest peak', goal: record.special ? '' : `the top of the ${record.tag ? G.modeName(record.tag) : 'peak'}` }[record.ask] || '';
    at.wave = Number(at.wave.toFixed(2));      // as printed
    const made = await (CARDS[part] || calc)({ d, record, at });
    if (made.problem) return made;
    const next = { calc: ['name', 'peak', 'assume'], peak: ['calc', 'name'], name: ['calc', 'index', 'assume'], width: ['calc', 'peak', 'assume'], move: ['calc', 'index'], search: ['calc', 'assume'], index: ['calc', 'assume'], assume: ['calc', 'index'] }[part] || [];
    const dip = at.kind === 'dip' || (record.ask === 'dip' && !at.asked), special = record.special && !at.asked, skip = (x) => (x === 'name' && ((dip && !record.anapole) || (special && record.special !== 'anapole'))) || (x === 'peak' && special);
    return {
      ...made, ...(made.card && { card: { ...made.card, about: 'sphere' } }), chips: made.chips || next.filter((x) => !skip(x)).map((x) => (x === 'peak' && dip ? DIP : PARTS[x])),
      ...(at.asked && { record: { kind: 'sphere', ask: dip ? 'dip' : 'why', block: record.block, medium, radius, wave: at.wave } }),      // from now on we speak about this peak
    };
  }

  window.NuSphere = { read, show, mie, coefficient, PARTS };
})();
