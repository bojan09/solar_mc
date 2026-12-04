// Minimal ASCII DXF reader: HEADER ($INSUNITS), BLOCKS, ENTITIES.
// Supported: LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC, TEXT, MTEXT, INSERT (+ATTRIB). Others are counted as skipped.
// Binary DXF and DWG are rejected; users export "DXF (ASCII)" from CAD.
export const LIMITS = { bytes: 25 * 1024 * 1024, entities: 300000, depth: 8 };
export const INSUNITS = { 0: '', 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm', 7: 'km' };

const fail = (code) => Object.assign(new Error(code), { code });
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function cleanMtext(s) {
  return String(s).replace(/\\P/g, ' ').replace(/\\[ACcFfHhQqTtWw][^;]*;/g, '').replace(/\\[LlOoKk]/g, '').replace(/\\S([^;]*);/g, '$1')
    .replace(/[{}]/g, '').replace(/\\\\/g, '\\').replace(/\s+/g, ' ').trim();
}

export function isBinaryDxf(head) { return String(head).startsWith('AutoCAD Binary DXF'); }

export function parseDxf(input) {
  const text = String(input);
  if (text.length > LIMITS.bytes) throw fail('file_too_large');
  if (isBinaryDxf(text)) throw fail('dxf_binary');
  if (/^AC10\d\d/.test(text)) throw fail('dwg_unsupported');
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length < 4 || !/^\s*0\s*$/.test(lines[0]) && !/^\s*999\s*$/.test(lines[0])) throw fail('not_dxf');
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i], 10);
    if (Number.isNaN(code)) throw fail('not_dxf');
    pairs.push([code, lines[i + 1].trim()]);
  }
  // Group into records: each starts with a code-0 pair.
  const recs = [];
  let cur = null;
  for (const [c, v] of pairs) {
    if (c === 0) { cur = { type: v, g: [] }; recs.push(cur); if (recs.length > LIMITS.entities * 2) throw fail('dxf_too_complex'); } else if (cur) cur.g.push([c, v]);
  }
  const doc = { units: '', blocks: {}, entities: [], layers: {}, skipped: {} };
  let section = null, block = null, owner = null;
  const target = () => (block ? block.entities : doc.entities);
  const get = (r, c) => { const p = r.g.find((x) => x[0] === c); return p ? p[1] : undefined; };
  let count = 0;
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    if (r.type === 'SECTION') {
      section = get(r, 2);
      // Header variables (code 9) have no code-0 pairs, so they arrive inside the SECTION record.
      const k = r.g.findIndex((x) => x[0] === 9 && x[1] === '$INSUNITS');
      if (section === 'HEADER' && k >= 0) doc.units = INSUNITS[num(r.g[k + 1]?.[1])] ?? '';
      continue;
    }
    if (r.type === 'ENDSEC') { section = null; continue; }
    if (section === 'HEADER' || r.type === 'EOF') continue;
    if (section === 'BLOCKS' && r.type === 'BLOCK') { block = { name: get(r, 2) || '', base: [num(get(r, 10)), num(get(r, 20))], entities: [] }; doc.blocks[block.name] = block; continue; }
    if (r.type === 'ENDBLK') { block = null; continue; }
    if (section !== 'ENTITIES' && section !== 'BLOCKS') continue;
    const layer = get(r, 8) || '0';
    let e = null;
    switch (r.type) {
      case 'LINE': e = { type: 'line', a: [num(get(r, 10)), num(get(r, 20))], b: [num(get(r, 11)), num(get(r, 21))] }; break;
      case 'LWPOLYLINE': {
        const pts = [];
        for (const [c, v] of r.g) { if (c === 10) pts.push([num(v), 0]); else if (c === 20 && pts.length) pts[pts.length - 1][1] = num(v); }
        e = { type: 'poly', pts, closed: (num(get(r, 70)) & 1) === 1 };
        break;
      }
      case 'POLYLINE': {
        const pts = [];
        let j = i + 1;
        for (; j < recs.length && recs[j].type === 'VERTEX'; j++) pts.push([num(get(recs[j], 10)), num(get(recs[j], 20))]);
        if (recs[j]?.type === 'SEQEND') i = j; else i = j - 1;
        e = { type: 'poly', pts, closed: (num(get(r, 70)) & 1) === 1 };
        break;
      }
      case 'CIRCLE': e = { type: 'circle', c: [num(get(r, 10)), num(get(r, 20))], r: num(get(r, 40)) }; break;
      case 'ARC': e = { type: 'arc', c: [num(get(r, 10)), num(get(r, 20))], r: num(get(r, 40)), a0: num(get(r, 50)), a1: num(get(r, 51)) }; break;
      case 'TEXT': {
        const aligned = num(get(r, 72)) || num(get(r, 73));
        const p = aligned && get(r, 11) !== undefined ? [num(get(r, 11)), num(get(r, 21))] : [num(get(r, 10)), num(get(r, 20))];
        e = { type: 'text', p, h: num(get(r, 40)) || 1, rot: num(get(r, 50)), text: String(get(r, 1) ?? '').trim() };
        break;
      }
      case 'MTEXT': {
        let s = '';
        for (const [c, v] of r.g) if (c === 3) s += v;
        s += get(r, 1) ?? '';
        e = { type: 'text', p: [num(get(r, 10)), num(get(r, 20))], h: num(get(r, 40)) || 1, rot: num(get(r, 50)), text: cleanMtext(s) };
        break;
      }
      case 'INSERT': {
        e = { type: 'insert', name: get(r, 2) || '', p: [num(get(r, 10)), num(get(r, 20))], sx: get(r, 41) !== undefined ? num(get(r, 41)) : 1, sy: get(r, 42) !== undefined ? num(get(r, 42)) : 1, rot: num(get(r, 50)), attribs: {} };
        if (num(get(r, 66)) === 1) {
          let j = i + 1;
          for (; j < recs.length && recs[j].type === 'ATTRIB'; j++) { const tag = get(recs[j], 2); if (tag) e.attribs[tag.toUpperCase()] = String(get(recs[j], 1) ?? '').trim(); }
          if (recs[j]?.type === 'SEQEND') i = j; else i = j - 1;
        }
        owner = e;
        break;
      }
      case 'ATTRIB': if (owner) { const tag = get(r, 2); if (tag) owner.attribs[tag.toUpperCase()] = String(get(r, 1) ?? '').trim(); } continue;
      case 'SEQEND': case 'VERTEX': case 'ATTDEF': continue;
      default: doc.skipped[r.type] = (doc.skipped[r.type] || 0) + 1; continue;
    }
    e.layer = layer;
    target().push(e);
    if (!block) doc.layers[layer] = (doc.layers[layer] || 0) + 1;
    if (++count > LIMITS.entities) throw fail('dxf_too_complex');
  }
  return doc;
}

