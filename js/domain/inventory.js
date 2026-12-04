// Quantity is always derived from the movement ledger (receive +, issue −, return +, adjust ±, transfer ∓).
// Company stock sums every movement; warehouse stock sums one warehouse's movements (V2.12).
export const partQty = (repo, partId, warehouseId = null) =>
  repo.where('stockMovements', (m) => m.partId === partId && (!warehouseId || m.warehouseId === warehouseId)).reduce((s, m) => s + m.qty, 0);
export const isLowStock = (repo, part) => partQty(repo, part.id) <= part.minQty;
export const MOVEMENT_KINDS = ['receive', 'issue', 'return', 'adjust', 'transfer_out', 'transfer_in'];
export const CENTRAL_WH = 'wh_main';

export function stockByWarehouse(repo, partId) {
  const m = new Map();
  for (const x of repo.where('stockMovements', (y) => y.partId === partId)) m.set(x.warehouseId, (m.get(x.warehouseId) || 0) + x.qty);
  return m;
}
export const centralWarehouse = (repo) => repo.get('warehouses', CENTRAL_WH) || repo.where('warehouses', (w) => w.kind === 'central' && w.active)[0] || null;
export const activeWarehouses = (repo) => repo.where('warehouses', (w) => w.active).sort((a, b) => (a.kind === 'central' ? -1 : b.kind === 'central' ? 1 : a.code.localeCompare(b.code)));

// Default warehouse for issuing to a WO: the plant's own store when it holds enough, else central.
export function defaultIssueWarehouse(repo, partId, siteId, qty = 1) {
  const store = repo.where('warehouses', (w) => w.active && w.kind === 'site' && w.siteId === siteId)[0];
  if (store && partQty(repo, partId, store.id) >= qty) return store.id;
  return centralWarehouse(repo)?.id || store?.id || null;
}

// Compatible with a model: listed, or universal (empty list).
export const isCompatible = (part, modelId) => !part.compatibleModelIds?.length || (!!modelId && part.compatibleModelIds.includes(modelId));
export const isUniversal = (part) => !part.compatibleModelIds?.length;

// Net quantity of a part issued to a WO (issues minus returns).
export const netIssued = (repo, woId, partId) => -repo.where('stockMovements', (m) => m.workOrderId === woId && m.partId === partId && (m.kind === 'issue' || m.kind === 'return')).reduce((s, m) => s + m.qty, 0);

// Consumption (issues − returns) in [from, to] dates, optionally for one plant, grouped by part | site | model.
export function consumption(repo, { from, to, siteId = null, groupBy = 'part' }) {
  const rows = new Map();
  for (const m of repo.all('stockMovements')) {
    if (m.kind !== 'issue' && m.kind !== 'return') continue;
    const d = String(m.at).slice(0, 10);
    if ((from && d < from) || (to && d > to)) continue;
    if (siteId && m.siteId !== siteId) continue;
    const eq = m.equipmentId ? repo.get('equipment', m.equipmentId) : null;
    const key = groupBy === 'site' ? m.siteId || '—' : groupBy === 'model' ? eq?.modelId || '—' : m.partId;
    const r = rows.get(key) || { key, qty: 0, value: 0, wos: new Set(), parts: new Set() };
    r.qty += -m.qty;
    r.value += -m.qty * (m.unitCost || 0);
    if (m.workOrderId) r.wos.add(m.workOrderId);
    r.parts.add(m.partId);
    rows.set(key, r);
  }
  return [...rows.values()].filter((r) => r.qty !== 0).map((r) => ({ ...r, wos: r.wos.size, parts: r.parts.size })).sort((a, b) => b.value - a.value);
}
