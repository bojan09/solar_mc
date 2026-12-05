import * as H from './hierarchy.js';
import { acKw } from './plants.js';
import { isActive, isOverdue } from './workorders.js';
import { isOccOverdue, isOccOpen } from './pm.js';
import { FAULT_OPEN } from './faults.js';

// V4.3 multi-site overview: every figure is counted from registered records, per plant, with filters.
export const MAINT = ['ok', 'attention', 'overdue'];
const inRange = (iso, from, to) => (!from || String(iso).slice(0, 10) >= from) && (!to || String(iso).slice(0, 10) <= to);
export const categoryOf = (repo, e) => repo.get('equipmentTypes', repo.get('models', e.modelId)?.typeId)?.category || 'other';

export function plantRow(repo, site, f, today) {
  const tree = H.subtree(repo, site.id);
  const ids = new Set(tree.map((p) => p.id));
  const units = [];
  for (const p of tree) { const e = H.currentEquipment(repo, p.id); if (e && (!f.category || categoryOf(repo, e) === f.category) && (!f.status || e.status === f.status)) units.push(e); }
  const by = {};
  for (const e of units) by[e.status] = (by[e.status] || 0) + 1;
  const wos = repo.where('workOrders', (w) => ids.has(w.positionId) && inRange(w.reportedAt, f.from, f.to));
  const active = wos.filter(isActive);
  const overdueWo = active.filter((w) => isOverdue(w, today)).length;
  const posIds = ids;
  const occ = repo.where('pmOccurrences', (o) => isOccOpen(o) && posIds.has(o.positionId || o.targetId));
  const overduePm = occ.filter((o) => isOccOverdue(o, today)).length;
  const openFaults = repo.where('faults', (x) => ids.has(x.positionId) && FAULT_OPEN.includes(x.status) && inRange(x.createdAt, f.from, f.to)).length;
  const maint = overdueWo || overduePm ? 'overdue' : active.length || openFaults ? 'attention' : 'ok';
  return { site, dcKwp: H.kwp(repo, site.id), acKw: acKw(repo, site.id), units: units.length, by, activeWo: active.length, overdueWo, overduePm, openFaults, maint,
    faulty: by.not_working || 0, underMaintenance: by.in_maintenance || 0, operational: by.operational || 0 };
}

export function overview(repo, f = {}, today = '') {
  const sites = repo.where('positions', (p) => p.kind === 'site' && (!f.siteId || p.id === f.siteId)).sort((a, b) => a.code.localeCompare(b.code));
  let rows = sites.map((s) => plantRow(repo, s, f, today));
  if (f.maint) rows = rows.filter((r) => r.maint === f.maint);
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  return { rows, totals: { plants: rows.length, dcKwp: sum('dcKwp'), acKw: sum('acKw'), units: sum('units'), operational: sum('operational'), faulty: sum('faulty'), underMaintenance: sum('underMaintenance'), activeWo: sum('activeWo'), overdueWo: sum('overdueWo'), overduePm: sum('overduePm'), openFaults: sum('openFaults') } };
}
