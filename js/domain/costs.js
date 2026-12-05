import { ancestors } from './hierarchy.js';
import { faultCategory } from './workorders.js';

// V2.16 maintenance costs. Cost = labour + parts + external + replacement − warranty credit.
// `purchase` lines (stock bought through POs) are excluded: parts count when issued to a work order.
export const COST_KINDS = ['labour', 'part', 'external', 'replacement'];
export const CREDIT = 'warranty_credit';
export const GROUPS = ['site', 'block', 'equipment', 'type', 'category', 'tech'];
export const RANGES = ['last12', 'month', 'quarter', 'year', 'all'];

// Every counted line, enriched through its work order. Hierarchy lookups are cached per build.
export function costRows(repo) {
  const woCache = new Map();
  const blockCache = new Map();
  const blockOf = (positionId) => {
    if (!positionId) return null;
    if (!blockCache.has(positionId)) {
      const p = repo.get('positions', positionId);
      const chain = [...ancestors(repo, positionId), p].filter(Boolean);
      blockCache.set(positionId, chain.find((x) => x.kind === 'block')?.id || null);
    }
    return blockCache.get(positionId);
  };
  const wo = (id) => {
    if (!woCache.has(id)) {
      const w = repo.get('workOrders', id);
      woCache.set(id, w ? {
        woId: w.id, number: w.number, status: w.status, type: w.type, siteId: w.siteId || null, positionId: w.positionId || null,
        blockId: blockOf(w.positionId), equipmentId: w.equipmentId || null, assigneeId: w.assigneeId || null, category: faultCategory(repo, w),
      } : null);
    }
    return woCache.get(id);
  };
  const rows = [];
  for (const c of repo.all('costLines')) {
    if (!c.workOrderId || (!COST_KINDS.includes(c.kind) && c.kind !== CREDIT)) continue;
    const w = wo(c.workOrderId);
    if (!w) continue;
    rows.push({ ...w, id: c.id, kind: c.kind, amount: c.amount || 0, hours: c.hours || 0, date: c.date || String(c.createdAt || '').slice(0, 10), userId: c.userId || null, note: c.note || '' });
  }
  return rows;
}

// filters: {site, eq (asset code or id), from, to (inclusive dates), type, tech, status}
export function applyFilters(repo, rows, f = {}) {
  const eq = f.eq ? repo.all('equipment').find((e) => e.id === f.eq || e.assetCode === f.eq)?.id || '__none__' : null;
  const catOf = (id) => { const e = id && repo.get('equipment', id); return e ? repo.get('equipmentTypes', repo.get('models', e.modelId)?.typeId)?.category || 'other' : null; };
  return rows.filter((r) => (!f.site || r.siteId === f.site) && (!eq || r.equipmentId === eq) && (!f.cat || catOf(r.equipmentId) === f.cat) && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to)
    && (!f.type || r.type === f.type) && (!f.tech || r.assigneeId === f.tech) && (!f.status || r.status === f.status));
}

export function totals(rows) {
  const t = { labour: 0, part: 0, external: 0, replacement: 0, credit: 0, gross: 0, net: 0, hours: 0, wos: 0 };
  const wos = new Set();
  for (const r of rows) {
    if (r.kind === CREDIT) t.credit += -r.amount;
    else { t[r.kind] += r.amount; t.gross += r.amount; }
    t.hours += r.kind === 'labour' ? r.hours : 0;
    wos.add(r.woId);
  }
  t.net = t.gross - t.credit;
  t.wos = wos.size;
  return t;
}

