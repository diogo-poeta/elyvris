/*
 * Small sculptures that Nu can build in the Studio: "build a castle", "write HELLO".
 * NuBuild.make(name, newShape) returns a list of shapes, in nanometres, standing on z = 0.
 * They are for fun: nobody has calculated what light does with them.
 */
(() => {
  'use strict';
  const WHITE = '#f2eee5', VIOLET = '#a38cd9', AMBER = '#efb653', GREEN = '#5fbf7f', RED = '#e5484d';
  // Letters of 3 × 5 blocks. Each digit is one row: 4 = left, 2 = middle, 1 = right, added up.
  const LETTERS = { a: '25755', b: '65656', c: '34443', d: '65556', e: '74647', f: '74644', g: '34553', h: '55755', i: '72227', j: '11152', k: '55655', l: '44447', m: '57755', n: '65555', o: '25552', p: '65644', q: '25563', r: '65655', s: '34216', t: '72222', u: '55557', v: '55552', w: '55775', x: '55255', y: '55222', z: '71247', 0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34652', 7: '71222', 8: '25252', 9: '25316' };

  function make(name, newShape, word = '') {
    const list = [], turn = (i, n) => (2 * Math.PI * i) / n;
    const add = (type, material, values, bottom) => { const s = { ...newShape(type, material), ...values }; if (bottom !== undefined) s.z = bottom + (type === 'sphere' ? s.radius : (s.sz || s.height) / 2); list.push(s); return s; };
    const box = (sx, sy, sz, x, y, bottom, material = 'sio2', tint) => add('box', material, { sx, sy, sz, x, y, tint }, bottom);
    const rod = (radius, height, x, y, bottom, material = 'tio2', tint) => add('cylinder', material, { radius, height, x, y, tint }, bottom);
    const cone = (radius, radius2, height, x, y, bottom, material = 'tio2', tint) => add('cone', material, { radius, radius2, height, x, y, tint }, bottom);
    const ball = (radius, x, y, bottom, material = 'au', tint) => add('sphere', material, { radius, x, y, tint }, bottom);

    const RECIPES = {
      nu() {      // three layers and an antenna
        [[0, WHITE], [80, VIOLET], [160, WHITE]].forEach(([z, tint]) => add('prism', 'tio2', { sides: 6, radius: 150, height: 65, tint }, z));
        rod(6, 90, 0, 0, 225, 'au', AMBER); ball(20, 0, 0, 315, 'au', AMBER);
      },
      tower() { [200, 160, 120, 80].forEach((w, i) => box(w, w, 150, 0, 0, i * 150, i % 2 ? 'tio2' : 'sio2')); cone(35, 0, 120, 0, 0, 600, 'au'); },
      pyramid() { for (let i = 0; i < 6; i++) box(600 - i * 100, 600 - i * 100, 60, 0, 0, i * 60, 'au'); },
      house() { box(400, 300, 220, 0, 0, 0, 'sio2'); add('prism', 'tio2', { sides: 4, radius: 300, height: 25, tint: RED }, 220); cone(230, 0, 160, 0, 0, 245, 'tio2', RED); box(70, 12, 120, 0, -156, 0, 'si'); box(50, 50, 130, 120, 60, 245, 'si'); },
      castle() { box(500, 500, 180, 0, 0, 0, 'sio2'); for (const [x, y] of [[-250, -250], [250, -250], [250, 250], [-250, 250]]) { rod(70, 320, x, y, 0, 'sio2'); cone(90, 0, 130, x, y, 320, 'tio2', VIOLET); } box(110, 20, 120, 0, -260, 0, 'si'); },
      tree() { rod(25, 120, 0, 0, 0, 'si'); [[150, 160, 120], [115, 140, 220], [80, 130, 310]].forEach(([r, h, z]) => cone(r, 0, h, 0, 0, z, 'tio2', GREEN)); ball(18, 0, 0, 436, 'au', AMBER); },
      smiley() { rod(300, 40, 0, 0, 0, 'au', AMBER); for (const x of [-100, 100]) rod(35, 40, x, 100, 40, 'si'); for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.15 + (0.7 * i) / 8); rod(20, 40, 180 * Math.cos(a), 180 * Math.sin(a) + 20, 40, 'si'); } },
      heart() { for (let i = 0; i < 28; i++) { const a = turn(i, 28); rod(28, 200, 22 * 16 * Math.sin(a) ** 3, 22 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), 0, 'tio2', RED); } },
      flower() { rod(70, 140, 0, 0, 0, 'au', AMBER); for (let i = 0; i < 6; i++) rod(85, 90, 170 * Math.cos(turn(i, 6)), 170 * Math.sin(turn(i, 6)), 0, 'tio2', VIOLET); },
      planet() { ball(120, 0, 0, 0, 'tio2', AMBER); add('ring', 'sio2', { radius: 230, width: 60, height: 12, z: 120, tint: VIOLET }); },
      water() { ball(150, 0, 0, 0, 'tio2', RED); for (const side of [-1, 1]) { const a = (side * 52.25 * Math.PI) / 180; add('sphere', 'sio2', { radius: 95, x: 240 * Math.sin(a), y: -240 * Math.cos(a), z: 150, tint: WHITE }); } },      // H₂O: 104.5° between the two
      spiral() { for (let i = 1; i <= 60; i++) { const a = i * 2.39996, r = 75 * Math.sqrt(i); rod(30, 200, r * Math.cos(a), r * Math.sin(a), 0, 'tio2'); } },      // the golden angle, 137.5°
      bullseye() { rod(60, 80, 0, 0, 0, 'au'); for (let i = 1; i <= 4; i++) add('ring', 'au', { radius: 60 + i * 130, width: 65, height: 80 }, 0); },
      motheye() { for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) cone(95, 15, 300, (i - 2.5) * 200, (j - 2.5) * 200, 0, 'sio2'); },
      dimer() { for (const side of [-1, 1]) ball(50, side * 55, 0, 0, 'au'); },
      snail() { for (let i = 0; i < 24; i++) { const a = i * 0.42, r = 60 + i * 14; rod(14 + i * 1.6, 60 + i * 6, r * Math.cos(a), r * Math.sin(a), 0, 'tio2', VIOLET); } },
      orange() { ball(150, 0, 0, 0, 'tio2', '#f28c28'); rod(8, 30, 0, 0, 295, 'si', '#8a5a3b'); add('ellipsoid', 'tio2', { sx: 90, sy: 40, sz: 12, x: 45, tint: GREEN }, 312); },
      apple() { ball(150, 0, 0, 0, 'tio2', GREEN); rod(8, 60, 0, 0, 290, 'si', '#8a5a3b'); },
      lemon() { add('ellipsoid', 'tio2', { sx: 340, sy: 220, sz: 220, tint: '#f5d547' }, 0); },
      donut() { add('ring', 'tio2', { radius: 200, width: 120, height: 90, tint: '#8a5a3b' }, 0); add('ring', 'sio2', { radius: 190, width: 100, height: 25, tint: '#f27eb2' }, 90); },
      carrot() { cone(20, 80, 420, 0, 0, 0, 'tio2', '#f28c28'); for (const x of [-30, 0, 30]) rod(10, 110, x, 0, 420, 'tio2', GREEN); },
      snowman() { ball(180, 0, 0, 0, 'sio2', WHITE); ball(130, 0, 0, 320, 'sio2', WHITE); ball(90, 0, 0, 545, 'sio2', WHITE); add('sphere', 'tio2', { radius: 16, x: 0, y: -92, tint: '#f28c28' }, 620); for (const x of [-32, 32]) add('sphere', 'si', { radius: 11, x, y: -78, tint: '#23262e' }, 660); },
      icecream() { cone(12, 110, 330, 0, 0, 0, 'tio2', '#c98d55'); ball(125, 0, 0, 290, 'sio2', '#f27eb2'); ball(22, 0, 0, 535, 'au', RED); },
      rocket() { rod(80, 420, 0, 0, 70, 'sio2', WHITE); cone(80, 0, 170, 0, 0, 490, 'tio2', RED); for (const [x, y] of [[-95, 0], [95, 0], [0, -95], [0, 95]]) cone(35, 10, 150, x, y, 70, 'tio2', RED); cone(20, 65, 70, 0, 0, 0, 'au', AMBER); },
      trafficlight() { rod(20, 260, 0, 0, 0, 'si', '#8f96a3'); box(140, 90, 380, 0, 0, 260, 'si', '#23262e'); [[GREEN, 280], ['#f5d547', 395], [RED, 510]].forEach(([tint, z]) => add('sphere', 'tio2', { radius: 48, y: -45, tint }, z)); },
      mushroom() { cone(70, 50, 200, 0, 0, 0, 'sio2', WHITE); cone(190, 60, 130, 0, 0, 200, 'tio2', RED); for (const [x, y] of [[0, -125], [108, 62], [-108, 62]]) add('sphere', 'sio2', { radius: 22, x, y, z: 270, tint: WHITE }); },
      word() {
        const letters = [...word.toLowerCase()].filter((c) => LETTERS[c] || c === ' '), across = letters.length * 4 - 1;
        letters.forEach((c, k) => [...(LETTERS[c] || '')].forEach((bits, row) => { for (let i = 0; i < 3; i++) if (Number(bits) & (4 >> i)) box(90, 90, 120, (k * 4 + i - across / 2 + 0.5) * 100, (2 - row) * 100, 0, 'tio2'); }));
      },
    };
    if (!Object.hasOwn(RECIPES, name)) return [];
    RECIPES[name]();
    return list.map((s) => { if (!s.tint) delete s.tint; return s; });
  }

  // What people may call them.
  const NAMES = [
    ['nu', 'yourself|you|nu|a robot|robot|your (?:self|twin|friend)|a friend|mini you'], ['castle', 'castle|fortress'], ['tower', 'tower|skyscraper|building'], ['pyramid', 'pyramids?'],
    ['house', 'house|home|cabin'], ['tree', '(?:christmas |xmas )?tree'], ['smiley', 'smiley(?: face)?|smile|face|emoji'], ['heart', 'heart|love'], ['flower', 'flower|rose|daisy'],
    ['planet', 'saturn|planet'], ['water', 'water molecule|h2o|molecule'], ['spiral', 'spiral|sunflower|galaxy'], ['bullseye', 'bull ?s ?eye|target|concentric rings'], ['motheye', 'moth ?-?eyes?'],
    ['dimer', 'dimer|two spheres (?:with )?(?:a )?gap'], ['snail', 'snail|shell'],
    ['orange', 'orange'], ['apple', 'apple'], ['lemon', 'lemon'], ['donut', 'dou?gh?nut|donut'], ['carrot', 'carrot'], ['snowman', 'snow ?man|snow ?person'], ['icecream', 'ice ?-?cream(?: cone)?'], ['rocket', 'rocket|space ?ship'], ['trafficlight', 'traffic ?lights?'], ['mushroom', 'mushroom'],
  ];
  const find = (text) => NAMES.find(([, words]) => new RegExp(`^(?:a |an |the |some |me |us |tiny |small |little |nano ?-?|big )*(?:${words})$`).test(text))?.[0];
  const surprise = () => ['nu', 'castle', 'pyramid', 'tree', 'smiley', 'heart', 'flower', 'planet', 'spiral', 'water', 'snail', 'donut', 'snowman', 'icecream', 'rocket', 'mushroom'][Math.floor(Math.random() * 16)];

  window.NuBuild = { make, find, surprise, longest: 9, names: NAMES.map(([name]) => name) };
})();
