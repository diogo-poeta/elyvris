// Grid world presence: who is in the world, where they stand, and what they say.
// One private Supabase Realtime channel ("grid-world"), joined with the member's own login token,
// so only signed-in members can listen or speak (see docs/grid-world.md for the server policy).
// Positions travel as broadcast messages (about 8 a second while moving); who is here comes from presence.
// Nothing is stored: when everyone leaves, the world forgets them.

const TOPIC = 'realtime:grid-world';
const HEARTBEAT_MS = 25000;

export function connect({ url, key, token, me, onPeople, onMove, onSay, onStatus }) {
  let ws = null, ref = 0, joinRef = null, joined = false, closed = false;
  let beat = 0, retry = 0, retryTimer = 0, tokenTimer = 0;
  let meta = { ...me };                 // what others see of me: { id, name, hue }
  let last = null;                      // my last position, re-sent when someone arrives
  const people = new Map();             // id -> { id, name, hue }

  const status = s => onStatus && onStatus(s);
  const nextRef = () => String(++ref);

  function send(event, payload, topic = TOPIC) {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify({ topic, event, payload, ref: nextRef(), join_ref: topic === TOPIC ? joinRef : undefined }));
    return true;
  }
  const broadcast = (event, payload) => joined && send('broadcast', { type: 'broadcast', event, payload });

  async function open() {
    if (closed) return;
    status('connecting');
    let access;
    try { access = await token(); } catch (_) { status('offline'); return schedule(); }
    const wsUrl = url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(key) + '&vsn=1.0.0';
    try { ws = new WebSocket(wsUrl); } catch (_) { status('offline'); return schedule(); }
    ws.onopen = () => {
      joinRef = nextRef();
      ws.send(JSON.stringify({ topic: TOPIC, event: 'phx_join', ref: joinRef, join_ref: joinRef, payload: {
        config: { broadcast: { self: false, ack: false }, presence: { key: me.id }, private: true },
        access_token: access } }));
      clearInterval(beat);
      beat = setInterval(() => send('heartbeat', {}, 'phoenix'), HEARTBEAT_MS);
    };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } receive(m); };
    ws.onclose = () => {
      clearInterval(beat);
      const was = joined; joined = false; ws = null;
      if (people.size) { people.clear(); onPeople && onPeople([]); }
      if (closed) return;
      status(was ? 'reconnecting' : 'offline');
      schedule();
    };
    ws.onerror = () => {};
  }
  function schedule() {
    if (closed) return;
    clearTimeout(retryTimer);
    const wait = Math.min(30000, 1000 * 2 ** Math.min(retry++, 5));
    retryTimer = setTimeout(open, wait);
  }

  function receive(m) {
    if (m.topic !== TOPIC) return;
    if (m.event === 'phx_reply' && m.ref === joinRef) {
      if (m.payload && m.payload.status === 'ok') {
        joined = true; retry = 0; status('live');
        send('presence', { type: 'presence', event: 'track', payload: meta });
        if (last) broadcast('move', last);
      } else {
        status('refused');            // the server policy does not let this account in
        closed = true; ws && ws.close();
      }
      return;
    }
    if (m.event === 'phx_error' || m.event === 'phx_close') { ws && ws.close(); return; }
    if (m.event === 'presence_state') { setPeople(m.payload, true); return; }
    if (m.event === 'presence_diff') { setPeople(m.payload.joins || {}, false, m.payload.leaves || {}); return; }
    if (m.event === 'broadcast' && m.payload) {
      const { event, payload: p } = m.payload;
      if (!p || typeof p.id !== 'string' || p.id === me.id) return;
      if (event === 'move' && onMove) onMove(clean.move(p));
      else if (event === 'say' && onSay) { const s = clean.say(p); if (s.text) onSay(s); }
      else if (event === 'hello' && last) broadcast('move', last);   // a newcomer asks where everyone is
    }
  }

  function setPeople(joins, replace, leaves = {}) {
    if (replace) people.clear();
    // A member whose details changed leaves and joins in the same message: keep them.
    for (const id of Object.keys(leaves)) if (!joins[id]) people.delete(id);
    let arrived = false;
    for (const [id, v] of Object.entries(joins)) {
      if (id === me.id) continue;
      const m0 = v.metas && v.metas[v.metas.length - 1];
      if (!m0) continue;
      if (!people.has(id)) arrived = true;
      people.set(id, { id, name: clean.name(m0.name), hue: clean.hue(m0.hue) });
    }
    onPeople && onPeople([...people.values()]);
    if (arrived && last) broadcast('move', last);
    if (replace) broadcast('hello', { id: me.id });
  }

  // Everything that comes from other people is checked before use: numbers stay numbers, text stays short text.
  const num = (v, lim) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-lim, Math.min(lim, n)) : 0; };
  const clean = {
    name: v => String(v || 'member').replace(/[^\w.\-]/g, '').slice(0, 32) || 'member',
    hue: v => Math.max(0, Math.min(1, Number(v) || 0)),
    move: p => ({ id: p.id, x: num(p.x, 400), z: num(p.z, 400), ry: num(p.ry, 10), v: num(p.v, 20) }),
    say: p => ({ id: p.id, text: String(p.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200), x: num(p.x, 400), z: num(p.z, 400) })
  };

  async function token() {
    const t = await window.GridAPI.token();
    if (!t) throw new Error('no session');
    return t;
  }
  // Keep the channel's login fresh while the world is open.
  tokenTimer = setInterval(async () => {
    if (!joined) return;
    try { send('access_token', { access_token: await token() }); } catch (_) {}
  }, 5 * 60000);

  open();

  return {
    move(state) { last = { id: me.id, ...state }; return broadcast('move', last); },
    say(text, at) { return broadcast('say', { id: me.id, text: String(text).slice(0, 200), x: at.x, z: at.z }); },
    people: () => [...people.values()],
    close() {
      closed = true;
      clearInterval(beat); clearInterval(tokenTimer); clearTimeout(retryTimer);
      if (ws) { try { send('phx_leave', {}); ws.close(); } catch (_) {} }
      ws = null; joined = false; people.clear();
    }
  };
}
