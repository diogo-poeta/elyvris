// The Grid world: a place members enter, as figures of light, to meet and to find their work.
// An endless ruled plane under an amber horizon; the Elyvris beacon at the centre; four districts
// (Reports, Simulations, Data, Notes) where each of your entries stands as a monolith; the Coating
// lab to the north, where its three agents work. Other members appear live (grid-presence.js).
// Your entries are private: only you see your own monoliths. Others see only your figure.
import * as THREE from './vendor/three-grid.min.js';
import { connect } from './grid-presence.js';

const KINDS = [
  { key: 'report', label: 'Reports', colour: '#EFB653', angle: Math.PI * 0.25 },
  { key: 'simulation', label: 'Simulations', colour: '#A38CD9', angle: Math.PI * 0.75 },
  { key: 'data', label: 'Data', colour: '#ECE7DC', angle: Math.PI * 1.25 },
  { key: 'note', label: 'Notes', colour: '#C9B6F0', angle: Math.PI * 1.75 }
];
const DISTRICT_R = 52;          // distance of a district from the centre
const LAB = new THREE.Vector3(0, 0, -64);
const WORLD_R = 240;            // how far you can walk
const HEAR_R = 30;              // you hear people within this distance
const WALK = 4.2, RUN = 8.5;
// Member hues run from amber, through warm white, to violet.
const HUES = ['#EFB653', '#F4CF86', '#ECE7DC', '#D2C2F2', '#A38CD9', '#8F86EE'];

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

