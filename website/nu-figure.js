/*
 * The drawing of Nu, used by the home page (nu.js) and by the chat (nu-chat.js).
 * There is one Nu. On each page it only stands differently and may wear something:
 *
 *   Home       waves                        Coatings   lets its three layers drift apart
 *   Studio     a builder's helmet           Atlas      holds a small glowing sphere
 *   Research   glasses and a book
 *
 *   const figure = NuFigure.create(svg, 'research');   figure.draw(seconds, dt);
 *   figure.mood = 'thinking';                          calm, happy, thinking, surprised, worried
 *
 * Units are drawing units: Nu is 124 high, (0, 0) is the point between its feet, y grows downwards.
 */
(() => {
  'use strict';
  const SPECTRUM = ['#E5484D', '#F08A3C', '#EFC253', '#5FBF7F', '#4FA3E0', '#8F74DB'];
  const EYES = {
    happy: 'M-19-52Q-13-60-7-52M7-52Q13-60 19-52',
    sleep: 'M-19-54Q-13-49-7-54M7-54Q13-49 19-54',
    squeeze: 'M-18-59L-9-54-18-49M18-59L9-54 18-49',
  };
  const MOUTHS = {
    smile: 'M-4-44Q0-40 4-44', open: 'M-3.500-44Q0-47 3.500-44Q4-38.500 0-38.500Q-4-38.500-3.500-44Z', flat: 'M-3-43H3',
  };

  // The body. nu.js moves the parts by their id.
  const art = `
    <defs>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFE3A6"/><stop offset=".35" stop-color="#EFB653" stop-opacity=".55"/><stop offset="1" stop-color="#EFB653" stop-opacity="0"/></radialGradient>
      <linearGradient id="face" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#F7F3EA"/><stop offset="1" stop-color="#DDD5E6"/></linearGradient>
    </defs>
    <ellipse id="shade" cx="0" cy="0" rx="30" ry="4.5" fill="#A38CD9"/>
    <g id="body">
      <g id="rays" fill="none" stroke-width="2.6" stroke-linecap="round">${SPECTRUM.map((c) => `<line stroke="${c}"/>`).join('')}</g>
      <g id="low">
        <ellipse id="footL" cx="-11" cy="-4" rx="7.5" ry="4.5" fill="#7A64B5"/>
        <ellipse id="footR" cx="11" cy="-4" rx="7.5" ry="4.5" fill="#7A64B5"/>
        <path d="M-23-23L0-15 23-23V-14L0-6-23-14Z" fill="#F2EEE5" stroke="#F2EEE5" stroke-width="4" stroke-linejoin="round"/>
      </g>
      <g id="mid">
        <path id="scarf" d="M-29-37L0-27 29-37V-27L0-17-29-27Z" fill="#A38CD9" stroke="#A38CD9" stroke-width="4" stroke-linejoin="round"/>
        <line id="armL" x1="-31" y1="-33" x2="-31" y2="-20" stroke="#F2EEE5" stroke-width="7.5" stroke-linecap="round"/>
        <line id="armR" x1="31" y1="-33" x2="31" y2="-20" stroke="#F2EEE5" stroke-width="7.5" stroke-linecap="round"/>
      </g>
      <g id="head">
        <g id="beam">
          <path d="M3-83L9-96 5-103 12-115" fill="none" stroke="#EFB653" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
          <circle id="halo" cx="12" cy="-116" r="15" fill="url(#glow)"/>
          <circle cx="12" cy="-116" r="4" fill="#FFF3D2"/>
        </g>
        <path d="M-37-66Q-37-75-28-78L-6-87Q0-89 6-87L28-78Q37-75 37-66V-51Q37-43 29-41L5-33Q0-31-5-33L-29-41Q-37-43-37-51Z" fill="url(#face)"/>
        <path d="M-31-77L-5-87Q0-89 5-87L31-77 5-69Q0-67.500-5-69Z" fill="#FFFEFA"/>
        <g id="features">
          <ellipse cx="-23" cy="-46" rx="5" ry="3" fill="#EFB653" opacity=".55"/>
          <ellipse cx="23" cy="-46" rx="5" ry="3" fill="#EFB653" opacity=".55"/>
          <g id="eyes">
            <g id="open">
              <ellipse cx="-13" cy="-54" rx="5.6" ry="7.2" fill="#1B1630"/><ellipse cx="13" cy="-54" rx="5.6" ry="7.2" fill="#1B1630"/>
              <circle cx="-11" cy="-57" r="2.1" fill="#fff"/><circle cx="15" cy="-57" r="2.1" fill="#fff"/>
              <circle cx="-15" cy="-51" r="1.1" fill="#C7B6F0"/><circle cx="11" cy="-51" r="1.1" fill="#C7B6F0"/>
            </g>
            <path id="shut" fill="none" stroke="#1B1630" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <path id="mouth" fill="none" stroke="#1B1630" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
    </g>`;

  // What Nu can wear or hold. "on" is the part of the body that carries it.
  const THINGS = {
    helmet: { on: 'head', svg: `<g><path d="M-34-70Q-36-104 0-104Q36-104 34-70Q0-64-34-70Z" fill="#EFB653"/><path d="M-9-102.500Q-12-88-11-72M9-102.500Q12-88 11-72" fill="none" stroke="#C98B2E" stroke-width="2.6" stroke-linecap="round"/><path d="M-41-72Q0-63 41-72" fill="none" stroke="#D99A35" stroke-width="7" stroke-linecap="round"/></g>` },
    glasses: { on: 'features', svg: `<g fill="rgba(163,140,217,.16)" stroke="#5B3F8C" stroke-width="2.6"><circle cx="-13" cy="-54" r="10.500"/><circle cx="13" cy="-54" r="10.500"/><path d="M-2.500-55Q0-57.500 2.500-55M-23.500-55L-33-58M23.500-55L33-58" fill="none" stroke-linecap="round"/></g>` },
    book: { on: 'body', svg: `<g stroke-linejoin="round"><path d="M0-10L-27-15V-34L0-28 27-34V-15Z" fill="#3F7FB5" stroke="#3F7FB5" stroke-width="4"/><path d="M0-13Q-12-20-25-18V-35Q-12-36 0-29Q12-36 25-35V-18Q12-20 0-13Z" fill="#FFFEFA"/><path d="M0-29V-13M-20-30Q-12-30-5-26M-20-25Q-12-25-5-21M20-30Q12-30 5-26M20-25Q12-25 5-21" fill="none" stroke="#B9AFCB" stroke-width="1.5" stroke-linecap="round"/></g>` },
    sphere: { on: 'body', svg: `<g><circle cx="50" cy="-52" r="21" fill="url(#glow)" opacity=".8"/><circle cx="50" cy="-52" r="10.500" fill="#EFB653"/><circle cx="46.500" cy="-56" r="3.200" fill="#FFF3D2"/><ellipse class="orbit" cx="50" cy="-52" rx="18" ry="5.500" fill="none" stroke="#4FA3E0" stroke-width="2"/></g>` },
  };
  // armL and armR are angles in degrees: 14 hangs down, 90 points sideways, 165 points up.
  const POSES = {
    home: { armR: 138, wave: true },
    studio: { wears: ['helmet'], armL: 42, armR: 42, beamUp: 17 },
    coating: { unfold: 0.95, armL: 80, armR: 80 },
    atlas: { wears: ['sphere'], armR: 104, lookX: 0.6 },
    research: { wears: ['glasses', 'book'], armL: 8, armR: 8, lookY: 0.7 },
  };

  function create(svg, first = 'home') {
    svg.innerHTML = art;
    svg.setAttribute('viewBox', '-62 -136 134 142'); svg.setAttribute('aria-hidden', 'true');
    const part = Object.fromEntries([...svg.querySelectorAll('[id]')].map((el) => [el.id, el]));
    const things = {};
    for (const [name, { on, svg: code }] of Object.entries(THINGS)) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.innerHTML = code; part[on].append(g); things[name] = g;
    }
    // A spring pulls a value to its target and overshoots a little: soft, not robotic.
    const values = { unfold: 0, armL: 14, armR: 14, tilt: 0, beam: 0, lookX: 0, lookY: 0, hop: 0 }, speed = {};
    let pose = first, blink = 2, arrived = false, cheer = 0;
    const figure = {
      mood: 'calm', talking: false, still: false, look: null,       // look: [x, y] from -1 to 1, for example the mouse
      get pose() { return pose; }, set pose(name) { if (POSES[name]) { pose = name; dress(); } },
      cheer() { cheer = 0.9; if (!figure.still) speed.unfold = 7; },
      draw,
    };
    function dress() { for (const name in things) things[name].style.display = POSES[pose].wears?.includes(name) ? '' : 'none'; }
    function draw(now, dt) {
      const p = POSES[pose], m = figure.mood, move = !figure.still;
      cheer = Math.max(0, cheer - dt);
      const goal = {
        unfold: (p.unfold || 0) + (move ? Math.sin(now * 2.6) * 0.035 : 0) + (m === 'surprised' ? 0.35 : 0),
        armL: m === 'worried' ? 6 : cheer ? 150 : p.armL ?? 14,
        armR: m === 'worried' && !p.wears?.includes('sphere') ? 6 : m === 'thinking' && !p.wears ? 148 : cheer && !p.wears?.includes('sphere') ? 150 : p.armR ?? 14,
        tilt: m === 'thinking' ? 5 : m === 'worried' ? -3 : 0,
        beam: m === 'worried' ? 38 : m === 'thinking' && move ? Math.sin(now * 5) * 14 : 0,
        lookX: m === 'thinking' ? 0.7 : figure.look?.[0] ?? p.lookX ?? 0, lookY: m === 'thinking' ? -0.9 : m === 'worried' ? 0.8 : figure.look?.[1] ?? p.lookY ?? 0,
        hop: cheer && move ? Math.abs(Math.sin(cheer * 10.5)) * 9 : 0,
      };
      if (p.wave && m === 'calm' && move && now % 9 < 1.6) goal.armR += Math.sin(now * 13) * 22; else if (p.wave && m === 'calm' && !cheer) goal.armR = now % 9 < 1.6 ? 138 : 14;
      for (const k in values) {
        if (!arrived || !move) { values[k] = goal[k]; speed[k] = 0; continue; }
        for (let left = Math.min(dt, 0.14); left > 0; left -= 0.02) { const h = Math.min(left, 0.02); speed[k] += ((goal[k] - values[k]) * 170 - speed[k] * 17) * h; values[k] += speed[k] * h; }
      }
      arrived = true;
      const lift = 24 * values.unfold, set = (id, v) => part[id].setAttribute('transform', v), f = (v) => v.toFixed(2);
      set('body', `translate(0 ${f(-values.hop)}) rotate(${f(values.tilt)})`);
      set('mid', `translate(0 ${f(-lift * 0.45)})`);
      set('head', `translate(0 ${f(-lift)}) rotate(${f(values.lookX * 3)} 0 -36)`);
      set('features', `translate(${f(values.lookX * 3)} ${f(values.lookY * 1.8)})`);
      set('eyes', `translate(${f(values.lookX * 1.8)} ${f(values.lookY * 1.4)})`);
      set('beam', `translate(0 ${-(p.beamUp || 0)}) rotate(${f(values.beam)} 3 -84)`);
      set('armR', `rotate(${f(-values.armR)} 31 -33)`); set('armL', `rotate(${f(values.armL)} -31 -33)`);
      part.halo.setAttribute('r', f(m === 'worried' ? 7 : 14 + (move ? Math.sin(now * 3.1) * 1.6 : 0) + cheer * 6));
      const open = Math.max(0, values.unfold);
      part.rays.setAttribute('opacity', f(Math.min(1, Math.max(0, (open - 0.12) * 1.6))));
      [...part.rays.children].forEach((ray, i) => { const s = i - 2.5; ray.setAttribute('x1', f(s * 4)); ray.setAttribute('y1', f(-40 - lift)); ray.setAttribute('x2', f(s * (4 + open * 2.4))); ray.setAttribute('y2', '-12'); });
      const orbit = things.sphere.querySelector('.orbit'); orbit.setAttribute('transform', `rotate(${move ? f(-18 + Math.sin(now * 1.3) * 12) : -18} 50 -52)`);
      part.shade.setAttribute('opacity', '.28');
      blink -= dt; if (blink < -0.13) blink = 1.8 + Math.random() * 3.6;
      const lids = m === 'happy' || cheer ? EYES.happy : '';
      part.open.style.display = lids ? 'none' : ''; part.shut.setAttribute('d', lids);
      const h = blink < 0 && move ? 0.1 : m === 'surprised' ? 1.14 : 1;
      part.open.setAttribute('transform', `translate(0 ${f(-54 * (1 - h))}) scale(1 ${h})`);
      const mouth = MOUTHS[(figure.talking && Math.floor(now * 9) % 2) || m === 'surprised' ? 'open' : m === 'worried' || m === 'thinking' ? 'flat' : 'smile'];
      part.mouth.setAttribute('d', mouth); part.mouth.setAttribute('fill', mouth === MOUTHS.open ? '#1B1630' : 'none');
    }
    dress(); draw(0, 0);
    return figure;
  }

  window.NuFigure = { art, SPECTRUM, EYES, MOUTHS, poses: Object.keys(POSES), create };
})();
