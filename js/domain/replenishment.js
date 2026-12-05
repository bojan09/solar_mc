import { partQty } from './inventory.js';
import { onOrderQty, reorderQty } from './purchasing.js';

// V4.14 internal replenishment. Nothing here orders anything: a request is approved, then becomes a DRAFT purchase order that the
// Owner still places by hand.
export const PR_STATUSES = ['pending', 'approved', 'rejected', 'converted'];
export const prNumber = (repo) => `PR-${String(1 + Math.max(0, ...repo.all('purchaseRequests').map((r) => Number(String(r.number).replace(/\D/g, '')) || 0))).padStart(5, '0')}`;
export const pendingFor = (repo, partId) => repo.where('purchaseRequests', (r) => r.partId === partId && ['pending', 'approved'].includes(r.status))[0] || null;

export function needsReplenishment(repo) {
  return repo.all('parts').map((p) => ({ part: p, qty: partQty(repo, p.id), onOrder: onOrderQty(repo, p.id), suggested: reorderQty(repo, p), request: pendingFor(repo, p.id) }))
    .filter((x) => x.qty <= x.part.minQty).sort((a, b) => a.part.criticality.localeCompare(b.part.criticality) || a.qty - b.qty || a.part.name.localeCompare(b.part.name));
}
// Value of stock at the current catalogue cost (an estimate of value, not an accounting figure).
export function valuation(repo) {
  const byWh = new Map(), byCat = new Map();
  let total = 0;
  for (const m of repo.all('stockMovements')) {
    const p = repo.get('parts', m.partId); if (!p) continue;
    const v = m.qty * p.unitCost;
    byWh.set(m.warehouseId, (byWh.get(m.warehouseId) || 0) + v); byCat.set(p.category, (byCat.get(p.category) || 0) + v); total += v;
  }
  return { total, byWarehouse: [...byWh].map(([id, value]) => ({ warehouse: repo.get('warehouses', id), value })).filter((x) => x.warehouse).sort((a, b) => b.value - a.value), byCategory: [...byCat].map(([category, value]) => ({ category, value })).sort((a, b) => b.value - a.value) };
}
// Parts issued to work orders in a period (net of returns). Cost uses the unit cost recorded on each movement: a recorded figure.
export function consumption(repo, from, to) {
  const by = new Map();
  for (const m of repo.all('stockMovements')) {
    if (m.kind !== 'issue' && m.kind !== 'return') continue;
    const d = m.at.slice(0, 10); if ((from && d < from) || (to && d > to)) continue;
    const x = by.get(m.partId) || { partId: m.partId, qty: 0, cost: 0, wos: new Set() };
    x.qty -= m.qty; x.cost -= m.qty * (m.unitCost || 0); if (m.workOrderId) x.wos.add(m.workOrderId);
    by.set(m.partId, x);
  }
  return [...by.values()].filter((x) => x.qty > 0).map((x) => ({ ...x, part: repo.get('parts', x.partId), wos: x.wos.size })).filter((x) => x.part).sort((a, b) => b.cost - a.cost);
}
