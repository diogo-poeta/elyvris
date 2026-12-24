/*
 * The eyes of Nu: what it sees in the Studio, and what it says about it.
 *
 * Nu does not look at the picture. It reads the list of shapes (type, size, colour,
 * material, place), so it cannot see something that is not there.
 *
 * A comment has up to two parts:
 *   say    a joke about the look. Edit the lines in JOKES, SHAPES, MADE and STUFF below.
 *   line   a fact. For one sphere it is calculated here with Mie theory, by the same code
 *          and from the same optical constants as the Atlas. It is never invented.
 *
 *   NuEyes.colourIn('a light blue box')      { name: 'light blue', hex: '#a3bfed' } or null
 *   NuEyes.strip('a light blue box')         'a box'
 *   await NuEyes.see(shapes, { index, why }) { say, line, chips }
 */
(() => {
  'use strict';

  // ------------------------------------------------------------------ Colours
  const PAINT = {
    red: '#e5484d', orange: '#f28c28', yellow: '#f5d547', green: '#5fbf7f', turquoise: '#3fc1c0', blue: '#4f83e0', purple: '#8e5bd0',
    pink: '#f27eb2', brown: '#8a5a3b', white: '#f2eee5', grey: '#8f96a3', black: '#23262e', golden: '#e0a83c',
  };
  const ALSO = {
    gray: 'grey', cyan: 'turquoise', teal: 'turquoise', aqua: 'turquoise', violet: 'purple', lilac: 'purple', lavender: 'purple', magenta: 'pink',
    crimson: 'red', scarlet: 'red', navy: 'dark blue', beige: 'light brown', maroon: 'dark red',
  };
  // "gold" and "silver" are materials. They are colours only in "gold colour".
  const METALLIC = 'gold(?:en)?(?=[ -]?colou?r)|silver(?=[ -]?colou?r)', HEX = '#[0-9a-f]{6}(?![0-9a-f])';
  const NAMES = `(?:${[...Object.keys(PAINT).filter((n) => n !== 'golden'), ...Object.keys(ALSO)].join('|')}|${METALLIC})(?![a-z])`;
  const HOW = '(?:(?:nice|very|really|light|dark|bright|pale|deep|neon|hot|baby)\\s+)*', ONE = `(?<![a-z])${HOW}${NAMES}|${HEX}`;
  const FIND = new RegExp(ONE), COLOURED = '(?:\\s*-?\\s*colou?r(?:ed)?)';

  const mix = (hex, other, part) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + parseInt(other.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('');
  function named(words) {
    if (words[0] === '#') return { name: nameOf(words), hex: words };
    const said = words.split(/\s+/).at(-1), base = said.startsWith('gold') ? 'golden' : said === 'silver' ? 'light grey' : ALSO[said] || said;
    const full = `${words.replace(/\S+$/, '')} ${base}`, colour = base.split(' ').at(-1), light = /\b(light|pale|baby)\b/.test(full), dark = /\b(dark|deep)\b/.test(full);
    return { name: (light ? 'light ' : dark ? 'dark ' : '') + colour, hex: light ? mix(PAINT[colour], '#ffffff', 0.45) : dark ? mix(PAINT[colour], '#000000', 0.4) : PAINT[colour] };
  }
  const colourIn = (text) => { const m = String(text).match(FIND); return m ? named(m[0].trim()) : null; };
  const strip = (text) => String(text)
    .replace(new RegExp(`(?:(?<![a-z])(?:in|with|of|using)\\s+(?:an?\\s+|the\\s+)?)?(?:${ONE})${COLOURED}(?![a-z])`, 'g'), ' ')
    .replace(new RegExp(`(?<![a-z])colou?r(?:ed)?\\s*(?:is|=|:|in|to|of)?\\s*(?:${ONE})`, 'g'), ' ')
    .replace(new RegExp(`(?<![a-z])in\\s+(?:${ONE})`, 'g'), ' ').replace(new RegExp(ONE, 'g'), ' ').replace(/\s+/g, ' ').trim();

  // The nearest name for any colour, from its hue, saturation and lightness.
  function nameOf(hex) {
    const known = Object.keys(PAINT).find((n) => PAINT[n] === hex);
    if (known) return known;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), most = Math.max(r, g, b), least = Math.min(r, g, b), d = most - least, l = (most + least) / 2;
    if (l < 0.13) return 'black';
    if (l > 0.93) return 'white';
    if (d < 0.1) return l > 0.8 ? 'white' : 'grey';
    const h = 60 * (most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4);
    if (h >= 12 && h < 45 && l < 0.42) return 'brown';
    return h < 12 || h >= 345 ? (l > 0.72 ? 'pink' : 'red') : h < 42 ? 'orange' : h < 68 ? 'yellow' : h < 160 ? 'green' : h < 195 ? 'turquoise' : h < 252 ? 'blue' : h < 295 ? 'purple' : 'pink';
  }
  const rainbow = (n) => { const list = ['red', 'orange', 'yellow', 'green', 'blue', 'purple']; return Array.from({ length: n }, (x, i) => PAINT[list[n > 6 ? Math.floor((i * 6) / n) : i]]); };
  const other = (now) => { const list = ['red', 'orange', 'yellow', 'green', 'turquoise', 'blue', 'purple', 'pink'].filter((n) => PAINT[n] !== now), name = list[Math.floor(Math.random() * list.length)]; return { name, hex: PAINT[name] }; };

  // ------------------------------------------------------------------ What Nu says. Small letters, short, never mean.
  // A colour together with a shape.
  const JOKES = {
    'orange sphere': ['looks like an orange.', 'an orange. vitamin c, zero calories, zero size.', 'smallest basketball ever. nba’s not callin’.', 'i wanna peel it.'],
    'green sphere': ["i see an apple. u don't?", 'a pea. finally, one a princess can’t feel.', 'that’s a lime. or a very calm planet.', 'green grape. don’t eat the lab.'],
    'red sphere': ['a tomato. fruit, technically. don’t start.', 'cherry. where’s the cake?', 'clown nose, nano edition.', 'looks like mars if u squint. i’m always squintin’.'],
    'yellow sphere': ['a lemon. sour lil thing.', 'tiny sun. don’t stare at it.', 'tennis ball. for ants. no, smaller.', 'egg yolk. breakfast’s served.'],
    'blue sphere': ['a blueberry. respect.', 'earth, before continents.', 'a marble. i lost mine years ago.', 'looks cold. u ok lil guy?'],
    'turquoise sphere': ['bubble. nobody move.', 'looks like neptune on holiday.', 'a very fancy marble.'],
    'purple sphere': ['one grape. where’s the rest?', 'my colour. u got taste.', 'a plum. or a wizard’s ball.'],
    'pink sphere': ['bubble gum. do not chew.', 'cotton candy planet. i’d live there.', 'aww. it’s blushin’.'],
    'brown sphere': ['chocolate truffle. tell me it’s a truffle.', 'a meatball. bold choice.', 'coconut. nano-coconut.'],
    'white sphere': ['snowball. don’t u dare throw it.', 'golf ball. good luck findin’ it.', 'the moon, but shy.'],
    'grey sphere': ['a lil moon. one small step, literally.', 'ball bearing. very serious. very round.', 'a pebble with a phd.'],
    'black sphere': ['eight ball. ask it smth.', 'black hole, demo version.', 'bowling ball. nano-strike.'],
    'golden sphere': ['christmas ornament. where’s the tree?', 'shiny. a dragon wants to know ur location.', 'treasure. tiny, tiny treasure.'],
    'red box': ['a gift. for me?', 'one lonely brick. every wall starts somewhere.'],
    'yellow box': ['butter. or cheese. now i’m hungry.', 'a sponge. who lives in there?'],
    'brown box': ['a delivery. fragile, very nano.', 'chocolate bar. i’m not cryin’, u are.'],
    'white box': ['sugar cube. tea’s ready.', 'fridge. for one atom of milk.', 'tofu. no notes.'],
    'black box': ['a black box. every engineer just sighed.', 'mysterious. i respect it.'],
    'green box': ['a hedge. trimmed by a robot.', 'jelly. it’s wobblin’, i swear.'],
    'grey box': ['concrete. brutalism, but tiny.', 'a server. it’s judgin’ u.'],
    'blue box': ['ice cube. chill.', 'smells like a police box. bigger on the inside?'],
    'pink box': ['strawberry wafer. hands off.', 'an eraser. for small mistakes.'],
    'orange box': ['cheddar. extra sharp edges.', 'a brick with a tan.'],
    'golden box': ['gold bar. we’re rich. in nanodollars.', 'bank called. they want it back.'],
    'orange cylinder': ['carrot, pre-chopped.', 'cheese puff. scientifically.'],
    'green cylinder': ['cucumber. or a pipe. do i jump in?', 'a pickle. we’re in one.'],
    'red cylinder': ['soda can. shaken.', 'lipstick. bold.'],
    'white cylinder': ['a candle. make a wish.', 'marshmallow. bring fire.'],
    'brown cylinder': ['a log. lumberjack hours.', 'cinnamon stick. cozy.'],
    'yellow cylinder': ['corn. no comment.', 'wheel of cheese, if u lie it down.'],
    'black cylinder': ['hockey puck. or licorice. same taste.', 'a very small battery. or a very big secret.'],
    'orange cone': ['traffic cone. photons, slow down.', 'a carrot, balancin’. talented.'],
    'green cone': ['christmas tree. somebody get lights. i know a guy.', 'pine tree. smells like nothin’, looks great.'],
    'white cone': ['ghost with good posture.', 'snowy mountain. tiny skiers wanted.'],
    'purple cone': ['wizard hat. wizard not included.', 'party hat. where’s the party?'],
    'red cone': ['gnome hat. gnome’s underneath. probably.', 'rocket tip. who’s launchin’?'],
    'brown cone': ['ice cream cone, wrong way up. tragedy.', 'a volcano. sleepin’.'],
    'yellow cone': ['corn chip. nacho average cone.', 'sand castle, early stage.'],
    'pink ring': ['donut. with frosting. science is good.', 'pool float. for a dust mite.'],
    'brown ring': ['chocolate donut. i’m on break now.', 'bagel. no cream cheese, sadly.'],
    'white ring': ['one onion ring. where’s the burger?', 'mint. with a hole. u know the one.'],
    'golden ring': ['one ring. u gonna rule ’em all?', 'she said yes. to a waveguide.'],
    'black ring': ['a tyre. for a very small car.', 'vinyl. what’s playin’?'],
    'green ring': ['a wreath. festive.', 'cucumber, hollowed. chef’s busy.'],
    'blue ring': ['pool float. come on in, water’s nano.', 'sonic’s been here. no he hasn’t.'],
    'yellow prism': ['honeycomb. bees approve.', 'cheese wedge, geometry edition.'],
    'grey prism': ['a nut. the bolt’s on vacation.', 'pencil lead. draw me smth.'],
    'golden prism': ['fancy nut. for fancy bolts.', 'honeycomb, luxury flat.'],
    'white ellipsoid': ['an egg. it came first. settled.', 'a pebble that went to a good school.'],
    'yellow ellipsoid': ['a lemon. this time for real.', 'potato. in a good mood.'],
    'brown ellipsoid': ['potato. perfect. no notes.', 'almond. or a football, us version.'],
    'green ellipsoid': ['watermelon. save me a slice.', 'an olive. martini’s that way.', 'avocado. there goes the rent.'],
    'orange ellipsoid': ['a mango. ripe. don’t squeeze.', 'rugby ball at sunset.'],
    'red ellipsoid': ['a jelly bean. cherry. fight me.', 'chili, well fed.'],
  };
  // Any shape in this colour, and any colour of this shape.
  const COLOUR = {
    red: ['red. bold. it goes faster now.'], orange: ['orange. loud. i like it.'], yellow: ['yellow. my antenna’s jealous.'], green: ['green. very eco.'], blue: ['blue. classic. can’t go wrong.'], turquoise: ['turquoise. somebody’s been on holiday.'],
    purple: ['purple. that’s my colour. we match.'], pink: ['pink. iconic.'], brown: ['brown. earthy. brave.'], white: ['white. clean. nobody touch it.'], grey: ['grey. very lab.'], black: ['black. goes with everything.'], golden: ['golden. we fancy now.'],
  };
  const SHAPES = {
    sphere: ['round. very round. ten outta ten roundness.', 'a ball. no corners, no problems.', 'perfectly round. i envy that.'],
    cylinder: ['a pillar. standin’ there like it pays rent.', 'good posture on that one.', 'a pillar of the community.'],
    box: ['a box. honest work.', 'six sides, zero drama.', 'solid. boxy. dependable.'],
    cone: ['pointy. careful with that.', 'a cone. it’s got a point.'],
    ring: ['a ring. light’s gonna get dizzy.', 'a hole with stuff around it. deep.'],
    prism: ['corners! finally some attitude.', 'hey, that’s basically my head.'],
    ellipsoid: ['a ball that had a long day.', 'squished. in a good way.'],
  };
  // The material, when nobody painted it.
  const STUFF = {
    si: ['silicon. same stuff ur phone thinks with.', 'silicon. comfort material.'], au: ['gold. finally some jewellery.', 'gold. tiny flex.'], ag: ['silver. keep it away from bad air, it tarnishes.', 'silver. best plasmons in town.'],
    tio2: ['tio₂. it’s in white paint n sunscreen. u made it fancy.', 'tio₂. see-through n still bossy with light.'], sio2: ['silica. sand that got a job.', 'glass, basically. can’t see it, can’t skip it.'], bk7: ['n-bk7. proper lens glass. respect.'],
    al: ['aluminium. a soda can with ambitions.'], mgf2: ['mgf₂. lens coatings run on this stuff.'], si3n4: ['silicon nitride. tough lil ceramic.'], air: ['that’s… a hole. u built a hole. respect.'], ge: ['germanium. first transistor vibes.'], gap: ['gallium phosphide. now we’re gettin’ exotic.'],
  };
  // The sculptures from nu-build.js.
  const MADE = {
    castle: ['a castle. where’s the moat?', 'nice towers. one tiny dragon short.', 'rent in there must be nano.', 'castle’s done. who’s the king? …i’ll do it.'],
    tower: ['tall. for a germ.', 'elevator’s broken, obviously.'], pyramid: ['took egypt twenty years. took me a second. just sayin’.', 'no mummies. i checked.'],
    house: ['cute. where do the photons park?', 'cozy. no wifi.'], tree: ['christmas tree. presents go under. tiny ones.', 'needs a star. i volunteer.'], smiley: ['it’s smilin’ at me. i’m smilin’ back.', 'finally, somebody happy to see me.'],
    heart: ['aww. i got one too. it’s a capacitor.', 'love, now in tio₂.'], flower: ['doesn’t need water. perfect plant.', 'pretty. don’t sniff it.'], planet: ['saturn. put a ring on it, they said.', 'one small step for a photon.'],
    water: ['h₂o. stay hydrated.'], spiral: ['a sunflower does this too. no maths degree.', 'hypnotic. what was i sayin’?'], bullseye: ['bullseye. aim ur photons.'], motheye: ['moths wear this. no reflections, no paparazzi.'],
    dimer: ['two balls, one tiny gap. that’s where the party is.'], snail: ['slowest thing on this site. next to my jokes.', 'he’s doin’ his best.'], nu: ['handsome. who is that?', 'finally, good lookin’ company.'], word: ['nice font. very block.'],
    orange: ['an orange. leaf included. i’m thorough.', 'fresh. never frozen. never edible.'], apple: ['newton would sit under it.', 'an apple. keeps nobody away.'], lemon: ['sour. i can tell from here.'], donut: ['a donut. for a topologist, also a mug.', 'i call dibs.'], carrot: ['a carrot. good for the eyes. i need that.'],
    snowman: ['do you wanna… nah. too easy.', 'he won’t melt. silica. smart guy.'], icecream: ['one scoop. eat fast.', 'strawberry. don’t argue.'], rocket: ['t minus… whenever. it’s glass.', 'to the moon. well, up a bit.'], trafficlight: ['green means go. photons don’t stop anyway.'], mushroom: ['a mushroom. makes u bigger? don’t test it.'],
  };
  // Groups of shapes that look like something.
  const GROUPS = {
    eyes: ['two of ’em. now it’s starin’ at me.', 'eyes. it’s got eyes. say hi.'], snowman: ['snowman. somebody find a carrot.', 'three balls, stacked. i know that guy.'], saturn: ['that’s saturn. don’t even try to deny it.'],
    traffic: ['red, yellow, green. it’s a traffic light. photons still won’t stop.'], rocket: ['a rocket. or a very sharp pencil.', 'pointy hat on top. it’s a wizard now.'],
    array: ['look at ’em. all in line. an army.', 'neat rows. somebody likes order.', 'that’s a metasurface startin’ to happen.'], many: ['busy in here. i like it.', '{n} shapes. it’s a neighbourhood.', 'ur a collector.', 'city vibes. who’s the mayor?', 'they get along, i think.', 'nobody’s touchin’. very polite.'],
  };
  const EMPTY = ['i see nothin’. very peaceful.', 'empty. minimalism, or did we get robbed?', 'nothin’ there. gimme smth to look at.'];
  const PAINTED = { rainbow: ['all of ’em. at once. bold.', 'rainbow. newton’s cryin’ happy tears.'] };
  const FACT = {
    differs: ['plot twist: real {mat} this size scatters {c} the most.', 'but the real thing? strongest at {nm} nm. that’s {c}.', 'don’t trust the screen: a real one scatters {c} the most.', 'fun part: real {mat} this size likes {c} light best.'],
    same: ['n for once the screen’s right: it really scatters {c} the most.', 'n guess what: a real one likes {c} light best too.'],
  };
  const bigger = [      // [largest size in nm, lines]
    [12, ['dna is about 2 nm wide. ur almost in chemistry.']], [70, ['that’s smaller than a flu virus.', 'about {hair} of these fit across a hair.']], [140, ['about the size of a flu virus. cuter tho.', 'about {hair} of these fit across a hair.']],
    [900, ['about {hair} of these fit across a hair.', 'smaller than a bacterium. be gentle.']], [5000, ['that’s bacteria size. practically huge.', 'about {hair} of these fit across a hair.']], [60000, ['that’s cell size. u can see it in a normal microscope.']], [Infinity, ['that’s not nano anymore. that’s architecture.']],
  ];

  // Choose a line that was not said lately.
  const said = [];
  function pick(list, values = {}) {
    const fresh = list.filter((x) => !said.includes(x)), from = fresh.length ? fresh : list.filter((x) => x !== said.at(-1)), line = (from.length ? from : list)[Math.floor(Math.random() * (from.length || list.length))];
    said.push(line); if (said.length > 60) said.shift();
    return line.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
  }

  // ------------------------------------------------------------------ Looking
  const code = () => window.ElyvrisStudioCode;
  const stuff = (s) => (s.material === 'custom' ? String(s.customName || '').toLowerCase() : s.material);
  const colourOf = (s) => (!s.tint && s.material === 'au' ? 'golden' : nameOf(s.tint || code().materialColor(s)));
  const near = (a, b, by) => Math.abs(a - b) <= by;

  // A regular array: the same shape again and again, the same distance apart.
  function array(all) {
    if (all.length < 4) return null;
    const size = (s) => JSON.stringify([s.type, s.material, s.radius, s.radius2, s.height, s.width, s.sides, s.sx, s.sy, s.sz, s.z]);
    if (!all.every((s) => size(s) === size(all[0]))) return null;
    const steps = (k) => { const v = [...new Set(all.map((s) => Math.round(s[k] * 100) / 100))].sort((a, b) => a - b), step = v[1] - v[0]; return v.length < 2 ? { n: v.length, step: 0 } : v.every((x, i) => near(x, v[0] + i * step, 0.05)) ? { n: v.length, step } : null; };
    const x = steps('x'), y = steps('y');
    return x && y && x.n * y.n === all.length ? { period: Math.max(x.step, y.step), nx: x.n, ny: y.n } : null;
  }
  function group(all) {
    const balls = all.filter((s) => s.type === 'sphere'), colours = new Set(all.map(colourOf));
    if (all.length === 2 && balls.length === 2 && near(balls[0].radius, balls[1].radius, 0.5) && near(balls[0].z, balls[1].z, 1)) return 'eyes';
    if (balls.length === 3 && all.length <= 5) { const b = [...balls].sort((p, q) => p.z - q.z); if (b[0].radius > b[1].radius && b[1].radius > b[2].radius && b.every((s) => near(s.x, b[0].x, 5) && near(s.y, b[0].y, 5))) return 'snowman'; }
    if (all.length <= 6 && ['red', 'yellow', 'green'].every((c) => colours.has(c))) return 'traffic';
    if (all.length === 2) {
      const ring = all.find((s) => s.type === 'ring'), ball = balls[0], cone = all.find((s) => s.type === 'cone'), base = all.find((s) => s !== cone);
      if (ring && ball && ['x', 'y', 'z'].every((k) => near(ring[k], ball[k], ball.radius / 2))) return 'saturn';
      if (cone && base?.type === 'cylinder' && near(cone.x, base.x, 5) && near(cone.y, base.y, 5) && cone.z > base.z) return 'rocket';
    }
    return '';
  }

  const pattern = (all) => Boolean(array(all) || group(all));
  // "a golden sphere n two green boxes": what is there, the most frequent first.
  function list(all) {
    const kinds = new Map(), many = { box: 'boxes' };
    for (const s of all) { const key = `${colourOf(s)} ${s.type}`; kinds.set(key, (kinds.get(key) || 0) + 1); }
    const words = [...kinds].sort((a, b) => b[1] - a[1]).map(([key, n]) => { const [colour, type] = key.split(' '); return n === 1 ? `${/^[aeiou]/.test(colour) ? 'an' : 'a'} ${colour} ${type}` : `${['', '', 'two', 'three', 'four', 'five', 'six'][n] || n} ${colour} ${many[type] || type + 's'}`; });
    return words.length > 3 ? `${words.slice(0, 3).join(', ')} n more` : words.join(words.length === 2 ? ' n ' : ', ');
  }
  const apart = (all) => all.every((a, i) => all.slice(i + 1).every((b) => { const p = code().halfExtent(a), q = code().halfExtent(b); return ['x', 'y', 'z'].some((k, j) => Math.abs(a[k] - b[k]) > p[j] + q[j]); }));

  // ------------------------------------------------------------------ The calculated fact
  const ATLAS = { si: ['Si_Green2008', 'silicon'], tio2: ['TiO2_Jolivet2023', 'tio₂'], au: ['Au_JohnsonChristy1972', 'gold'], ag: ['Ag_JohnsonChristy1972', 'silver'], al: ['Al_Rakic1995', 'aluminium'], ge: ['Ge_AspnesStudna1983', 'germanium'], gap: ['GaP_AspnesStudna1983', 'gallium phosphide'] };
  const MODES = ['electric dipole', 'magnetic dipole', 'electric quadrupole', 'magnetic quadrupole'], VISIBLE = [380, 750];
  const lightName = (nm) => (nm <= 450 ? 'violet' : nm <= 485 ? 'blue' : nm <= 500 ? 'cyan' : nm <= 565 ? 'green' : nm <= 590 ? 'yellow' : nm <= 625 ? 'orange' : 'red');
  const files = {};
  let mie = null;
  // One sphere, alone in air, plane wave: where in visible light does it scatter most?
  async function scattering(material, radius) {
    const [id] = ATLAS[material];
    mie ||= import('./atlas-mie.js');
    files[id] ||= fetch(`atlas-data/${id}__air.json`).then((r) => { if (!r.ok) throw new Error('no data'); return r.json(); });
    const [{ mieCoefficients, efficiencies }, d] = await Promise.all([mie, files[id]]).catch((problem) => { mie = null; delete files[id]; throw problem; });
    const start = d.wavelength_nm.start, step = d.wavelength_nm.step;
    let best = null;
    for (let nm = VISIBLE[0]; nm <= VISIBLE[1]; nm++) {
      const i = Math.round((nm - start) / step);
      if (i < 0 || i >= d.n.length) continue;
      const e = efficiencies(mieCoefficients((2 * Math.PI * radius) / nm, [d.n[i], d.k[i]]));
      if (!best || e.Q_sca > best.sca) best = { nm, sca: e.Q_sca, abs: e.Q_abs, parts: [e.Q_sca_a[0], e.Q_sca_b[0], e.Q_sca_a[1] || 0, e.Q_sca_b[1] || 0] };
    }
    if (!best) throw new Error('no data');
    best.edge = best.nm === VISIBLE[0] ? 'violet' : best.nm === VISIBLE[1] ? 'red' : '';
    best.colour = best.edge || lightName(best.nm);
    const top = Math.max(...best.parts);
    best.mode = top > best.sca / 2 ? MODES[best.parts.indexOf(top)] : '';
    return best;
  }
  async function sphereFact(s) {
    if (s.type !== 'sphere' || !ATLAS[stuff(s)] || s.radius < 5 || s.radius > 300) return null;
    const best = await scattering(stuff(s), s.radius), mat = ATLAS[stuff(s)][1], r = Number(s.radius.toPrecision(4)), label = { tio2: 'TiO₂', gap: 'GaP' }[stuff(s)] || stuff(s)[0].toUpperCase() + stuff(s).slice(1);
    const where = best.edge ? `In visible light it scatters most at the ${best.edge} end` : `Its strongest scattering in visible light is at ${best.nm} nm (${best.colour})`;
    return {
      best, mat,
      line: `Calculated: one ${label} sphere, radius ${r} nm, alone in air. ${where}${best.mode && !best.edge ? `, mainly from the ${best.mode}` : ''}.${best.abs > best.sca ? ' It absorbs more of that light than it scatters.' : ''}`,
      tease: pick(FACT[colourOf(s) === best.colour ? 'same' : 'differs'].filter((x) => !best.edge || !x.includes('{nm}')), { mat, c: best.colour, nm: best.nm }),
      chips: Number.isInteger(s.radius) ? [{ label: 'Show its spectrum', say: `Show me the resonances of a ${{ tio2: 'TiO2' }[stuff(s)] || mat} sphere, radius ${s.radius} nm` }] : [],
    };
  }
  function groupFact(all, grid) {
    if (grid?.period) return `Period ${Number(grid.period.toPrecision(4))} nm: in a large array in air, light that arrives straight on makes no extra diffraction orders at wavelengths longer than that.`;
    if (all.length === 2 && all.every((s) => s.type === 'sphere' && ['au', 'ag', 'al'].includes(stuff(s)))) {
      const [a, b] = all, gap = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - a.radius - b.radius;
      if (gap > 0.5 && gap <= 20) return `The gap is ${Number(gap.toPrecision(2))} nm: light polarised across it makes a strong field there.`;
    }
    return '';
  }
  function scale(s) {
    const h = code().halfExtent(s).filter(Number.isFinite), size = 2 * Math.max(...h);
    if (!h.length || !(size > 0)) return '';
    const hair = 80000 / size, round = hair >= 10 ? Number(hair.toPrecision(2)) : Math.round(hair);      // a hair is about 80 µm thick
    return pick(bigger.find(([most]) => size <= most)[1], { hair: round.toLocaleString('en') });
  }

  function joke(s, painted) {
    const colour = colourOf(s), own = JOKES[`${colour} ${s.type}`] || [], more = [...(COLOUR[colour] || []), ...SHAPES[s.type]];
    if (!painted && !s.tint) return pick([...(STUFF[stuff(s)] || []), ...(own.length && s.material !== 'air' ? own.slice(0, 2) : []), ...SHAPES[s.type].slice(0, 1)]);
    const fresh = own.filter((x) => !said.includes(x));
    return pick(fresh.length ? fresh : more);
  }

  /*
   * Look at the design. why: 'made', 'changed', 'painted', 'asked' or 'colour'.
   * index: the shape that is meant (from 0), or undefined for the whole scene.
   */
  async function see(all, { index, why = 'asked', rainbow: many = false } = {}) {
    if (!all.length) return { say: pick(EMPTY) };
    const made = sculpture(all), alone = all.length === 1, one = all[index] || (alone ? all[0] : null);
    if (many) return { say: pick(PAINTED.rainbow) };
    if (!one) {
      const grid = array(all), kind = grid ? 'array' : group(all), n = all.length;
      const whole = made && MADE[made.name] && made.list.length === n;      // only the sculpture is there
      const lines = whole || (made && why !== 'asked' && made.list.at(-1) === n) ? MADE[made.name] : GROUPS[kind || 'many'].filter((x) => !x.includes('touchin') || apart(all));
      const seen = !whole && !kind && why === 'asked' ? `i see ${list(all)}. ` : '';
      return { say: seen + pick(lines, { n }), line: made ? '' : groupFact(all, grid) };
    }
    const fact = why === 'painted' ? null : await sphereFact(one).catch((problem) => { console.warn('Nu, eyes:', problem.message); return null; });
    if (why === 'colour') {
      const start = one.tint ? `${colourOf(one)}. that’s only paint tho.` : `${colourOf(one)}. that’s just how the studio draws it.`;
      return { say: `${start} ${fact?.tease || ''}`.trim(), line: fact?.line, chips: fact?.chips };
    }
    const first = why === 'changed' ? '' : joke(one, why === 'painted'), then = why === 'painted' ? '' : fact?.tease || (why === 'asked' && Math.random() < 0.6 ? '' : scale(one));
    return { say: `${first} ${then}`.trim(), line: fact?.line, chips: fact?.chips };
  }

  // The last sculpture, so that "make it pink" and "what do u think?" mean all of it.
  let last = null;
  const types = (list) => list.map((s) => s.type).join();
  const remember = (name, all, count, selected) => { last = { name, start: all.length - count, count, total: all.length, selected, types: types(all.slice(-count)) }; };
  // Still there? Then { name, list } with the places of its shapes, counted from 1. "now" = nothing else was chosen since.
  function sculpture(all, selected) {
    if (!last || types(all.slice(last.start, last.start + last.count)) !== last.types || !last.types) return null;
    return { name: last.name, list: Array.from({ length: last.count }, (x, i) => last.start + i + 1), now: all.length === last.total && selected === last.selected };
  }

  window.NuEyes = { colourIn, strip, nameOf, colourOf, rainbow, other, see, pattern, remember, sculpture, scattering };
})();
