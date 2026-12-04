// DXF layout → table / zone locations (V2.6). Pure. Geometry stays in drawing units, relative to the drawing.
import { flatten, bbox, centroid, insidePoly, transformOf } from '../core/dxf.js';
import * as H from './hierarchy.js';
import { CODE } from './imports.js';

const up = (v) => String(v || '').trim().toUpperCase();
const r3 = (v) => Math.round(v * 1000) / 1000;
const area = (pts) => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(a / 2); };

// Layers with at least one closed outline or insert (candidate table / zone layers), and attribute tags seen.
export function describe(doc) {
  const layers = new Map();
  const tags = new Set();
  const bump = (l, k) => { if (!layers.has(l)) layers.set(l, { name: l, outlines: 0, inserts: 0, texts: 0 }); layers.get(l)[k]++; };
  for (const e of doc.entities) {
    if (e.type === 'poly' && e.closed && e.pts.length >= 3) bump(e.layer, 'outlines');
    else if (e.type === 'insert') { bump(e.layer, 'inserts'); for (const k of Object.keys(e.attribs)) tags.add(k); }
    else if (e.type === 'text') bump(e.layer, 'texts');
  }
  return { layers: [...layers.values()].sort((a, b) => (b.outlines + b.inserts) - (a.outlines + a.inserts) || a.name.localeCompare(b.name)), tags: [...tags].sort() };
}

// Insert footprint: block bbox (in block coordinates) transformed → 4-corner outline.
function insertOutline(doc, ins) {
  const b = doc.blocks[ins.name];
  if (!b) return null;
  const pts = [];
  const walk = (ents, tf, depth) => {
    for (const e of ents) {
      if (e.type === 'insert') { const bb = doc.blocks[e.name]; if (bb && depth < 8) walk(bb.entities, (p) => tf(transformOf(e, bb.base)(p)), depth + 1); continue; }
      if (e.type === 'text') continue;
      const src = e.type === 'line' ? [e.a, e.b] : e.type === 'poly' ? e.pts : e.type === 'circle' || e.type === 'arc' ? [[e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]] : [];
      for (const p of src) pts.push(tf(p));
    }
  };
  walk(b.entities, (p) => p, 0);
  const bb = bbox(pts); // block space; corners are transformed below
  if (!bb) return null;
  const tf = transformOf(ins, b.base);
  return [[bb.x0, bb.y0], [bb.x1, bb.y0], [bb.x1, bb.y1], [bb.x0, bb.y1]].map(tf);
}