function hueColour(h) {
  const f = Math.max(0, Math.min(0.999, h)) * (HUES.length - 1), i = Math.floor(f);
  return new THREE.Color(HUES[i]).lerp(new THREE.Color(HUES[i + 1]), f - i);
}
function hashHue(id) {
  let h = 2166136261;
  for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const additive = (colour, opacity) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
// A glow that fades towards its own edges, so a figure reads as light even where there is no bloom.
const softGlow = (colour, strength) => new THREE.ShaderMaterial({
  uniforms: { colour: { value: new THREE.Color(colour) }, strength: { value: strength } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 colour; uniform float strength; varying vec3 vN; varying vec3 vV; void main() { float f = pow(max(dot(normalize(vN), normalize(vV)), 0.0), 2.2); gl_FragColor = vec4(colour * f * strength, 1.0); }',
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
});

export function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (_) { return false; }
}

// ---------------------------------------------------------------------------------------------
// The ground: a ruled plane, brighter in a pool of light around you, fading into the dark.
function makeGround() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uPlayer: { value: new THREE.Vector2() },
      uMinor: { value: new THREE.Color('#3B3466') },
      uMajor: { value: new THREE.Color('#6A4D95') },
      uPool: { value: new THREE.Color('#EFB653') },
      uFog: { value: new THREE.Color('#06080C') }
    },
    vertexShader: `varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec2 uPlayer; uniform vec3 uMinor, uMajor, uPool, uFog; varying vec3 vW;
      float rule(vec2 p, float s, float w) {
        vec2 g = abs(fract(p / s - 0.5) - 0.5) * s;
        vec2 d = fwidth(p) * w;
        vec2 l = 1.0 - smoothstep(vec2(0.0), d, g);
        return max(l.x, l.y);
      }
      void main() {
        vec2 p = vW.xz;
        float cam = length(vW - cameraPosition);
        float near = smoothstep(260.0, 20.0, cam);
        float minor = rule(p, 2.0, 1.0) * smoothstep(90.0, 10.0, cam);
        float major = rule(p, 10.0, 1.5) * near;
        float d = length(p - uPlayer);
        float pool = exp(-d * d / 40.0);
        vec3 c = vec3(0.010, 0.013, 0.020);
        c += uMinor * minor * 0.32 + uMajor * major * 0.62;
        c += uPool * pool * (0.025 + (minor + major) * 0.4);
        float fog = 1.0 - exp(-pow(cam * 0.0065, 2.0));
        c = mix(c, uFog, clamp(fog, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, mat };
}

// The horizon: a band of amber light low in the sky, violet above it, then night.
function makeSky() {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(700, 700, 260, 64, 1, true), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uLow: { value: new THREE.Color('#EFB653') }, uMid: { value: new THREE.Color('#4B3A78') }, uTop: { value: new THREE.Color('#05070B') } },
    vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uLow, uMid, uTop; varying float vY;
      void main() {
        float glow = exp(-pow((vY - 0.03) / 0.035, 2.0));
        vec3 c = mix(uMid * 0.55, uTop, smoothstep(0.02, 0.55, vY));
        c += uLow * glow * 0.85;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  band.position.y = 118;
  g.add(band);
  // Two distant ridges drawn in light, like contour lines.
  for (const [r, amp, op] of [[520, 26, 0.38], [610, 40, 0.2]]) {
    const pts = [];
    for (let i = 0; i <= 360; i++) {
      const a = i / 360 * Math.PI * 2;
      const h = amp * (0.35 + 0.4 * Math.sin(a * 3 + r) ** 2 + 0.25 * Math.sin(a * 11 + r * 0.3) ** 2) * (0.6 + 0.4 * Math.sin(a * 2.0 + 1.3));
      pts.push(new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#8F7BD6', transparent: true, opacity: op })));
  }
  // A few stars.
  const n = 700, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.3;
    pos.set([Math.cos(a) * Math.cos(e) * 650, 40 + Math.sin(e) * 600, Math.sin(a) * Math.cos(e) * 650], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ECE7DC', size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false })));
  return g;
}

// A soft round spot of light, as a texture for flat glows on the ground.
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function groundGlow(tex, colour, size, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, color: colour, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02;
  return m;
}
function ring(radius, colour, opacity, width = 0.08) {
  const m = new THREE.Mesh(new THREE.RingGeometry(radius - width, radius, 128), additive(colour, opacity));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015;
  return m;
}
// Words written on the ground in light.
function groundText(text, colour, width = 14) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = colour; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '500 92px "Iowan Old Style", Palatino, Georgia, serif';
  x.fillText(text, 512, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 160 / 1024), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03;
  return m;
}
function beamSegment(a, b, colour, r, opacity) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10, 1, true), additive(colour, opacity));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

// The beacon at the centre: the three layers of the mark, crossed by a beam of light
// that unfolds into a spectrum across the plaza floor.
function makeBeacon(tex) {
  const g = new THREE.Group();
  g.add(ring(14, '#EFB653', 0.35, 0.06), ring(14.6, '#6A4D95', 0.25, 0.03));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 96), new THREE.MeshBasicMaterial({ color: '#0D1018', transparent: true, opacity: 0.6, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01;
  g.add(floor);
  const layers = new THREE.Group();
  const heights = [10.5, 8, 5.5], sizes = [6.4, 7.2, 6.0];
  heights.forEach((y, i) => {
    const strong = i === 1 ? 1 : 0.65;
    const geo = new THREE.BoxGeometry(sizes[i], 0.14, sizes[i]);
    const slab = new THREE.Mesh(geo, additive('#A38CD9', 0.07 * strong));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#B7A3EA', transparent: true, opacity: 0.8 * strong }));
    const layer = new THREE.Group(); layer.add(slab, edges);
    layer.position.y = y; layer.rotation.y = Math.PI / 4;
    layer.userData.base = y;
    layers.add(layer);
  });
  g.add(layers);
  // The beam bends a little in each layer.
  const pts = [new THREE.Vector3(-9, 140, 6), new THREE.Vector3(-0.9, 10.57, 0.6), new THREE.Vector3(-0.75, 10.43, 0.5),
    new THREE.Vector3(-0.35, 8.07, 0.23), new THREE.Vector3(-0.22, 7.93, 0.15), new THREE.Vector3(0.12, 5.57, -0.08),
    new THREE.Vector3(0.22, 5.43, -0.15), new THREE.Vector3(0.62, 0, -0.42)];
  for (let i = 1; i < pts.length; i++) {
    g.add(beamSegment(pts[i - 1], pts[i], '#FFD58A', 0.045, 0.95));
    g.add(beamSegment(pts[i - 1], pts[i], '#EFB653', 0.32, 0.07));
  }
  const foot = pts[pts.length - 1];
  const spot = groundGlow(tex, '#EFB653', 5, 0.9); spot.position.x = foot.x; spot.position.z = foot.z;
  g.add(spot);
  // The spectrum, fanned across the floor.
  const spectrum = ['#E2734B', '#EFB653', '#E8D27A', '#7CCFB0', '#79A9D8', '#A38CD9'];
  const fan = new THREE.Group();
  spectrum.forEach((col, k) => {
    const a = -0.42 + k * 0.17, len = 12.5;
    const geo = new THREE.PlaneGeometry(len, 0.07); geo.translate(len / 2, 0, 0);
    const colours = new Float32Array(geo.attributes.position.count * 3);
    const c = new THREE.Color(col);
    for (let v = 0; v < geo.attributes.position.count; v++) {
      const f = 1 - geo.attributes.position.getX(v) / len;
      colours.set([c.r * f, c.g * f, c.b * f], v * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = a; m.position.set(foot.x, 0.025, foot.z);
    fan.add(m);
  });
  g.add(fan);
  g.add(groundGlow(tex, '#6A4D95', 34, 0.18));
  return { group: g, layers, fan };
}

// A district: a ring of light, a gate facing the centre, its name on the ground.
function makeDistrict(kind, tex) {
  const g = new THREE.Group();
  const c = new THREE.Vector3(Math.cos(kind.angle) * DISTRICT_R, 0, Math.sin(kind.angle) * DISTRICT_R);
  g.position.copy(c);
  g.add(ring(12, kind.colour, 0.45, 0.06), groundGlow(tex, kind.colour, 26, 0.06));
  // The gate faces the centre.
  const gate = new THREE.Group();
  const mat = additive(kind.colour, 0.55);
  const post = new THREE.BoxGeometry(0.06, 5, 0.06), beam = new THREE.BoxGeometry(4.4, 0.06, 0.06);
  const l = new THREE.Mesh(post, mat), r = new THREE.Mesh(post, mat), top = new THREE.Mesh(beam, mat);
  l.position.set(-2.2, 2.5, 0); r.position.set(2.2, 2.5, 0); top.position.set(0, 5, 0);
  gate.add(l, r, top);
  gate.position.set(-Math.cos(kind.angle) * 12, 0, -Math.sin(kind.angle) * 12);
  gate.lookAt(0, 0, 0);
  g.add(gate);
  const name = groundText(kind.label, kind.colour, 11);
  name.position.set(-Math.cos(kind.angle) * 15.5, 0.03, -Math.sin(kind.angle) * 15.5);
  name.rotation.z = -(kind.angle + Math.PI / 2);
  g.add(name);
  // A path of light from the plaza to the gate.
  const from = new THREE.Vector3(Math.cos(kind.angle) * 15, 0.02, Math.sin(kind.angle) * 15);
  const to = new THREE.Vector3(Math.cos(kind.angle) * (DISTRICT_R - 12), 0.02, Math.sin(kind.angle) * (DISTRICT_R - 12));
  const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]),
    new THREE.LineDashedMaterial({ color: kind.colour, dashSize: 0.8, gapSize: 1.2, transparent: true, opacity: 0.5 }));
  dash.computeLineDistances();
  const path = new THREE.Group(); path.add(dash);
  return { group: g, centre: c, path, monoliths: new THREE.Group() };
}

// One entry, standing as a slab of dark glass edged in its district's light.
function makeMonolith(entry, kind) {
  const h = 2.3 + Math.min(1.2, (entry.body || '').length / 1500);
  const geo = new THREE.BoxGeometry(1.15, h, 0.2);
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#06080D' }));
  const edgeMat = new THREE.LineBasicMaterial({ color: kind.colour, transparent: true, opacity: 0.55 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, h - 0.4), additive(kind.colour, 0.025));
  face.position.z = 0.105;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.03, 0.22), additive(kind.colour, 0.8));
  cap.position.y = h / 2;
  g.add(body, edges, face, cap);
  g.position.y = h / 2;
  const holder = new THREE.Group(); holder.add(g);
  holder.userData = { entry, kind, edgeMat, face, height: h };
  body.userData.pick = holder;
  return holder;
}

// The Coating lab: a frame around a stack of thin layers, the design its agents are working on.
function makeLab(tex) {
  const g = new THREE.Group();
  g.position.copy(LAB);
  g.add(ring(9, '#ECE7DC', 0.3, 0.05), groundGlow(tex, '#A38CD9', 22, 0.08));
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(10, 7, 10)),
    new THREE.LineBasicMaterial({ color: '#8F86EE', transparent: true, opacity: 0.55 }));
  frame.position.y = 3.5;
  g.add(frame);
  const stack = new THREE.Group();
  const films = ['#C9B6F0', '#EFB653', '#A38CD9', '#ECE7DC', '#8F86EE', '#F4CF86'];
  films.forEach((col, i) => {
    const geo = new THREE.BoxGeometry(3.4, 0.06, 3.4);
    const p = new THREE.Mesh(geo, additive(col, 0.12));
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.6 }));
    const layer = new THREE.Group(); layer.add(p, e);
    layer.position.y = 1.6 + i * 0.42; layer.userData.base = layer.position.y;
    stack.add(layer);
  });
  g.add(stack);
  // Light enters the stack, and almost nothing is reflected: that is the point of the coating.
  g.add(beamSegment(new THREE.Vector3(-9, 9, 0), new THREE.Vector3(0, 3.7, 0), '#FFD58A', 0.04, 0.9));
  g.add(beamSegment(new THREE.Vector3(0, 3.7, 0), new THREE.Vector3(9, 9, 0), '#FFD58A', 0.02, 0.12));
  g.add(beamSegment(new THREE.Vector3(0, 3.7, 0), new THREE.Vector3(1.6, 0, 0), '#FFD58A', 0.04, 0.75));
  const sign = groundText('Coating lab', '#ECE7DC', 9);
  sign.position.set(0, 0.03, 8.2);
  g.add(sign);
  return { group: g, stack };
}

// ---------------------------------------------------------------------------------------------
// A figure of light: a human silhouette in bright lines with a soft glow around it.
function makeFigure(colour, soft = 0.16, whiten = 0) {
  const root = new THREE.Group();
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), whiten) });
  const glow = softGlow(colour, soft * 2.2);
  function limb(len, r) {
    const pivot = new THREE.Group();
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), core);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(r * 2.6, len, 4, 8), glow);
    a.position.y = b.position.y = -len / 2;
    pivot.add(a, b);
    return pivot;
  }
  const body = new THREE.Group(); root.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  const torso = limb(0.42, 0.075); torso.rotation.z = Math.PI; torso.position.y = 0.02; hips.add(torso);
  const head = new THREE.Group(); head.position.y = 0.68; hips.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), core), new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), glow));
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const thigh = limb(0.42, 0.055); thigh.position.set(0.1 * s, 0, 0); hips.add(thigh);
    const shin = limb(0.42, 0.048); shin.position.y = -0.48; thigh.add(shin);
    legs.push({ thigh, shin });
    const upper = limb(0.27, 0.045); upper.position.set(0.21 * s, 0.47, 0); upper.rotation.z = 0.08 * s; hips.add(upper);
    const fore = limb(0.25, 0.04); fore.position.y = -0.31; upper.add(fore);
    arms.push({ upper, fore });
  }
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.34, 4, 8), core);
  shoulders.rotation.z = Math.PI / 2; shoulders.position.y = 0.5; hips.add(shoulders);
  const halo = ring(0.55, colour, 0.5, 0.04); root.add(halo);
  let phase = 0;
  return {
    root,
    // speed in metres per second drives the walk; t is the world clock.
    animate(dt, speed, t) {
      const pace = Math.min(1, speed / WALK), run = Math.max(0, (speed - WALK) / (RUN - WALK));
      phase += dt * (speed > 0.05 ? 2.2 + speed * 1.15 : 0);
      const s = Math.sin(phase), swing = 0.55 * pace + 0.25 * run;
      legs[0].thigh.rotation.x = s * swing; legs[1].thigh.rotation.x = -s * swing;
      legs[0].shin.rotation.x = Math.max(0, -Math.cos(phase)) * 0.9 * pace + 0.05;
      legs[1].shin.rotation.x = Math.max(0, Math.cos(phase)) * 0.9 * pace + 0.05;
      arms[0].upper.rotation.x = -s * swing * 0.8; arms[1].upper.rotation.x = s * swing * 0.8;
      arms[0].fore.rotation.x = arms[1].fore.rotation.x = -0.25 - 0.35 * pace;
      const breathe = reduced ? 0 : Math.sin(t * 1.6) * 0.012 * (1 - pace);
      hips.position.y = 0.95 + Math.abs(Math.cos(phase)) * 0.05 * pace + breathe;
      body.rotation.x = 0.08 * run;
      halo.material.opacity = 0.35 + 0.15 * pace;
    },
    dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); core.dispose(); glow.dispose(); }
  };
}

// The light a figure leaves on the floor, fading over a few seconds.
class Trail {
  constructor(colour, scene) {
    this.max = 90; this.points = []; this.life = 8;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 2 * 3), 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(this.max * 2), 1));
    const idx = [];
    for (let i = 0; i < this.max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColour: { value: new THREE.Color(colour) } },
      vertexShader: 'attribute float alpha; varying float vA; void main() { vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColour; varying float vA; void main() { gl_FragColor = vec4(uColour * vA, 1.0); }'
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  add(x, z, t) {
    const last = this.points[this.points.length - 1];
    if (last && (x - last.x) ** 2 + (z - last.z) ** 2 < 0.09) return;
    this.points.push({ x, z, t });
    if (this.points.length > this.max) this.points.shift();
  }
  update(t) {
    while (this.points.length && t - this.points[0].t > this.life) this.points.shift();
    const pos = this.mesh.geometry.attributes.position, al = this.mesh.geometry.attributes.alpha;
    const n = this.points.length;
    for (let i = 0; i < this.max; i++) {
      const p = this.points[Math.min(i, n - 1)];
      if (!p || i >= n) { pos.setXYZ(i * 2, 0, -9, 0); pos.setXYZ(i * 2 + 1, 0, -9, 0); al.setX(i * 2, 0); al.setX(i * 2 + 1, 0); continue; }
      const q = this.points[Math.min(n - 1, i + 1)], o = this.points[Math.max(0, i - 1)];
      let dx = q.x - o.x, dz = q.z - o.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const w = 0.07, a = Math.pow(Math.max(0, 1 - (t - p.t) / this.life), 1.6) * 0.38;
      pos.setXYZ(i * 2, p.x - dz * w, 0.03, p.z + dx * w); pos.setXYZ(i * 2 + 1, p.x + dz * w, 0.03, p.z - dx * w);
      al.setX(i * 2, a); al.setX(i * 2 + 1, a);
    }
    pos.needsUpdate = true; al.needsUpdate = true;
  }
  dispose(scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------------------------------------------------------------------------------------------
let world = null;

function create(container, opts) {
  const API = window.GridAPI, C = window.GRID_CONFIG;
  const me = { id: API.user().id, name: API.handle() || 'you' };
  me.hue = hashHue(me.id);

  // ----- renderer, scene, camera -----
  const canvas = el('canvas', 'gw-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'The Grid world. Walk with W, A, S, D or the arrow keys, hold Shift to run, drag to look around, press Enter to talk and E to open what is in front of you. The Panels button shows the same work as a list.');
  const layer = el('div', 'gw-layer');
  container.replaceChildren(canvas, layer);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75));
  renderer.setClearColor('#05070B');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1600);
  const fancy = !coarse && !reduced;
  const GLOW = fancy ? 0.07 : 0.16, WHITEN = fancy ? 0 : 0.35;   // without bloom, a paler core reads as light        // with bloom, the figures need less glow of their own
  let composer = null, bloom = null;
  if (fancy) {
    composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(512, 512), 0.62, 0.45, 0.3);
    composer.addPass(bloom);
    composer.addPass(new THREE.OutputPass());
  }

  const tex = glowTexture();
  const ground = makeGround(); scene.add(ground.mesh);
  const sky = makeSky(); scene.add(sky);
  const beacon = makeBeacon(tex); scene.add(beacon.group);
  const lab = makeLab(tex); scene.add(lab.group);
  const districts = new Map();
  for (const k of KINDS) {
    const d = makeDistrict(k, tex);
    districts.set(k.key, d);
    scene.add(d.group, d.path); d.group.add(d.monoliths);
  }

  // ----- the three agents of the Coating lab -----
  const agents = [['Explorer', '#A38CD9', 0], ['Refiner', '#ECE7DC', 2.1], ['Auditor', '#EFB653', 4.2]].map(([name, col, off]) => {
    const f = makeFigure(new THREE.Color(col), GLOW, WHITEN);
    f.root.scale.setScalar(0.92);
    scene.add(f.root);
    return { name, figure: f, off, tag: makeTag(name, 'agent') };
  });

  // ----- people: me and everyone else -----
  const self = { figure: makeFigure(hueColour(me.hue), GLOW, WHITEN), pos: new THREE.Vector3(0, 0, 18), ry: Math.PI, speed: 0 };
  self.trail = new Trail(hueColour(me.hue), scene);
  self.tag = makeTag(me.name, 'me');
  scene.add(self.figure.root);
  const others = new Map();     // id -> { figure, trail, tag, pos, target, ry, tRy, speed, heard }

  // ----- the overlay: names, speech, prompts, chat -----
  function makeTag(name, kind) {
    const t = el('div', 'gw-tag gw-' + kind);
    const n = el('span', 'gw-name', name), b = el('span', 'gw-say');
    b.hidden = true;
    t.append(b, n);
    layer.append(t);
    return { node: t, bubble: b, until: 0 };
  }
  const hud = el('div', 'gw-hud');
  const place = el('div', 'gw-place');
  const placeName = el('p', 'gw-place-name', 'The Grid');
  const here = el('button', 'gw-here'); here.type = 'button'; here.setAttribute('aria-expanded', 'false');
  const hereList = el('ul', 'gw-here-list'); hereList.hidden = true;
  const live = el('p', 'gw-live'); live.setAttribute('role', 'status');
  place.append(placeName, here, hereList, live);
  const prompt = el('button', 'gw-prompt'); prompt.type = 'button'; prompt.hidden = true;
  const log = el('ol', 'gw-log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', 'What people near you said');
  const chat = el('form', 'gw-chat'); chat.hidden = true;
  const chatIn = el('input'); chatIn.type = 'text'; chatIn.maxLength = 200; chatIn.placeholder = 'Say something to people near you'; chatIn.setAttribute('aria-label', 'Say something to people near you'); chatIn.autocomplete = 'off';
  chat.append(chatIn);
  const help = el('p', 'gw-help', coarse ? 'Left thumb to walk · drag to look · Talk to speak' : 'W A S D to walk · Shift to run · drag to look · Enter to talk · E to open');
  const talk = el('button', 'gw-talk', 'Talk'); talk.type = 'button';
  const stickBase = el('div', 'gw-stick'), stickKnob = el('div', 'gw-knob'); stickBase.append(stickKnob); stickBase.hidden = true;
  hud.append(place, prompt, log, chat, help, talk, stickBase);
  layer.append(hud);
  const monoTag = el('div', 'gw-mono'); monoTag.hidden = true; layer.append(monoTag);

  function say(text, who, mine) {
    const li = el('li', mine ? 'mine' : '');
    li.append(el('b', '', who), document.createTextNode(' ' + text));
    log.append(li);
    while (log.children.length > 6) log.firstChild.remove();
    setTimeout(() => li.classList.add('old'), 14000);
  }
  function bubble(tag, text) { tag.bubble.textContent = text; tag.bubble.hidden = false; tag.until = clock + 7; }
  function setPeopleHud() {
    const n = others.size;
    here.textContent = n ? (n + 1) + ' here' : 'Only you here';
    here.disabled = !n;
    hereList.replaceChildren(...[...others.values()].map(o => el('li', '', o.name)));
  }
  here.addEventListener('click', () => { hereList.hidden = !hereList.hidden; here.setAttribute('aria-expanded', String(!hereList.hidden)); });

  // ----- entries as monoliths -----
  let pickables = [];
  async function loadEntries() {
    let entries = [];
    try { entries = await API.items.list() || []; } catch (_) { entries = []; }
    pickables = [];
    for (const k of KINDS) {
      const d = districts.get(k.key);
      d.monoliths.children.slice().forEach(m => { d.monoliths.remove(m); m.traverse(o => o.geometry && o.geometry.dispose()); });
      const mine = entries.filter(e => e.kind === k.key);
      // Rings of monoliths around the district centre, facing it.
      let placed = 0, ringNo = 0;
      while (placed < mine.length && ringNo < 6) {
        const r = 4 + ringNo * 2.6, cap = Math.max(6, Math.floor((2 * Math.PI * r) / 1.9));
        for (let i = 0; i < cap && placed < mine.length; i++, placed++) {
          const a = k.angle + Math.PI + (i / cap) * Math.PI * 2 + ringNo * 0.4;
          const m = makeMonolith(mine[placed], k);
          m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
          d.monoliths.add(m);
          m.lookAt(0, 0, 0);            // every face turns towards the beacon
          pickables.push(m.children[0].children[0]);
        }
        ringNo++;
      }
      if (!mine.length) {
        const empty = groundText('Empty', k.colour, 4); empty.material.opacity = 0.35;
        d.monoliths.add(empty);
      }
    }
  }

  // ----- input -----
  const keys = new Set();
  let yaw = 0, pitch = 0.3, dist = 7, zoomTarget = 7;      // start behind me, facing the beacon
  let drag = null, stick = null, clickStart = null;
  const typing = () => document.activeElement === chatIn;
  function onKey(e) {
    if (!world || !world.visible) return;
    if (typing()) {
      if (e.key === 'Escape') { chatIn.value = ''; closeChat(); }
      return;
    }
    const t = e.target;
    if (t && t !== canvas && t !== document.body && /INPUT|TEXTAREA|SELECT|BUTTON/.test(t.tagName) && !layer.contains(t)) return;
    if (e.type === 'keydown') {
      if (e.key === 'Enter') { e.preventDefault(); openChat(); return; }
      if (e.key === 'e' || e.key === 'E') { if (focus) { e.preventDefault(); activate(focus); } return; }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && (t === canvas || t === document.body)) e.preventDefault();
      keys.add(e.key.toLowerCase());
    } else keys.delete(e.key.toLowerCase());
  }
  function openChat() { chat.hidden = false; chatIn.focus(); keys.clear(); }
  function closeChat() { chat.hidden = true; canvas.focus({ preventScroll: true }); }
  let lastSaid = 0;
  chat.addEventListener('submit', e => {
    e.preventDefault();
    const text = chatIn.value.replace(/\s+/g, ' ').trim().slice(0, 200);
    chatIn.value = '';
    closeChat();
    if (!text || clock - lastSaid < 0.8) return;
    lastSaid = clock;
    bubble(self.tag, text);
    say(text, 'You', true);
    net && net.say(text, { x: self.pos.x, z: self.pos.z });
  });
  talk.addEventListener('click', () => (chat.hidden ? openChat() : closeChat()));
  prompt.addEventListener('click', () => focus && activate(focus));

  canvas.addEventListener('pointerdown', e => {
    canvas.focus({ preventScroll: true });
    clickStart = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && !stick) {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      stickBase.hidden = false;
      stickBase.style.left = (e.clientX - 50) + 'px'; stickBase.style.top = (e.clientY - 50) + 'px';
      stickKnob.style.transform = '';
    } else if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (stick && e.pointerId === stick.id) {
      let dx = e.clientX - stick.x, dy = e.clientY - stick.y;
      const L = Math.hypot(dx, dy), m = 44;
      if (L > m) { dx *= m / L; dy *= m / L; }
      stick.dx = dx / m; stick.dy = dy / m;
      stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (drag && e.pointerId === drag.id) {
      yaw -= (e.clientX - drag.x) * 0.0055;
      pitch = Math.max(0.05, Math.min(1.2, pitch + (e.clientY - drag.y) * 0.004));
      drag.x = e.clientX; drag.y = e.clientY;
    }
  });
  function endPointer(e) {
    if (stick && e.pointerId === stick.id) { stick = null; stickBase.hidden = true; }
    if (drag && e.pointerId === drag.id) drag = null;
    if (clickStart && e.type === 'pointerup' && Math.hypot(e.clientX - clickStart.x, e.clientY - clickStart.y) < 6 && performance.now() - clickStart.t < 400) pick(e);
    clickStart = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomTarget = Math.max(3, Math.min(16, zoomTarget * (1 + Math.sign(e.deltaY) * 0.12))); }, { passive: false });
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  addEventListener('blur', () => keys.clear());

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit && hit.object.userData.pick) activate({ type: 'entry', holder: hit.object.userData.pick });
  }
  function activate(f) {
    if (f.type === 'entry') opts.onOpenEntry && opts.onOpenEntry(f.holder.userData.entry);
    else if (f.type === 'lab') opts.onOpenLab && opts.onOpenLab();
  }

  // ----- live presence -----
  function addOther(p) {
    const colour = hueColour(p.hue);
    const o = { id: p.id, name: p.name, figure: makeFigure(colour, GLOW, WHITEN), trail: new Trail(colour, scene), tag: makeTag(p.name, 'other'),
      pos: new THREE.Vector3(0, 0, 18), target: new THREE.Vector3(0, 0, 18), ry: 0, tRy: 0, speed: 0, seen: clock, placed: false };
    o.figure.root.visible = false;
    scene.add(o.figure.root);
    others.set(p.id, o);
    return o;
  }
  function removeOther(id) {
    const o = others.get(id); if (!o) return;
    scene.remove(o.figure.root); o.figure.dispose(); o.trail.dispose(scene); o.tag.node.remove();
    others.delete(id);
  }
  let net = null;
  const STATUS = {
    connecting: 'Connecting to the others…', reconnecting: 'Reconnecting…', live: '',
    offline: 'Cannot reach the others right now. You can still walk the world.',
    refused: 'Live presence is not switched on for this Grid yet. You can still walk the world.'
  };
  if (C && C.url && API.token) {
    net = connect({ url: C.url, key: C.key, me: { id: me.id, name: me.name, hue: me.hue },
      onStatus: s => { live.textContent = STATUS[s] || ''; },
      onPeople: list => {
        const ids = new Set(list.map(p => p.id));
        for (const id of [...others.keys()]) if (!ids.has(id)) { const o = others.get(id); say('left the Grid.', o.name); removeOther(id); }
        for (const p of list) if (!others.has(p.id)) { addOther(p); if (ready) say('entered the Grid.', p.name); }
        setPeopleHud();
      },
      onMove: m => {
        const o = others.get(m.id); if (!o) return;
        o.target.set(m.x, 0, m.z); o.tRy = m.ry; o.speed = m.v; o.seen = clock;
        if (!o.placed) { o.pos.copy(o.target); o.ry = m.ry; o.placed = true; o.figure.root.visible = true; }
      },
      onSay: s => {
        const o = others.get(s.id); if (!o) return;
        const near = Math.hypot(o.pos.x - self.pos.x, o.pos.z - self.pos.z) <= HEAR_R;
        if (!near) return;          // too far away to hear
        bubble(o.tag, s.text);
        say(s.text, o.name);
      }
    });
  }
  let ready = false;
  setTimeout(() => { ready = true; }, 1500);
  setPeopleHud();

  // ----- the loop -----
  let clock = 0, last = performance.now(), raf = 0, sent = 0, sentAt = { x: 0, z: 0, ry: 0, v: 0 };
  let focus = null;
  const v3 = new THREE.Vector3(), camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function resize() {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (composer) { composer.setSize(w, h); bloom.resolution.set(w, h); }
  }
  const ro = new ResizeObserver(resize); ro.observe(container);
  resize();

  const ndc3 = new THREE.Vector3();
  // keep: half the widest thing on the label (a speech bubble), so it stays on screen near the edges.
  function project(pos, node, maxDist, keep = 0) {
    const d = camera.position.distanceTo(pos);
    const v3 = ndc3.copy(pos).project(camera);
    if (v3.z > 1 || d > maxDist) { node.style.visibility = 'hidden'; return; }
    node.style.visibility = 'visible';
    const W = canvas.clientWidth;
    let x = ((v3.x + 1) / 2) * W;
    if (keep) { keep = Math.min(keep, W / 2 - 8); x = Math.max(keep + 8, Math.min(W - keep - 8, x)); }
    node.style.transform = `translate(${x}px, ${((1 - v3.y) / 2) * canvas.clientHeight}px) translate(-50%, -100%)`;
    node.style.opacity = String(Math.max(0, Math.min(1, (maxDist - d) / 10)));
  }

  function step(dt) {
    clock += dt;
    // Where do I want to go? Keys and the thumb stick, relative to the camera.
    let fx = 0, fz = 0;
    if (keys.has('w') || keys.has('arrowup')) fz += 1;
    if (keys.has('s') || keys.has('arrowdown')) fz -= 1;
    if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
    if (keys.has('d') || keys.has('arrowright')) fx += 1;
    if (stick) { fx += stick.dx; fz -= stick.dy; }
    const mag = Math.min(1, Math.hypot(fx, fz));
    const running = keys.has('shift') || (stick && Math.hypot(stick.dx, stick.dy) > 0.92);
    const want = mag > 0.05 ? (running ? RUN : WALK) * mag : 0;
    self.speed += (want - self.speed) * Math.min(1, dt * 8);
    if (mag > 0.05) {
      const a = Math.atan2(fx, fz) + yaw + Math.PI;
      const dir = tmpDir.set(Math.sin(a), 0, Math.cos(a));
      self.pos.addScaledVector(dir, self.speed * dt);
      let d = a - self.ry; d = Math.atan2(Math.sin(d), Math.cos(d));
      self.ry += d * Math.min(1, dt * 10);
    } else self.pos.addScaledVector(tmpDir.set(Math.sin(self.ry), 0, Math.cos(self.ry)), self.speed * dt);
    // Stay in the world and out of the monoliths.
    const r = Math.hypot(self.pos.x, self.pos.z);
    if (r > WORLD_R) self.pos.multiplyScalar(WORLD_R / r);
    for (const p of pickables) {
      const h = p.userData.pick; h.getWorldPosition(v3);
      const dx = self.pos.x - v3.x, dz = self.pos.z - v3.z, L = Math.hypot(dx, dz);
      if (L < 0.85 && L > 0) { self.pos.x = v3.x + dx / L * 0.85; self.pos.z = v3.z + dz / L * 0.85; }
    }
    self.figure.root.position.copy(self.pos);
    self.figure.root.rotation.y = self.ry;
    self.figure.animate(dt, self.speed, clock);
    if (self.speed > 0.3) self.trail.add(self.pos.x, self.pos.z, clock);
    self.trail.update(clock);
    ground.mat.uniforms.uPlayer.value.set(self.pos.x, self.pos.z);

    // Tell the others where I am, at most 8 times a second, and only when something changed.
    if (net && clock - sent > 0.125) {
      const moved = Math.abs(self.pos.x - sentAt.x) + Math.abs(self.pos.z - sentAt.z) > 0.04 || Math.abs(self.ry - sentAt.ry) > 0.05 || (self.speed < 0.05) !== (sentAt.v < 0.05);
      if (moved || clock - sent > 4) {
        sentAt = { x: +self.pos.x.toFixed(2), z: +self.pos.z.toFixed(2), ry: +self.ry.toFixed(2), v: +self.speed.toFixed(2) };
        net.move(sentAt); sent = clock;
      }
    }

    // Everyone else glides to where they last said they were.
    for (const o of others.values()) {
      if (clock - o.seen > 3) o.speed *= 0.9;
      o.pos.lerp(o.target, Math.min(1, dt * 9));
      let d = o.tRy - o.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); o.ry += d * Math.min(1, dt * 10);
      o.figure.root.position.copy(o.pos); o.figure.root.rotation.y = o.ry;
      o.figure.animate(dt, o.speed, clock);
      if (o.placed && o.speed > 0.3) o.trail.add(o.pos.x, o.pos.z, clock);
      o.trail.update(clock);
    }

    // The agents walk slow circles around their coating.
    agents.forEach((a, i) => {
      const t = reduced ? a.off : clock * 0.18 + a.off, r = 5.6 + Math.sin(clock * 0.3 + i) * 0.5;
      const x = LAB.x + Math.cos(t) * r, z = LAB.z + Math.sin(t) * r;
      a.figure.root.position.set(x, 0, z);
      a.figure.root.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
      a.figure.animate(dt, reduced ? 0 : 1.0, clock);
    });

    // The beacon breathes.
    if (!reduced) {
      beacon.layers.children.forEach((l, i) => { l.rotation.y = Math.PI / 4 + Math.sin(clock * 0.15 + i) * 0.05; l.position.y = l.userData.base + Math.sin(clock * 0.6 + i * 1.3) * 0.08; });
      lab.stack.children.forEach((l, i) => { l.position.y = l.userData.base + Math.sin(clock * 0.8 + i * 0.7) * 0.03; });
      beacon.fan.children.forEach((m, k) => { m.material.opacity = 0.65 + 0.25 * Math.sin(clock * 0.7 - k * 0.6); });
    }

    // What is in front of me? The nearest monolith within reach, or the lab.
    let best = null, bestD = 3.2;
    for (const p of pickables) {
      const h = p.userData.pick; h.getWorldPosition(v3);
      const d = Math.hypot(v3.x - self.pos.x, v3.z - self.pos.z);
      h.userData.edgeMat.opacity = d < 8 ? 0.55 + 0.45 * (1 - d / 8) : 0.55;
      if (d < bestD) { bestD = d; best = h; }
    }
    const labD = Math.hypot(LAB.x - self.pos.x, LAB.z - self.pos.z);
    const next = best ? { type: 'entry', holder: best } : labD < 9.5 ? { type: 'lab' } : null;
    if ((next && next.holder) !== (focus && focus.holder) || (next && next.type) !== (focus && focus.type)) {
      focus = next;
      prompt.hidden = !focus;
      if (focus) prompt.textContent = focus.type === 'entry' ? (coarse ? 'Open ' : 'E · Open ') + '“' + focus.holder.userData.entry.title + '”'
        : (coarse ? 'Enter the Coating lab' : 'E · Enter the Coating lab');
    }
    // A label over the monolith in front of me.
    if (best) {
      best.getWorldPosition(v3); v3.y = best.userData.height + 0.5;
      monoTag.hidden = false;
      monoTag.replaceChildren(el('span', 'k', best.userData.kind.label.replace(/s$/, '')), el('span', 't', best.userData.entry.title));
      project(v3, monoTag, 40);
    } else monoTag.hidden = true;

    // Camera: behind and above me, following smoothly.
    dist += (zoomTarget - dist) * Math.min(1, dt * 6);
    camTarget.set(self.pos.x, 1.45, self.pos.z);
    camPos.set(camTarget.x + Math.sin(yaw) * Math.cos(pitch) * dist, camTarget.y + Math.sin(pitch) * dist, camTarget.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.position.lerp(camPos, Math.min(1, dt * 10));
    camera.lookAt(camTarget);

    // Name tags and speech.
    v3.copy(self.pos); v3.y = 2.15; project(v3, self.tag.node, 60, self.tag.bubble.hidden ? 0 : 128);
    for (const o of others.values()) {
      v3.copy(o.pos); v3.y = 2.15;
      if (o.placed) project(v3, o.tag.node, 70, o.tag.bubble.hidden ? 0 : 128); else o.tag.node.style.visibility = 'hidden';
      if (o.tag.until && clock > o.tag.until) { o.tag.bubble.hidden = true; o.tag.until = 0; }
    }
    if (self.tag.until && clock > self.tag.until) { self.tag.bubble.hidden = true; self.tag.until = 0; }
    agents.forEach(a => { v3.copy(a.figure.root.position); v3.y = 2.05; project(v3, a.tag.node, 22); });
  }

  function frame(now) {
    raf = 0;
    if (!world || !world.visible || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt);
    if (composer) composer.render(); else renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && world && world.visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  const onVis = () => run();
  document.addEventListener('visibilitychange', onVis);

  // First impression: start a little back from the beacon, looking at it.
  camera.position.set(0, 6, 30);
  loadEntries();

  return {
    visible: true,
    canvas,
    show() { this.visible = true; container.hidden = false; resize(); loadEntries(); run(); canvas.focus({ preventScroll: true }); },
    hide() { this.visible = false; container.hidden = true; keys.clear(); if (raf) cancelAnimationFrame(raf); raf = 0; },
    run,
    destroy() {
      this.visible = false;
      if (raf) cancelAnimationFrame(raf);
      net && net.close();
      ro.disconnect();
      removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
      document.removeEventListener('visibilitychange', onVis);
      for (const id of [...others.keys()]) removeOther(id);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); });
      composer && composer.dispose && composer.dispose();
      renderer.dispose();
      container.replaceChildren();
    },
    // For tests: where I am, and who is here; and a way to stand somewhere at once.
    state: () => ({ x: self.pos.x, z: self.pos.z, people: [...others.keys()], monoliths: pickables.length, focus: focus && focus.type }),
    place(x, z, look, pitchTo) { self.pos.set(x, 0, z); if (look != null) yaw = look; if (pitchTo != null) pitch = pitchTo; camera.position.set(x + Math.sin(yaw) * dist, 3, z + Math.cos(yaw) * dist); }
  };
}

window.GridWorld = Object.freeze({
  supported,
  open(container, opts = {}) {
    if (world) world.destroy();
    world = create(container, opts);
    container.hidden = false;
    world.run();
    return world;
  },
  show() { world && world.show(); },
  hide() { world && world.hide(); },
  close() { if (world) { world.destroy(); world = null; } },
  get current() { return world; }
});
document.dispatchEvent(new Event('gridworld-ready'));