// ---- Geometry ----
const rad = (d) => (d * Math.PI) / 180;
export function arcPoints(c, r, a0, a1, segs = 24) {
  let span = a1 - a0;
  while (span <= 0) span += 360;
  const n = Math.max(2, Math.ceil((segs * span) / 360));
  return Array.from({ length: n + 1 }, (_, k) => { const a = rad(a0 + (span * k) / n); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
}
export const transformOf = (ins, base = [0, 0]) => {
  const cos = Math.cos(rad(ins.rot)), sin = Math.sin(rad(ins.rot));
  return ([x, y]) => { const lx = (x - base[0]) * ins.sx, ly = (y - base[1]) * ins.sy; return [ins.p[0] + lx * cos - ly * sin, ins.p[1] + lx * sin + ly * cos]; };
};
const compose = (outer, inner) => (pt) => outer(inner(pt));

// World entities: inserts expanded (depth-limited); arcs/circles become polylines so any transform applies.
// Entities on block layer "0" inherit the insert's layer (DXF rule). `insertId` marks parts of a top-level insert.
export function flatten(doc) {
  const out = [];
  const walk = (ents, tf, rot, scale, layerOverride, depth, insertId) => {
    for (const e of ents) {
      const layer = e.layer === '0' && layerOverride ? layerOverride : e.layer;
      if (e.type === 'insert') {
        const b = doc.blocks[e.name];
        if (!b || depth >= LIMITS.depth) continue;
        walk(b.entities, compose(tf, transformOf(e, b.base)), rot + e.rot, scale * Math.abs(e.sy || 1), layer, depth + 1, insertId ?? e);
        continue;
      }
      let x;
      if (e.type === 'line') x = { type: 'poly', pts: [tf(e.a), tf(e.b)], closed: false };
      else if (e.type === 'poly') x = { type: 'poly', pts: e.pts.map(tf), closed: e.closed };
      else if (e.type === 'circle') x = { type: 'poly', pts: arcPoints(e.c, e.r, 0, 360).slice(0, -1).map(tf), closed: true };
      else if (e.type === 'arc') x = { type: 'poly', pts: arcPoints(e.c, e.r, e.a0, e.a1).map(tf), closed: false };
      else if (e.type === 'text') x = { type: 'text', p: tf(e.p), h: e.h * scale, rot: e.rot + rot, text: e.text };
      if (!x) continue;
      x.layer = layer;
      if (insertId) x.insert = insertId;
      out.push(x);
      if (out.length > LIMITS.entities) throw fail('dxf_too_complex');
    }
  };
  walk(doc.entities, (p) => p, 0, 1, null, 0, null);
  return out;
}

export function bbox(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}
export const entityPoints = (e) => (e.type === 'text' ? [e.p] : e.pts);
export const centroid = (pts) => { const b = bbox(pts); return b ? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] : [0, 0]; };
export function insidePoly([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---- SVG (generated; text escaped, no scripts). Y axis flipped to screen coordinates. ----
const xesc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function toSvg(world, { highlight = new Set(), maxEntities = 60000 } = {}) {
  const pts = [];
  for (const e of world) for (const p of entityPoints(e)) pts.push(p);
  const b = bbox(pts) || { x0: 0, y0: 0, x1: 1, y1: 1 };
  const w = Math.max(b.x1 - b.x0, 1e-6), h = Math.max(b.y1 - b.y0, 1e-6);
  const pad = Math.max(w, h) * 0.02;
  const f = (v) => Math.round(v * 100) / 100;
  const X = (x) => f(x - b.x0 + pad), Y = (y) => f(b.y1 - y + pad);
  const parts = [];
  for (const e of world.slice(0, maxEntities)) {
    const cls = highlight.has(e.layer) ? 'hl' : 'ln';
    if (e.type === 'poly') {
      const d = e.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
      parts.push(e.closed ? `<polygon class="${cls}" points="${d}"/>` : `<polyline class="${cls}" points="${d}"/>`);
    } else if (e.type === 'text' && e.text) {
      parts.push(`<text class="tx" x="${X(e.p[0])}" y="${Y(e.p[1])}" font-size="${f(e.h)}"${e.rot ? ` transform="rotate(${f(-e.rot)} ${X(e.p[0])} ${Y(e.p[1])})"` : ''}>${xesc(e.text)}</text>`);
    }
  }
  const vw = f(w + pad * 2), vh = f(h + pad * 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${Math.min(2000, Math.round(vw))}" height="${Math.round((Math.min(2000, vw) * vh) / vw)}">`
    + '<style>.ln{fill:none;stroke:#52525b;stroke-width:1px;vector-effect:non-scaling-stroke}.hl{fill:rgba(37,99,235,.12);stroke:#2563eb;stroke-width:1.5px;vector-effect:non-scaling-stroke}.tx{fill:#18181b;font-family:sans-serif}</style>'
    + `<rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`;
}