// Spatial grid for label lookup (texts by point).
function grid(texts, cell) {
  const g = new Map();
  const key = (x, y) => `${Math.floor(x / cell)}|${Math.floor(y / cell)}`;
  for (const t of texts) { const k = key(t.p[0], t.p[1]); if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
  return (b) => {
    const out = [];
    for (let x = Math.floor(b.x0 / cell); x <= Math.floor(b.x1 / cell); x++) for (let y = Math.floor(b.y0 / cell); y <= Math.floor(b.y1 / cell); y++) out.push(...(g.get(`${x}|${y}`) || []));
    return out;
  };
}

// opts: { tableLayer, labelSource: 'text' | 'attrib:TAG', textLayer?: string|null, zoneLayer?: string|null }
export function extract(doc, opts) {
  const world = flatten(doc);
  const texts = world.filter((e) => e.type === 'text' && e.text && (!opts.textLayer || e.layer === opts.textLayer));
  const candidates = [];
  for (const e of doc.entities) {
    if (e.layer !== opts.tableLayer) continue;
    if (e.type === 'poly' && e.closed && e.pts.length >= 3) candidates.push({ shape: e.pts, attribs: {} });
    else if (e.type === 'insert') { const shape = insertOutline(doc, e); if (shape) candidates.push({ shape, attribs: e.attribs }); }
  }
  const sizes = candidates.map((c) => { const b = bbox(c.shape); return Math.max(b.x1 - b.x0, b.y1 - b.y0); }).sort((a, b) => a - b);
  const cell = Math.max(sizes[Math.floor(sizes.length / 2)] || 1, 1e-6);
  const near = grid(texts, cell);
  const used = new Set();
  const labelFor = (shape, attribs) => {
    if (opts.labelSource?.startsWith('attrib:')) return attribs[opts.labelSource.slice(7)] || '';
    const b = bbox(shape);
    const c = centroid(shape);
    let best = null, bd = Infinity;
    for (const t of near(b)) {
      if (!insidePoly(t.p, shape)) continue;
      const d = (t.p[0] - c[0]) ** 2 + (t.p[1] - c[1]) ** 2;
      if (d < bd) { bd = d; best = t; }
    }
    if (best) used.add(best);
    return best ? best.text : '';
  };
  const tables = candidates.map((c) => {
    const [x, y] = centroid(c.shape);
    return { kind: 'table', label: labelFor(c.shape, c.attribs), x: r3(x), y: r3(y), shape: c.shape.map(([a, b]) => [r3(a), r3(b)]) };
  });
  const zones = [];
  if (opts.zoneLayer) {
    for (const e of doc.entities) {
      if (e.layer !== opts.zoneLayer || e.type !== 'poly' || !e.closed || e.pts.length < 3) continue;
      // Zone label: the largest text inside the zone that is not a table label.
      const inside = texts.filter((t) => !used.has(t) && insidePoly(t.p, e.pts)).sort((a, b) => b.h - a.h);
      const [x, y] = centroid(e.pts);
      zones.push({ kind: 'zone', label: inside[0]?.text || '', x: r3(x), y: r3(y), shape: e.pts.map(([a, b]) => [r3(a), r3(b)]), area: area(e.pts) });
    }
    for (const t of tables) {
      const z = zones.filter((zn) => insidePoly([t.x, t.y], zn.shape)).sort((a, b) => a.area - b.area)[0];
      t.zoneLabel = z?.label || '';
    }
  }
  return { tables, zones: zones.map(({ area: _a, ...z }) => z), world };
}

// Label → location code: plant prefix added when missing.
export const codeFor = (site, label) => { const c = up(label).replace(/\s+/g, '-'); return !c ? '' : c.startsWith(`${up(site.code)}-`) ? c : `${up(site.code)}-${c}`; };

// Rows: { kind, label, x, y, shape, zoneLabel?, excluded } → adds code, locationId, stringId, parent zone code, issues.
export function validateLayout(repo, site, rows) {
  const locs = new Map(repo.where('locations', (l) => l.siteId === site.id).map((l) => [up(l.code), l]));
  const strings = new Map(H.subtree(repo, site.id).filter((p) => p.kind === 'string').map((p) => [up(p.code), p]));
  const live = rows.filter((r) => !r.excluded);
  const seen = new Map();
  for (const r of live) { const c = codeFor(site, r.label); if (c) seen.set(`${r.kind}|${c}`, (seen.get(`${r.kind}|${c}`) || 0) + 1); }
  const zoneCodes = new Set(live.filter((r) => r.kind === 'zone').map((r) => codeFor(site, r.label)).filter(Boolean));
  for (const r of rows) {
    const issues = [];
    const err = (code) => issues.push({ field: 'label', code, level: 'error' });
    const warn = (code) => issues.push({ field: 'label', code, level: 'warning' });
    r.code = codeFor(site, r.label);
    r.locationId = null; r.stringId = null;
    if (!r.code) err('label_missing');
    else if (!CODE.test(r.code)) err('invalid_code');
    else if (!r.excluded && seen.get(`${r.kind}|${r.code}`) > 1) err('dup_file');
    else {
      const s = r.kind === 'table' ? strings.get(r.code) || strings.get(r.code.replace(/-T$/, '')) : null;
      const l = locs.get(r.code) || (s ? locs.get(`${up(s.code)}-T`) : null);
      if (l && l.kind !== r.kind) err('code_conflict');
      else {
        r.locationId = l?.id || null;
        r.stringId = s?.id || null;
        if (l) warn(l.shape ? 'layout_replaced' : 'layout_added');
        if (r.kind === 'table' && !s && !l) warn('no_string');
      }
    }
    r.zoneCode = r.kind === 'table' && r.zoneLabel ? codeFor(site, r.zoneLabel) : '';
    if (r.zoneCode && !zoneCodes.has(r.zoneCode) && !locs.has(r.zoneCode)) r.zoneCode = '';
    r.issues = issues;
  }
  return rows;
}
