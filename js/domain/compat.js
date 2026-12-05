// V4.13 parts and equipment compatibility. A part is "confirmed" for a model only when someone recorded the source of that
// statement. Legacy links with no source are "unverified". "No compatibility defined" is never shown as compatible.
export const STATUSES = ['confirmed', 'unverified', 'incompatible'];
export const compatId = (partId, modelId) => `pc_${partId}_${modelId}`;
export const compatOf = (repo, part) => {
  const recs = repo.where('partCompat', (c) => c.partId === part.id);
  const rows = recs.map((c) => ({ ...c, model: repo.get('models', c.modelId) }));
  // a model listed on the part but without a record (older data) is unverified
  for (const id of part.compatibleModelIds || []) if (!recs.some((c) => c.modelId === id) && repo.get('models', id)) rows.push({ id: compatId(part.id, id), partId: part.id, modelId: id, status: 'unverified', source: '', model: repo.get('models', id), history: [] });
  return rows.filter((r) => r.model).sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || `${a.model.manufacturer}${a.model.model}`.localeCompare(`${b.model.manufacturer}${b.model.model}`));
};
export const statusFor = (repo, part, modelId) => compatOf(repo, part).find((r) => r.modelId === modelId)?.status || 'undefined';
// Parts that fit a model, with how sure we are and what is in stock. Incompatible and undefined parts are not offered.
export function partsForModel(repo, modelId, qtyOf) {
  return repo.all('parts').map((p) => ({ part: p, status: statusFor(repo, p, modelId) })).filter((x) => x.status === 'confirmed' || x.status === 'unverified')
    .map((x) => ({ ...x, qty: qtyOf(x.part.id) })).sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.part.name.localeCompare(b.part.name));
}
export function usageHistory(repo, partId) {
  const by = new Map();
  for (const m of repo.where('stockMovements', (x) => x.partId === partId && x.workOrderId && (x.kind === 'issue' || x.kind === 'return'))) by.set(m.workOrderId, (by.get(m.workOrderId) || 0) - m.qty);
  return [...by].filter(([, q]) => q > 0).map(([woId, qty]) => ({ wo: repo.get('workOrders', woId), qty })).filter((x) => x.wo).sort((a, b) => (b.wo.completedAt || b.wo.reportedAt).localeCompare(a.wo.completedAt || a.wo.reportedAt));
}