const KEY = { site: 'siteId', block: 'blockId', equipment: 'equipmentId', type: 'type', category: 'category', tech: 'assigneeId' };
export function groupBy(rows, by) {
  const m = new Map();
  for (const r of rows) {
    const k = r[KEY[by]] ?? '';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return [...m].map(([key, rs]) => ({ key, ...totals(rs) })).sort((a, b) => b.net - a.net || String(a.key).localeCompare(String(b.key)));
}

export function labourByUser(rows) {
  const m = new Map();
  for (const r of rows) {
    if (r.kind !== 'labour') continue;
    const k = r.userId || '';
    const x = m.get(k) || { key: k, hours: 0, amount: 0, wos: new Set() };
    x.hours += r.hours; x.amount += r.amount; x.wos.add(r.woId);
    m.set(k, x);
  }
  return [...m.values()].map((x) => ({ ...x, wos: x.wos.size })).sort((a, b) => b.amount - a.amount);
}

// Contiguous months (YYYY-MM) from `from` to `to`, each with the totals of its rows.
export function monthly(rows, from, to) {
  const first = from || rows.reduce((m, r) => (!m || r.date < m ? r.date : m), '') || to;
  const out = [];
  if (!first || !to) return out;
  let [y, mo] = first.slice(0, 7).split('-').map(Number);
  const [ey, em] = to.slice(0, 7).split('-').map(Number);
  const by = new Map();
  for (const r of rows) { const k = r.date.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  while (y < ey || (y === ey && mo <= em)) {
    const k = `${y}-${String(mo).padStart(2, '0')}`;
    out.push({ month: k, ...totals(by.get(k) || []) });
    if (++mo > 12) { mo = 1; y++; }
  }
  return out;
}

// {from, to} for a preset relative to today ('' = unbounded).
export function presetRange(range, today) {
  const y = Number(today.slice(0, 4));
  const mo = Number(today.slice(5, 7));
  if (range === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  if (range === 'quarter') { const qm = Math.floor((mo - 1) / 3) * 3 + 1; return { from: `${y}-${String(qm).padStart(2, '0')}-01`, to: today }; }
  if (range === 'year') return { from: `${y}-01-01`, to: today };
  if (range === 'all') return { from: '', to: '' };
  return { from: `${mo === 12 ? y : y - 1}-${String(mo === 12 ? 1 : mo + 1).padStart(2, '0')}-01`, to: today };
}

// Resolves a report query (range preset or custom from/to) into concrete filters.
export function filtersFromQuery(q, today) {
  const custom = q.from || q.to;
  const range = RANGES.includes(q.range) ? q.range : 'last12';
  const r = custom ? { from: q.from || '', to: q.to || '' } : presetRange(range, today);
  return { site: q.site || '', eq: q.eq || '', cat: q.cat || '', type: q.type || '', tech: q.tech || '', status: q.status || '', from: r.from, to: r.to, range: custom ? 'custom' : range };
}

export const costOf = (repo, filter) => totals(applyFilters(repo, costRows(repo), filter));

// V4.15 comparison with the period just before (same length). Only for periods with a start date. Every figure is a sum of recorded
// cost lines; nothing is estimated here.
export function comparison(repo, f, today) {
  if (!f.from) return null;
  const to = f.to || today;
  const days = Math.round((Date.parse(to) - Date.parse(f.from)) / 86400000) + 1;
  const prevTo = new Date(Date.parse(f.from) - 86400000).toISOString().slice(0, 10);
  const prevFrom = new Date(Date.parse(f.from) - days * 86400000).toISOString().slice(0, 10);
  const all = costRows(repo);
  const cur = applyFilters(repo, all, { ...f, from: f.from, to });
  const prev = applyFilters(repo, all, { ...f, from: prevFrom, to: prevTo });
  const split = (rows) => ({ preventive: totals(rows.filter((r) => r.type === 'preventive')).net, corrective: totals(rows.filter((r) => r.type === 'corrective')).net, other: totals(rows.filter((r) => r.type !== 'preventive' && r.type !== 'corrective')).net });
  const pct = (a, b) => (b ? Math.round(((a - b) / Math.abs(b)) * 1000) / 10 : null);
  const c = totals(cur), p = totals(prev);
  return { range: { from: f.from, to, prevFrom, prevTo, days }, current: c, previous: p, split: { current: split(cur), previous: split(prev) },
    delta: Object.fromEntries(['labour', 'part', 'external', 'replacement', 'credit', 'net'].map((k) => [k, { abs: c[k] - p[k], pct: pct(c[k], p[k]) }])) };
}
