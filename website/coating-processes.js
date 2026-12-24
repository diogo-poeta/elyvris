// Fabrication evidence for a coating stack: for every interface, which sourced records show that film grown on that surface.
// Shared by the Coating designer (coating.js), its report (coating-report.js) and the checks (scripts/check-coating-processes.cjs).
// Matching is by chemistry (MgF2 film and MgF2 crystal data both count as MgF2), not by exact process.
(function (root) {
  'use strict';

  // How strong the evidence for one interface is, best first.
  const LEVELS = Object.freeze({
    direct: 'Reported',          // a source states this film was grown directly on this surface
    stack: 'Same stack',         // both appear in one reported stack, but the order was not in what was read
    film: 'Other surfaces',      // the film has records, none on this surface
    none: 'No record',
    same: 'Same material',
  });
  const EVIDENCE = Object.freeze({ 'full text': 'From the full text', 'database entry': 'From the data note', abstract: 'From the abstract', 'bibliographic record': 'Citation only' });
  const RANK = ['direct', 'stack', 'film', 'none'];

  // Every technique family a technique string names, e.g. "IAD and e-beam evaporation; thermal ALD" gives both.
  function families(technique) {
    const t = String(technique || '').toLowerCase(), out = [];
    if (/\bald\b|peald|atomic layer/.test(t)) out.push('ALD');
    if (/evaporat/.test(t)) out.push('Evaporation');
    if (/sputter/.test(t)) out.push('Sputtering');
    if (/cvd/.test(t)) out.push('CVD');
    return out.length || !t ? out : [technique];
  }
  const family = technique => families(technique)[0] || null;
  // The technique a record used for one film: its per-layer entry when the stack mixes techniques, else the record's.
  const techniqueOf = (r, chem) => (r.layer_techniques && r.layer_techniques[chem]) || r.technique;

  // The pairs [top, bottom] a record shows directly, and the chemistries it holds.
  function pairsOf(r) {
    const out = [];
    if (r.order_stated) {
      if (r.layers.length) for (const s of r.substrates) out.push([r.layers[0], s]);
      for (let i = 1; i < r.layers.length; i++) out.push([r.layers[i], r.layers[i - 1]]);
    }
    for (const p of r.pairs || []) out.push(p);
    return out;
  }

  function create(db) {
    const records = db.records;
    const chemOf = id => db.materials[id] || null;
    const label = chem => db.chem[chem] || chem;
    const kind = chem => (db.same_as && db.same_as[chem]) || chem;   // fused silica and SiO2 films are the same material, kept apart for evidence
    const direct = new Map(), together = new Map(), films = new Map();
    const key = (a, b) => a + '|' + b;
    const push = (map, k, r) => { if (!map.has(k)) map.set(k, []); if (!map.get(k).includes(r)) map.get(k).push(r); };
    for (const r of records) {
      for (const [a, b] of pairsOf(r)) push(direct, key(a, b), r);
      for (const f of r.layers) push(films, f, r);
      if (!r.order_stated) {
        const all = [...new Set([...r.substrates, ...r.layers])];
        for (const a of r.layers) for (const b of all) if (a !== b) push(together, key(a, b), r);
      }
    }

    // One interface: film chemistry `top` grown on surface chemistry `bottom`.
    function pair(top, bottom) {
      if (!top || !bottom) return { level: 'none', records: [] };
      if (kind(top) === kind(bottom)) return { level: 'same', records: [] };
      const d = direct.get(key(top, bottom));
      if (d) return { level: 'direct', records: d };
      const s = together.get(key(top, bottom));
      if (s) return { level: 'stack', records: s };
      const f = films.get(top);
      if (f) return { level: 'film', records: f };
      return { level: 'none', records: [] };
    }

    // A stack given from the air side down (material ids), on a substrate id. same(id) names the library material whose records apply,
    // for a visitor's own material.
    function check(layerIds, substrateId, same = id => id) {
      const seq = [...layerIds, substrateId];
      const interfaces = [];
      for (let i = 0; i < layerIds.length; i++) {
        const top = chemOf(same(seq[i])), bottom = chemOf(same(seq[i + 1]));
        interfaces.push({ position: i + 1, top: seq[i], bottom: seq[i + 1], onSubstrate: i === layerIds.length - 1, topChem: top, bottomChem: bottom, ...pair(top, bottom) });
      }
      // Techniques reported for each film chemistry in the stack, and those that cover every film.
      const chems = [...new Set(layerIds.map(id => chemOf(same(id))).filter(Boolean))];
      const techniques = {};
      for (const c of chems) {
        techniques[c] = [...new Set((films.get(c) || []).flatMap(r => families(techniqueOf(r, c))))].sort();
      }
      const common = chems.length && layerIds.every(id => chemOf(same(id))) ? chems.map(c => techniques[c]).reduce((a, b) => a.filter(x => b.includes(x))) : [];
      const counts = Object.fromEntries(RANK.map(l => [l, interfaces.filter(x => x.level === l).length]));
      return { interfaces, techniques, common, counts };
    }

    return Object.freeze({ check, pair, chemOf, label, family, families, records, levels: LEVELS });
  }

  // Citation text for a record, from what the record holds.
  function cite(r) {
    const ref = r.reference;
    return [ref.authors, ref.title, `${ref.journal} (${ref.year})`].filter(Boolean).join(', ');
  }
  // Short citation for tight spaces: first author, journal, year.
  function short(r) {
    const ref = r.reference, a = ref.authors ? ref.authors.split(',')[0].trim().replace(/^(?:[A-Z][a-z]?\.[\s-]*)+/, '') : null; // surname only
    const first = a ? (/et al\.?$/.test(a) || ref.authors.includes(',') ? a.replace(/\s*et al\.?$/, '') + ' et al.' : a) : null;
    return [first, `${ref.journal} (${ref.year})`].filter(Boolean).join(', ');
  }
  function conditions(r) {
    const t = r.temperature_C;
    const temp = t == null ? null : Array.isArray(t) ? (t[0] == null ? `up to ${t[1]} °C` : `${t[0]} to ${t[1]} °C`) : `${t} °C`;
    return [r.technique, r.process, temp, r.tool, r.thickness_nm != null ? `${r.thickness_nm} nm` : null].filter(Boolean);
  }

  root.CoatingProcesses = Object.freeze({ create, cite, short, conditions, family, families, LEVELS, EVIDENCE });
})(typeof self !== 'undefined' ? self : this);
