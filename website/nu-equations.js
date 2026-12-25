/*
 * The equation cards of Nu: twelve equations from five papers about light scattering.
 *
 *   "what is the kerker condition?"          -> the equation, its symbols and the page it is on
 *   "when does it fail?"                     -> where it is valid, and where it is not
 *   "does it hold for this sphere?"          -> a calculation for the sphere on the page
 *   "fano q = 2"                             -> a calculation with your numbers
 *
 *   NuEquations.read(sentence, help)  -> { card, part } or { card, check } or { problem } or null
 *   NuEquations.tell(card, part)      -> what Nu says, with the card and its source
 *   await NuEquations.calculate(check) -> { text }
 *
 * Every equation was read on the page of the paper and tested with a separate Mie program (SciPy).
 * The words are our own; the papers are linked, not copied. Spheres use the exact Mie calculation
 * and the measured refractive indices of the Atlas. Lengths in nm, energies in eV, wavelengths in vacuum.
 * Convention of the calculations: exp(-i w t), as in atlas-mie.js.
 */
(() => {
  'use strict';
  const G = window.NuGoal;
  const PAPERS = {
    kerker: ['Kerker, Wang & Giles, J. Opt. Soc. Am. 73, 765 (1983)', '10.1364/JOSA.73.000765'],
    fano: ['Fano, Phys. Rev. 124, 1866 (1961)', '10.1103/PhysRev.124.1866'],
    miro: ['Miroshnichenko et al., Nat. Commun. 6, 8069 (2015)', '10.1038/ncomms9069'],
    hsu: ['Hsu et al., Nat. Rev. Mater. 1, 16048 (2016)', '10.1038/natrevmats.2016.48'],
    kuz: ['Kuznetsov et al., Science 354, aag2472 (2016)', '10.1126/science.aag2472'],
  };
  const EPS = ['ε, μ', 'permittivity and permeability of the sphere, divided by those of the surroundings (no unit)'];
  const ALPHA = ['α', 'size: 2π·radius·n_medium/λ (no unit)'];
  const AB = ['aₙ, bₙ', 'electric and magnetic multipole of order n; 1 is the dipole (no unit)'];
  const CARDS = {
    kerker: {
      name: 'zero light straight back (first Kerker condition)', ask: 'The Kerker condition', sphere: true,
      say: 'electric n magnetic side equally loud. behind the sphere they cancel. nothin’ goes straight back.',
      eq: ['ε = μ  ⇒  aₙ = bₙ for every n', 'G(180°) = (4/α²)·|Σ (n + ½)(−1)ⁿ(bₙ − aₙ)|² = 0'],
      where: [EPS, AB, ['G(180°)', 'light sent straight back; 1 = the light that hits the sphere, spread evenly in all directions (no unit)'], ALPHA],
      valid: 'With ε = μ: a uniform sphere of any size.',
      fails: 'Ordinary materials have μ = 1 in visible light, so ε = μ is out of reach. What is left is a₁ = b₁ with every higher multipole small. That happens near one wavelength, and never perfectly.',
      from: [['kerker', 'p. 765, Eq. 9'], ['kuz', 'p. aag2472-3']], try: 'Does the Kerker condition hold for epsilon = 4 and mu = 4?',
    },
    small: {
      name: 'the dipoles of a very small sphere', ask: 'The small sphere formula', sphere: true,
      say: 'tiny sphere, tiny maths. two dipoles, n both grow with size cubed.',
      eq: ['a₁ = (2i/3)·α³·(ε − 1)/(ε + 2)', 'b₁ = (2i/3)·α³·(μ − 1)/(μ + 2)'],
      where: [['a₁, b₁', 'electric and magnetic dipole (no unit)'], ALPHA, EPS, ['i', 'the sign depends on the time convention: +i in the paper, −i in the Atlas. The scattered power is the same.']],
      valid: 'The sphere is much smaller than the wavelength outside and inside it: α ≪ 1 and |√(εμ)|·α ≪ 1.',
      fails: 'It breaks sooner for a high index. At α = 0.3 the scattered power is 0.5 % off for ε = 2.25 (glass) but 8.5 % off for ε = 16 (about silicon). It has no size resonances at all.',
      from: [['kerker', 'p. 766, Eqs. 11 and 12']], try: 'Small sphere formula with epsilon = 2.25 and alpha = 0.3',
    },
    forward: {
      name: 'almost zero light straight ahead (second Kerker condition)', ask: 'The second Kerker condition', sphere: true,
      say: 'the reverse trick: the two dipoles cancel in front. almost. physics keeps the receipt.',
      eq: ['ε = (4 − μ)/(2μ + 1)  ⇒  a₁ = −b₁'],
      where: [EPS, ['a₁, b₁', 'electric and magnetic dipole (no unit)']],
      valid: 'A sphere much smaller than the wavelength, with only the two dipoles.',
      fails: 'It is never exactly zero. The light a sphere removes from the beam is set by the wave it sends straight ahead (the optical theorem), so a sphere without gain that scatters must send some light forward. With μ = 1 the formula gives ε = 1: no sphere.',
      from: [['kerker', 'p. 766, below Eq. 12'], ['kuz', 'p. aag2472-3']], try: 'Second Kerker condition with mu = 3',
    },
    ratio: {
      name: 'light ahead divided by light back, small sphere', ask: 'The forward backward ratio formula', sphere: true,
      say: 'front vs back, in one fraction.',
      eq: ['I(0°)/I(180°) = [(A + B)/(A − B)]²', 'A = (ε − 1)/(ε + 2),  B = (μ − 1)/(μ + 2)'],
      where: [['I(0°), I(180°)', 'light sent straight ahead and straight back (same unit, so the ratio has none)'], EPS, ['A, B', 'our short names for the electric and the magnetic part']],
      valid: 'A sphere much smaller than the wavelength. With μ = 1 the ratio is 1: as much ahead as back.',
      fails: 'Larger spheres: there the higher multipoles and the resonances decide. A small perfect metal sphere gives 1/9, with ε → ∞ and μ → 0. For μ = 1.2 and ε = 1/1.2 the paper prints 9.2 × 10⁻³, but its own Eq. 24 gives 9.2 × 10⁻⁴: probably a misprint.',
      from: [['kerker', 'p. 766, Eq. 19']], try: 'Forward backward ratio for epsilon = 4 and mu = 2',
    },
    fano: {
      name: 'the Fano line shape', ask: 'The Fano equation',
      say: 'one narrow resonance, one wide background. on one side they team up, on the other they cancel.',
      eq: ['σ/σ₀ = (q + ϵ)²/(1 + ϵ²)', 'zero at ϵ = −q,  maximum 1 + q² at ϵ = 1/q'],
      where: [['σ/σ₀', 'signal divided by the background alone (no unit)'], ['ϵ', 'distance from the resonance in half-widths (no unit)'], ['q', 'shape: how strong the resonance is against the background, with a sign (no unit)']],
      valid: 'One resonance, one smooth background, and q the same over the whole width. Large |q|: nearly a normal peak. q = 0: a symmetric dip.',
      fails: 'With absorption, or a second way out for the light, the dip no longer reaches zero. Two resonances that overlap need more than one q.',
      from: [['fano', 'p. 1869, Eq. 21']], try: 'Fano with q = 2',
    },
    width: {
      name: 'width and lifetime of a Fano resonance', ask: 'The Fano width equation',
      say: 'short life, wide line. long life, thin line. no exceptions.',
      eq: ['ϵ = (E − E_φ − F)/(Γ/2)', 'Γ = 2π|V_E|²,  lifetime = ħ/Γ'],
      where: [['E', 'energy (eV)'], ['E_φ + F', 'energy of the resonance, with the shift F that the background causes (eV)'], ['Γ', 'full width (eV)'], ['|V_E|²', 'coupling between the resonance and the background (eV)'], ['ħ', '0.6582 eV·fs']],
      valid: 'The coupling V_E hardly changes over the width of the resonance.',
      fails: 'Very broad resonances, or one close to the edge of the background, where V_E does change. Losses add their own width: then ħ/Γ is the total lifetime.',
      from: [['fano', 'p. 1869, Eq. 19'], ['fano', 'p. 1868']], try: 'Fano lifetime for a width of 10 meV',
    },
    sum: {
      name: 'total scattering as a sum of multipoles', ask: 'The multipole sum formula', sphere: true,
      say: 'every multipole pays its own share. add em up, that’s the bill.',
      eq: ['C_sca = (π/k²)·Σ Σ (2l + 1)·(|a_E(l,m)|² + |a_M(l,m)|²)', 'sphere: C_sca = (2π/k²)·Σ (2n + 1)·(|aₙ|² + |bₙ|²)'],
      where: [['C_sca', 'scattering cross-section (nm²)'], ['k', '2π·n_medium/λ (1/nm)'], ['a_E, a_M', 'electric and magnetic multipole of order l and direction m (no unit)'], ['aₙ, bₙ', 'the same for a sphere (no unit)']],
      valid: 'A particle of any shape, alone in one uniform surrounding. The second line is only for a uniform sphere.',
      fails: 'Shares add up for the total, not for one direction: there the multipoles interfere. A surface or a neighbour also breaks the simple sum.',
      from: [['miro', 'p. 2, Eq. 1']],
    },
    anapole: {
      name: 'the anapole condition', ask: 'The anapole equation', sphere: true,
      say: 'two sources, same pattern, opposite sign. far away: silence. inside: party.',
      eq: ['P = −ik·T', 'exact, for a sphere: a₁ = 0 with field inside'],
      where: [['P', 'electric dipole moment (C·m)'], ['T', 'toroidal dipole moment, defined as in the paper (C·m²)'], ['k', '2π·n_medium/λ (1/m)'], ['a₁', 'total electric dipole as seen from far away (no unit)']],
      valid: 'P and T are the first two terms for a small particle. Our test, index 4 at 550 nm: P = −ikT at a diameter of 204.7 nm, and exactly a₁ = 0 at 204.0 nm.',
      fails: 'Only this one multipole goes silent. The magnetic dipole and the quadrupoles can still scatter, so a sphere is not invisible. With absorption a₁ gets small, not zero.',
      from: [['miro', 'p. 4, Eqs. 11 and 12'], ['miro', 'p. 3, Eq. 5']],
    },
    leaky: {
      name: 'a leaky resonance and its Q factor', ask: 'The Q factor equation',
      say: 'light leaks out, amplitude dies. Q counts how slow. no leak at all? that’s a bic.',
      eq: ['ω = ω₀ − iγ', 'Q = ω₀/(2γ)'],
      where: [['ω₀', 'resonance frequency (rad/s)'], ['γ', 'decay rate of the amplitude (1/s); the energy decays with 2γ'], ['2γ', 'full width of the peak at half height (rad/s)'], ['Q', 'quality factor (no unit)']],
      valid: 'One separate resonance with Q well above 1. γ = 0 is a bound state in the continuum: infinite Q.',
      fails: 'Peaks that overlap or have a Fano shape: then the width you read off is not 2γ. Absorption adds to γ, so the measured Q is lower than the one from leaking alone.',
      from: [['hsu', 'p. 1']], try: 'Q factor equation with 600 nm and a width of 5 nm',
    },
    fabry: {
      name: 'Fabry–Pérot bound state in the continuum', ask: 'The Fabry-Perot BIC equation',
      say: 'two resonators playin’ mirror for each other. right distance, n the light can’t get out.',
      eq: ['ω± = ω₀ ± κ − iγ·(1 ± e^(iψ))', 'ψ = kd = a multiple of π  ⇒  one of the two has no loss'],
      where: [['ω±', 'complex frequency of the two shared modes (rad/s)'], ['ω₀, γ', 'frequency and decay rate of one resonator alone (rad/s, 1/s)'], ['κ', 'direct coupling through the near field (rad/s)'], ['ψ', 'phase of the wave from one to the other (rad)'], ['k, d', 'wavenumber along the way (1/m) and distance (m)']],
      valid: 'Two equal resonators, the same single way out for the light, and no absorption. The other mode then loses light twice as fast: 2γ.',
      fails: 'A second way out, absorption, or resonators that differ leave some loss. The review also shows that one finite particle in open space cannot do it with an ordinary, finite ε and μ.',
      from: [['hsu', 'p. 3, Eq. 3'], ['hsu', 'p. 4']], try: 'Fabry-Perot BIC with kappa = 2, gamma = 1, psi = 180 degrees',
    },
    wintgen: {
      name: 'Friedrich–Wintgen bound state in the continuum', ask: 'The Friedrich-Wintgen equation',
      say: 'two resonances, one exit. tune em right n their leaks cancel. one gets all the loss, the other keeps the light.',
      eq: ['κ·(γ₁ − γ₂) = √(γ₁γ₂)·(ω₁ − ω₂)'],
      where: [['ω₁, ω₂', 'frequencies of the two resonances (rad/s)'], ['γ₁, γ₂', 'their decay rates (1/s)'], ['κ', 'direct coupling between them (rad/s)']],
      valid: 'Two resonances in the same place that share one way out, and no absorption. The other mode then decays with γ₁ + γ₂. If γ₁ = γ₂, it happens at ω₁ = ω₂.',
      fails: 'With more ways out, one tuning is not enough. Absorption stays, and so does a high but finite Q (often called a quasi-BIC).',
      from: [['hsu', 'p. 5, Eq. 5'], ['hsu', 'p. 4, Eq. 4']], try: 'Friedrich-Wintgen with kappa = 3, gamma1 = 10, gamma2 = 4',
    },
    size: {
      name: 'size of a sphere with a magnetic dipole', ask: 'The magnetic dipole size rule', sphere: true,
      say: 'one wave fits across the ball, n the field runs in a circle. that’s ur magnet.',
      eq: ['2R ≈ λ/n'],
      where: [['R', 'radius (nm)'], ['λ', 'wavelength in vacuum (nm)'], ['n', 'refractive index of the sphere (no unit)']],
      valid: 'A quick estimate for a clear, high index. For n from 2.5 to 5 in air the exact diameter is 3 to 4 % smaller than the rule says.',
      fails: 'Metals and low-index spheres: no clear magnetic dipole. If n changes with the wavelength, use n at the resonance itself.',
      from: [['kuz', 'p. aag2472-1']], try: 'Magnetic dipole size rule for silicon at 700 nm',
    },
  };
  const ORDER = Object.keys(CARDS);

  // ------------------------------------------------------------------ What Nu says
  const sources = (card) => card.from.map(([paper, page]) => ({ work: PAPERS[paper][0], page, file: `https://doi.org/${PAPERS[paper][1]}` }));
  // "What is epsilon?": only that line of the card.
  const LETTERS = { epsilon: 'εϵ', eps: 'εϵ', mu: 'μ', alpha: 'α', kappa: 'κ', gamma: 'γΓ', psi: 'ψ', omega: 'ω', lambda: 'λ', sigma: 'σ', hbar: 'ħ' };
  const rowsOf = (id, name, letter = name.replace(/(?<=[a-z]{2})\d$/, '')) => CARDS[id].where.filter(([symbol]) => symbol.split(/,\s*/).some((s) => (LETTERS[letter] ? [...LETTERS[letter]].some((c) => s.includes(c)) : s.normalize('NFKD').replace(/[^\p{L}\d]/gu, '').toLowerCase().replace(/ₙ/g, 'n') === letter)));
  function tell(id, part = 'what') {
    if (id === 'all') return { say: `${ORDER.length} so far, all from papers bout light scattering. pick one:`, card: { list: ORDER.map((k) => CARDS[k].name) }, chips: ['The Kerker condition', 'The anapole equation', 'The Fano equation'] };
    const card = CARDS[id], look = card.sphere && sphereHere();
    const check = look ? { label: 'Check this sphere', say: `Check the ${id === 'size' ? 'magnetic dipole size rule' : card.ask.replace(/^The /, '')} for this sphere` } : card.try ? { label: 'Try it with numbers', say: card.try } : { label: 'Try a silicon sphere', say: `${card.ask.replace(/^The /, '')} for a silicon sphere, radius 100 nm` };
    if (part === 'when') return { say: 'good question. fine print:', card: { valid: card.valid, fails: card.fails }, sources: sources(card), chips: [check, card.ask], equation: id };
    if (part.startsWith('symbol ')) return { say: 'that one:', card: { where: rowsOf(id, part.slice(7)) }, sources: sources(card), chips: [card.ask, 'When does it fail?'], equation: id };
    if (part === 'source') return { say: 'don’t trust me. check:', sources: sources(card), chips: ['When does it fail?', check], equation: id };
    return { say: card.say, card: { name: card.name, eq: card.eq, where: card.where }, sources: sources(card), chips: ['When does it fail?', check], equation: id };
  }
  let sphereHere = () => null;      // nu-tools.js knows the sphere on the page

  // ------------------------------------------------------------------ Calculations
  let mie = null;
  const abs = ([re, im]) => Math.hypot(re, im), plus = (p, q) => [p[0] + q[0], p[1] + q[1]], minus = (p, q) => [p[0] - q[0], p[1] - q[1]];
  const times = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]], over = (p, q) => { const s = q[0] ** 2 + q[1] ** 2; return times(p, [q[0] / s, -q[1] / s]); };
  const SUPER = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function num(v, digits = 3) {
    if (!Number.isFinite(v)) return '∞';
    if (Math.abs(v) < 1e-12) return '0';
    const p = Number(v.toPrecision(digits)), e = Math.floor(Math.log10(Math.abs(p)));
    if (e < -3 || e > 5) return `${(p / 10 ** e).toFixed(digits - 1).replace(/\.?0+$/, '')} × 10${[...String(e)].map((c) => SUPER[c]).join('')}`.replace('-', '−');
    return String(p).replace('-', '−');
  }
  const complex = ([re, im]) => `${num(re, 2)} ${im < 0 ? '−' : '+'} ${num(Math.abs(im), 2)}i`;
  const least = (list, value) => list.reduce((best, item) => (value(item) < value(best) ? item : best));

  // The sphere at one wavelength: coefficients, light straight ahead and straight back.
  function sphereAt(d, wave, radius) {
    const { index, outside } = G.optics(d, wave), x = 2 * Math.PI * outside * radius / wave, m = [index[0] / outside, index[1] / outside];
    const c = mie.mieCoefficients(x, m), q = mie.efficiencies(c);
    let ahead = [0, 0], back = [0, 0];
    c.a.forEach((an, j) => { const n = j + 1, w = n + 0.5, s = n % 2 ? -w : w, p = plus(an, c.b[j]), r = minus(an, c.b[j]); ahead = plus(ahead, [p[0] * w, p[1] * w]); back = plus(back, [r[0] * s, r[1] * s]); });
    return { wave, x, m, eps: times(m, m), a1: c.a[0], b1: c.b[0], q, ahead: abs(ahead) ** 2, back: abs(back) ** 2 };
  }
  function shares(q) {
    const list = q.Q_sca_a.flatMap((v, j) => [[j < 3 ? 'E' + 'DQO'[j] : `E${j + 1}`, v], [j < 3 ? 'M' + 'DQO'[j] : `M${j + 1}`, q.Q_sca_b[j]]]);
    return list.map(([tag, v]) => ({ tag, share: v / q.Q_sca })).sort((p, r) => r.share - p.share);
  }
  const mixture = (q) => shares(q).filter((s, i) => i === 0 || s.share >= 0.05).slice(0, 4).map((s) => `${G.modeName(s.tag)} ${G.percent(s.share)} %`).join(', ');

  const dipoles = (q) => (q.Q_sca_a[0] + q.Q_sca_b[0]) / q.Q_sca;

  const ofSphere = {
    kerker(d, s, all, given) {
      const p = given || least(all, (v) => v.back / v.ahead), r = p.back / p.ahead;
      const start = given ? `At ${num(p.wave, 4)} nm` : `Not exactly, because μ = 1. It comes closest at ${p.wave} nm`;
      return `${start}: straight back is ${num(100 * r, 2)} % of straight ahead. There a₁ = ${complex(p.a1)} and b₁ = ${complex(p.b1)}.${dipoles(p.q) < 0.9 ? ` But the two dipoles give only ${G.percent(dipoles(p.q))} % of the scattering, so higher multipoles take part.` : ''}${given ? ` ${r < 0.01 ? 'Close to the condition (under 1 %).' : 'The condition does not hold here.'}` : ''}`;
    },
    forward(d, s, all, given) {
      const p = given || least(all, (v) => v.ahead / v.back), r = p.ahead / p.back;
      return `${given ? `At ${num(p.wave, 4)} nm` : `Straight ahead is weakest against straight back at ${p.wave} nm`}: ahead/back = ${num(r, 2)}. There a₁ = ${complex(p.a1)} and −b₁ = ${complex([-p.b1[0], -p.b1[1]])}. It never reaches zero.`;
    },
    ratio(d, s, all, given) {
      const p = given || all.at(-1);
      return `At ${num(p.wave, 4)} nm: ahead/back = ${num(p.ahead / p.back)} (exact). The small-sphere formula says 1, because μ = 1. Size parameter α = ${num(p.x, 2)}.`;
    },
    small(d, s, all, given) {
      const rule = (p) => (2 / 3) * p.x ** 3 * abs(over(minus(p.eps, [1, 0]), plus(p.eps, [2, 0]))), off = (p) => rule(p) / abs(p.a1) - 1;
      if (given) return `At ${num(given.wave, 4)} nm: the formula gives |a₁| = ${num(rule(given))}, the exact value is ${num(abs(given.a1))} (${num(Math.abs(100 * off(given)), 2)} % too ${off(given) > 0 ? 'high' : 'low'}). α = ${num(given.x, 2)}.`;
      let i = all.length; while (i > 0 && Math.abs(off(all[i - 1])) <= 0.1) i--;
      if (i === all.length) return `No. Even at ${all.at(-1).wave} nm the formula for |a₁| is ${num(Math.abs(100 * off(all.at(-1))), 2)} % off: this sphere is too large for it.`;
      return i === 0 ? `Yes: |a₁| is within 10 % of the exact value from ${all[0].wave} to ${all.at(-1).wave} nm.` : `From ${all[i].wave} to ${all.at(-1).wave} nm the formula gives |a₁| within 10 % of the exact value. Below ${all[i].wave} nm it does not.`;
    },
    sum(d, s, all, given) {
      const p = given || least(all, (v) => -v.q.Q_sca);
      return `${given ? `At ${num(p.wave, 4)} nm` : `At its strongest, ${p.wave} nm${p === all[0] ? ' (where my data start)' : p === all.at(-1) ? ' (where my data end)' : ''}`}: ${mixture(p.q)}. Together C_sca = ${num(p.q.Q_sca * Math.PI * s.radius ** 2)} nm², which is ${num(p.q.Q_sca)} times the area of its shadow.`;
    },
    anapole(d, s, all, given) {
      const most = Math.max(...all.map((v) => abs(v.a1) ** 2));
      const state = (p) => `|a₁|² = ${num(abs(p.a1) ** 2, 2)} (its largest value for this sphere is ${num(most, 2)}). What still scatters: ${mixture(p.q)}`;
      const list = d.anapole.filter(([, r]) => r === s.radius).map(([w]) => w).sort((p, r) => r - p);
      if (given) return `At ${num(given.wave, 4)} nm: ${state(given)}.${list.length ? ` The electric anapole of this sphere is at ${list.map((w) => num(w, 3)).join(' and ')} nm.` : ' The Atlas lists no electric anapole for this sphere.'}`;
      if (!list.length) return `The Atlas lists no electric anapole for this sphere between ${all[0].wave} and ${all.at(-1).wave} nm.`;
      return `Electric anapole at ${list.map((w) => num(w, 3)).join(' and ')} nm. At ${num(list[0], 3)} nm: ${state(sphereAt(d, list[0], s.radius))}.`;
    },
    size(d, s, all) {
      if (/^(?:Au|Ag|Al)_/.test(d.particle)) return 'The rule is not for metals: it needs a clear material with a high index.';
      let rule = null;
      for (let i = all.length - 1; i > 0 && !rule; i--) { const f = (p) => 2 * s.radius * p.m[0] * G.optics(d, p.wave).outside / p.wave - 1; if (f(all[i]) < 0 && f(all[i - 1]) >= 0) rule = all[i].wave; }
      const exact = Math.max(...d.resonance.filter(([, r, tag]) => r === s.radius && tag === 'MD').map(([w]) => w));
      if (!rule) return `The rule puts the magnetic dipole outside ${all[0].wave} to ${all.at(-1).wave} nm for this sphere.`;
      return `The rule says ${rule} nm. ${exact > 0 ? `The exact peak of the magnetic dipole is at ${num(exact, 3)} nm.` : 'The Atlas lists no magnetic dipole peak for this sphere.'}`;
    },
  };

  // With numbers from the sentence. Each one says which numbers it needs.
  const eV = (v, unit) => v * ({ mev: 1e-3, uev: 1e-6 }[unit] || 1), HBAR = 0.6582119569, C = 299.792458;      // eV·fs and nm/fs
  const NOTHING = 'ε = μ = 1 is the same as the surroundings: there is no sphere, so nothing scatters.';
  const ofNumbers = {
    kerker: { need: ['eps', 'mu'], run: (v) => (v.eps === 1 && v.mu === 1 ? NOTHING : v.eps === v.mu ? `ε = μ = ${num(v.eps)}: yes. aₙ = bₙ for every n, so nothing goes straight back, at any size.` : `ε = ${num(v.eps)} and μ = ${num(v.mu)} are not equal, so aₙ and bₙ differ.${v.eps === -2 || v.mu === -2 ? '' : ` A small sphere sends ahead/back = ${num(ahead(v.eps, v.mu))}.`}`) },
    ratio: { need: ['eps', 'mu'], run: (v) => (v.eps === 1 && v.mu === 1 ? NOTHING : v.eps === -2 || v.mu === -2 ? 'With −2 the formula divides by zero: that is a resonance of a tiny sphere, and the formula has no width there.' : `Small sphere, ε = ${num(v.eps)} and μ = ${num(v.mu)}: ahead/back = ${num(ahead(v.eps, v.mu))}${v.eps === v.mu ? ', because nothing goes straight back' : ''}.`) },
    forward: { need: ['mu'], run: (v) => { const e = (4 - v.mu) / (2 * v.mu + 1); return v.mu === -0.5 ? 'With μ = −0.5 the formula divides by zero: no ε does it.' : `μ = ${num(v.mu)} needs ε = ${num(e)}.${v.mu === 1 ? ' That is no sphere at all.' : e < 0 ? ' A negative ε: a metal.' : ''}`; } },
    small: { need: ['eps', 'alpha'], run: (v) => {
      if (v.eps === -2) return 'ε = −2 divides by zero: that is the plasmon resonance of a tiny sphere, and the formula has no width there.';
      const rule = Math.abs((2 / 3) * v.alpha ** 3 * (v.eps - 1) / (v.eps + 2)), start = `|a₁| = ${num(rule)}`;
      const exact = abs(mie.mieCoefficients(v.alpha, v.eps < 0 ? [0, Math.sqrt(-v.eps)] : [Math.sqrt(Math.max(v.eps, 1e-8)), 0]).a[0]);
      return `ε = ${num(v.eps)}, α = ${num(v.alpha)}: ${start}. The exact value is ${num(exact)}${exact ? ` (${num(Math.abs(100 * (rule / exact - 1)), 2)} % off)` : ''}.`; } },
    fano: { need: ['q'], run: (v) => (v.e !== undefined ? `q = ${num(v.q)}, ϵ = ${num(v.e)}: σ/σ₀ = ${num((v.q + v.e) ** 2 / (1 + v.e ** 2))}.` : v.q === 0 ? 'q = 0: a symmetric dip. It is zero at ϵ = 0 and climbs to 1 far away.' : `q = ${num(v.q)}: zero at ϵ = ${num(-v.q)}, maximum ${num(1 + v.q ** 2)} at ϵ = ${num(1 / v.q)}. Far away it goes to 1.`) },
    width: { need: ['energy|time'], run: (v) => (v.energy ? `Γ = ${num(v.energy * 1000)} meV: lifetime ħ/Γ = ${duration(HBAR / v.energy)}. Coupling |V_E|² = ${num(v.energy * 1000 / (2 * Math.PI))} meV.` : `Lifetime ${duration(v.time)}: width Γ = ${num(1000 * HBAR / v.time)} meV.`) },
    leaky: { need: ['wave', 'narrow|q'], run: (v) => { const Q = v.q || v.wave / v.narrow, t = Q * v.wave / (2 * Math.PI * C); return `λ = ${num(v.wave, 4)} nm, ${v.q ? `Q = ${num(Q)}: width ${num(v.wave / Q)} nm` : `width ${num(v.narrow)} nm: Q = ${num(Q)}`}. The energy falls to 37 % in 1/(2γ) = ${duration(t)}.`; } },
    fabry: { need: ['kappa', 'gamma', 'psi'], run: (v) => {
      const mode = (s) => ({ shift: s * v.kappa + s * v.gamma * Math.sin(v.psi), loss: v.gamma * (1 + s * Math.cos(v.psi)) }), [p, m] = [mode(1), mode(-1)], dark = Math.min(p.loss, m.loss) < 1e-6 * v.gamma;
      return `ω₊ = ω₀ ${signed(p.shift)}, loss ${num(p.loss)}. ω₋ = ω₀ ${signed(m.shift)}, loss ${num(m.loss)}. ${dark ? `ω${p.loss < m.loss ? '₊' : '₋'} is the bound state: no loss.` : 'Both lose light: ψ is not a multiple of π.'} Same unit as your numbers.`; } },
    wintgen: { need: ['kappa', 'gamma1', 'gamma2'], run: (v) => { const root = Math.sqrt(v.gamma1 * v.gamma2); return `Tune to ω₁ − ω₂ = ${num(v.kappa * (v.gamma1 - v.gamma2) / root)}. The bound state is then at ω₂ ${signed(-v.kappa * Math.sqrt(v.gamma2 / v.gamma1))} with no loss, and the other mode loses ${num(v.gamma1 + v.gamma2)}. Same unit as your numbers.`; } },
  };
  const signed = (v) => (Math.abs(v) < 1e-12 ? '+ 0' : `${v < 0 ? '−' : '+'} ${num(Math.abs(v))}`);
  const duration = (fs) => (fs >= 1e6 ? `${num(fs / 1e6)} ns` : fs >= 1000 ? `${num(fs / 1000)} ps` : `${num(fs)} fs`);
  function ahead(eps, mu) { const A = (eps - 1) / (eps + 2), B = (mu - 1) / (mu + 2); return A === B ? Infinity : ((A + B) / (A - B)) ** 2; }

  async function calculate(check) {
    mie ||= await import('./atlas-mie.js');
    if (check.values) return { text: ofNumbers[check.card].run(check.values) };
    await G.ready();
    const s = check.sphere, d = await G.block(`${s.block}__${s.medium}`), [lo, hi] = G.range(d);
    if (check.card === 'size' && !s.radius) return { text: await radiusFor(d, s, lo, hi) };
    if (s.wave && !(s.wave >= lo && s.wave <= hi)) return { text: `I only have the measured index from ${lo} to ${hi} nm.` };
    const all = []; for (let w = lo; w <= hi; w++) all.push(sphereAt(d, w, s.radius));
    const element = d.particle.split('_')[0].replace('O2', 'O₂');
    return { text: `${element} sphere, radius ${s.radius} nm, in ${s.medium}. ${ofSphere[check.card](d, s, all, s.wave ? sphereAt(d, s.wave, s.radius) : null)}` };
  }
  async function radiusFor(d, s, lo, hi) {
    if (/^(?:Au|Ag|Al)_/.test(d.particle)) return 'The rule is not for metals: it needs a clear material with a high index.';
    if (!(s.wave >= lo && s.wave <= hi)) return `I only have the measured index from ${lo} to ${hi} nm.`;
    const n = G.optics(d, s.wave).index[0], near = d.resonance.filter(([w, , tag]) => tag === 'MD' && Math.abs(w / s.wave - 1) < 0.01);
    const rule = s.wave / (2 * n), exact = near.length && least(near, ([, r]) => Math.abs(r - rule));      // the same multipole peaks again in much larger spheres
    return `n = ${num(n)} at ${num(s.wave, 4)} nm, so the rule says radius ${num(rule)} nm in ${s.medium}. ${exact ? `The exact peak (Mie) needs radius ${exact[1]} nm.` : 'The Atlas lists no magnetic dipole peak there.'}`;
  }

  // ------------------------------------------------------------------ The reader
  const WORDS = 'equations?|formulas?|formulae|conditions?|criterion|expression|maths?|law|rule|derivation|line ?shape|card';
  const EQ = new RegExp(`\\b(?:${WORDS})\\b`);
  function which(t) {
    const eq = EQ.test(t);
    if (/\bfriedrich\b|\bwintgen\b/.test(t)) return 'wintgen';
    if (/\bfabry[- ]?perot\b.*\b(?:bics?|bound states?)\b/.test(t)) return 'fabry';
    if (/\bfano\b/.test(t)) return /\b(?:width|linewidth|life ?time|reduced energy)\b/.test(t) ? 'width' : 'fano';
    if (/\bsecond kerker\b|\bkerker\b.*\b(?:forwards?|ahead)\b(?!.*\bback)|\b(?:zero|no) (?:light )?(?:forwards?|ahead)\b/.test(t)) return 'forward';
    if (/\b(?:forwards?|front|ahead)\b.*\b(?:to|and|over|vs|versus)?\b.*\bback(?:wards?)?\b.*\bratio\b|\bratio\b.*\b(?:forwards?|front|ahead)\b.*\bback/.test(t)) return 'ratio';
    if (/\bkerker\b|\b(?:zero|no) (?:light )?back(?:wards?)?[- ]?scatter\w*/.test(t)) return 'kerker';
    if (/\banapoles?\b/.test(t)) return 'anapole';
    if (eq && /\b(?:small|tiny) (?:spheres?|particles?)\b|\brayleigh\b/.test(t)) return 'small';
    if (eq && /\bmagnetic dipole\b/.test(t)) return 'size';
    if (eq && /\bmultipoles?\b/.test(t) || eq && /\bscattering cross[- ]section\b/.test(t)) return 'sum';
    if (eq && /\bbics?\b|\bbound states?\b/.test(t)) return 'fabry';
    if (eq && /\bq[- ]?factor\b|\bquality factor\b|\bleaky (?:modes?|resonances?)\b|\blinewidth\b/.test(t)) return 'leaky';
    return null;
  }

  const NUMBER = '([-−]?\\d+(?:\\.\\d+)?(?:e-?\\d+)?)';
  function numbers(t) {      // "q = 2, eps = -1.5": the letters and what they are
    const v = {}, get = (key, names, use = (m) => Number(m[1].replace('−', '-'))) => { const m = t.match(new RegExp(`(?<![a-z0-9])(?:${names})\\s*(?:=|:|is|of)?\\s*${NUMBER}\\s*([a-zμµ°]*)`)); if (m) v[key] = use(m); };
    get('q', 'q(?:[- ]?factor)?'); get('mu', 'mu|μ'); get('alpha', 'alpha|α|size parameter'); get('kappa', 'kappa|κ');
    get('gamma1', '(?:gamma|γ)[ _]?1(?=\\s*(?:=|:|is|of))'); get('gamma2', '(?:gamma|γ)[ _]?2(?=\\s*(?:=|:|is|of))'); if (v.gamma1 === undefined && v.gamma2 === undefined) get('gamma', 'gamma|γ');
    get('psi', 'psi|ψ|phase', (m) => { const deg = /^(?:deg|°)/.test(m[2]), value = Number(m[1].replace('−', '-')); return deg ? value * Math.PI / 180 : /^pi$/.test(m[2]) ? value * Math.PI : value; });
    if (v.psi === undefined) { const m = t.match(/(?:psi|ψ|phase)\s*(?:=|:|is|of)?\s*(?:pi|π)(?:\s*\/\s*(\d+))?/); if (m) v.psi = Math.PI / Number(m[1] || 1); }
    get('eps', 'epsilon|eps|ε'); get('e', 'epsilon|eps|ε|ϵ|reduced energy');
    const energy = t.match(/(\d+(?:\.\d+)?)\s*(mev|uev|ev)\b/), time = t.match(/(\d+(?:\.\d+)?)\s*(fs|ps|ns)\b/), narrow = t.match(/\b(?:width|linewidth|fwhm|wide)\s*(?:=|:|is|of)?\s*(\d+(?:\.\d+)?)\s*nm\b/) || t.match(/(\d+(?:\.\d+)?)\s*nm (?:wide|width|linewidth|fwhm)\b/);
    if (energy) v.energy = eV(Number(energy[1]), energy[2]);
    if (time) v.time = Number(time[1]) * { fs: 1, ps: 1e3, ns: 1e6 }[time[2]];
    if (narrow) v.narrow = Number(narrow[1]);
    const waves = G.wavesIn(narrow ? t.replace(narrow[0], ' ') : t); if (waves.length) v.wave = waves[0];
    return v;
  }
  const enough = (id, v) => ofNumbers[id]?.need.every((n) => n.split('|').some((k) => v[k] !== undefined));
  const sane = (id, v) => !(['gamma', 'gamma1', 'gamma2', 'alpha', 'energy', 'time', 'narrow'].some((k) => v[k] !== undefined && !(v[k] > 0)) || (id === 'leaky' && v.q !== undefined && !(v.q > 0)) || (id === 'small' && v.alpha > 50));

  // last: the card Nu showed in one of the last turns. fresh: it was in the very last one.
  function read(input, help) {
    let t = input.replace(/[–—]/g, '-');
    if (/^(?:which|what|how many|list|show)(?: me)?(?: all)?(?: the| your| of your)? (?:equations?|formulas?|equation cards?|cards)(?: (?:do|can|are|that) .*)?$|\bequations? (?:do )?you know\b/.test(t)) return { card: 'all', part: 'what' };
    if (/\b(?:thesis|theses|phd|msc|diogos?|paper|papers|article|he|his|coatings?|mirrors?|metasurfaces?|find|which (?:\w+ )?(?:sphere|particle|material|radius|size))\b/.test(t)) return null;
    const named = which(t), id = named || help.last;
    if (!id) return null;
    const v = numbers(t), words = t.split(' ').length;
    const it = /\b(?:it|this|that|the (?:condition|equation|formula|rule))\b/.test(t);
    const when = /\b(?:fails?|breaks?|break down|valid|limits?|limitations?|assum\w*|fine print|stop working)\b/.test(t) || /^(?:and )?(?:when|where) (?:does|is|do|can|will) .*\b(?:work|hold|true|apply|wrong)\b/.test(t);
    const exact = help.materials(t).length > 0 || /\b(?:this|that|the|my) (?:sphere|particle|one)\b|\d\s*(?:nm|um|ev)\b|\bhere\b/.test(t);
    const again = help.fresh && !named && CARDS[id].sphere && words <= 8 && /^(?:and|what about|how about|for|in|at)\b/.test(t) && (help.materials(t).length > 0 || /\b(?:air|water|silica)$/.test(t) || /\d\s*nm\b/.test(t));
    if (again) t = t.replace(/^(?:and|what about|how about)\b/, ' ').trim().replace(/\b(?:for |in )?(air|water|silica)$/, 'in $1');
    const test = again || ((exact || it || EQ.test(t)) && /\b(?:hold|holds|check|test|try|calculate|compute|apply|applies|satisf\w*|work|works|fulfil\w*|have|has)\b/.test(t) || (exact && /\b(?:for|with|at|of|in)\b/.test(t))) && !/\b(?:peaks?|dips?|spectrum|draw|build|make)\b|^how do(?:es)? (?!it\b|this\b|that\b).*\bwork$/.test(t);

    if (named || again || (it && words <= 14) || enough(id, v)) {
      if (enough(id, v) && (named || !/\b(?:nm|um)\b/.test(t) || id === 'leaky')) return sane(id, v) ? { card: id, check: { card: id, values: v } } : { problem: 'eqRange' };
      if (CARDS[id].sphere && test && !(when && !/\bfor\b/.test(t))) {
        if (/\b(?:cylinder|pillar|post|dis[ck]|(?:nano)?wire|rod|box|cube|cone|ellipsoid|ring|prism|array|film|slab|layer)s?\b/.test(t)) return { problem: 'goalSphere' };
        const sphere = whichSphere(t, help, id, again);
        if (sphere?.problem === 'eqSphere' && !EQ.test(t) && !it) return null;      // "kerker effect in gold" is a general question
        if (sphere?.problem) return sphere;
        if (sphere) return { card: id, check: { card: id, sphere } };
        if (/\bfor (?:it|this|that)\b|\b(?:this|the|that) (?:sphere|particle|one)\b/.test(t)) return { problem: 'eqSphere', card: id };
      }
    }
    if (named) {
      if (when) return { card: id, part: 'when' };
      if (EQ.test(t) || /\b(?:friedrich|wintgen)\b|\bfabry[- ]?perot\b|^(?:how|what|explain)\b.*\b(?:zero|no) (?:light )?(?:back|forward|ahead)/.test(t)) return { card: id, part: 'what' };
      return null;      // "what is an anapole?" is for nu-knowledge.js
    }
    if (words > 9) return null;
    const letter = help.fresh && t.match(/^(?:and )?what (?:is|are|does|do) (?:the )?(?:symbol |letter )?([a-z]+\d?)(?: (?:mean|stand for|here))?$/)?.[1];
    if (letter && rowsOf(id, letter).length) return { card: id, part: `symbol ${letter}` };
    if (when && (it || words <= 3 || (help.fresh && /^(?:what|which) (?:are|is) (?:the|its) \w+$/.test(t)))) return { card: id, part: 'when' };
    if (/\b(?:symbols?|letters?|variables?|units?)\b/.test(t) || /^(?:(?:show|say|repeat|see) (?:me )?)?(?:the |that |its )?(?:equation|formula|card)(?: again)?$/.test(t)) return { card: id, part: 'what' };
    if (help.fresh && /^(?:the )?(?:sources?|proof|prove it|says who|really|which page|what page|who (?:wrote|says|said|found) (?:it|this|that)|where is (?:it|this|that) from|are you sure|you sure|is (?:it|this|that) (?:true|right|correct))$/.test(t)) return { card: id, part: 'source' };
    if (help.fresh && /^(?:check|try|test|calculate|compute)(?: (?:it|this|that))?$/.test(t)) return { problem: CARDS[id].sphere ? 'eqSphere' : 'eqNumbers', card: id };
    return null;
  }
  function whichSphere(t, help, id, again) {
    const list = help.materials(t), s = {};
    if (!list.length && help.strange(t)) return { problem: 'goalMaterial' };
    if (list.length > 1) return null;
    if (!list.length && !help.shown) return null;
    const size = t.match(/\b(radius|diameter|r|d)\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(nm|um)?/) || (() => { const m = t.match(/(\d+(?:\.\d+)?)\s*(nm|um)\s*(?:in )?(radius|diameter)/); return m && [m[0], m[3], m[1], m[2]]; })();
    const loose = !size && G.looseSize(t.replace(/\b(?:at|near|around) \d+(?:\.\d+)?\s*(?:nm|um)\b/g, ' '));
    if (loose) return { problem: 'whichSize', size: loose };
    if (size) t = t.replace(size[0], ' ');
    const waves = G.wavesIn(t);
    if (waves.length) s.wave = waves[0];
    s.block = list.length ? help.block(list[0]) : help.shown.material;
    s.medium = t.match(/\bin (air|water|silica)\b/)?.[1] || (list.length ? 'air' : help.shown.medium);
    s.radius = size ? Math.round(Number(size[2]) * (size[3] === 'um' ? 1000 : 1) / (/^d/.test(size[1]) ? 2 : 1)) : list.length && !again ? undefined : help.shown?.radius;
    if (id === 'size' && !s.radius && s.wave) return s;
    if (!s.radius) return { problem: 'eqSphere', card: id };
    return s.radius >= 5 && s.radius <= 300 ? s : { problem: 'whySize' };
  }

  // A button under a short answer of nu-knowledge.js: "what is an anapole?" -> "The equation".
  const offer = (t) => { const id = which(t.replace(/\bbics?\b|\bbound states?\b/, '$& equation').replace(/\bq[- ]?factor\b|\bquality factor\b/, '$& equation')); return id && { label: 'The equation', say: CARDS[id].ask, equation: id }; };
  const example = (id) => (CARDS[id].sphere ? `${CARDS[id].ask} for a silicon sphere, radius 100 nm`.replace(/^The /, '') : CARDS[id].try);
  window.NuEquations = { read, tell, calculate, offer, example, CARDS, ORDER, set here(f) { sphereHere = f; } };
})();
