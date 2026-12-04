import { canSee } from './documents.js';
// Application-wide search (pure). Ranking: exact identifier > identifier prefix > identifier substring > text match.
// Identifiers are codes, numbers, serials and part numbers; text is names and titles.
export const SEARCH_TYPES = [
  { type: 'position', collection: 'positions', ids: (r) => [r.code], text: (r) => [r.name], skip: (r) => r.decommissioned },
  { type: 'equipment', collection: 'equipment', ids: (r) => [r.serial, r.assetCode], text: () => [] },
  { type: 'workOrder', collection: 'workOrders', ids: (r) => [r.number], text: (r) => [r.title] },
  { type: 'inspection', collection: 'inspections', ids: (r) => [r.number], text: (r) => [r.templateName] },
  { type: 'part', collection: 'parts', ids: (r) => [r.partNumber], text: (r) => [r.name, r.manufacturer] },
  { type: 'supplier', collection: 'suppliers', ids: () => [], text: (r) => [r.name, r.contact] },
  { type: 'purchaseOrder', collection: 'purchaseOrders', ids: (r) => [r.number], text: () => [] },
  { type: 'document', collection: 'documents', ids: (r) => [r.number], text: (r) => [r.title, r.name, ...(r.tags || [])], skip: (r, user) => r.current === false || !canSee(r, user) },
  { type: 'user', collection: 'users', ids: (r) => [r.email], text: (r) => [r.name] },
];

const norm = (s) => String(s ?? '').toLocaleLowerCase('mk').normalize('NFC').trim();
function scoreOf(values, q, exact, prefix, sub) {
  let best = 0;
  for (const v of values) {
    const h = norm(v);
    if (!h) continue;
    const s = h === q ? exact : h.startsWith(q) ? prefix : h.includes(q) ? sub : 0;
    if (s > best) best = s;
  }
  return best;
}

// → [{ type, total, items: [{ record, score }] }] for types with matches, best first. Queries under 2 characters return [].
export function search(repo, query, { limit = 20, types = null, user = null } = {}) {
  const q = norm(query);
  if (q.length < 2) return [];
  const out = [];
  for (const src of SEARCH_TYPES) {
    if (types && !types.includes(src.type)) continue;
    const hits = [];
    for (const r of repo.all(src.collection)) {
      if (src.skip?.(r, user)) continue;
      const score = Math.max(scoreOf(src.ids(r), q, 100, 60, 30), scoreOf(src.text(r), q, 40, 20, 10));
      if (score) hits.push({ record: r, score });
    }
    if (!hits.length) continue;
    hits.sort((a, b) => b.score - a.score || String(src.ids(a.record)[0] ?? src.text(a.record)[0]).localeCompare(String(src.ids(b.record)[0] ?? src.text(b.record)[0]), undefined, { numeric: true }));
    out.push({ type: src.type, total: hits.length, best: hits[0].score, items: hits.slice(0, limit) });
  }
  return out.sort((a, b) => b.best - a.best);
}
