// Chronological lifecycle of one physical unit, derived from installations, WOs, audits and claims.
const IN = { initial: 'installed', new: 'installed', replacement: 'installed', transfer: 'transferred' };

export function lifecycleEvents(repo, equipmentId) {
  const eq = repo.get('equipment', equipmentId);
  if (!eq) return [];
  const ev = [];
  for (const i of repo.where('installations', (x) => x.equipmentId === equipmentId)) {
    const code = repo.get('positions', i.positionId)?.code;
    ev.push({ at: i.from, kind: IN[i.reason] || 'installed', positionId: i.positionId, code, replacesId: i.reason === 'replacement' ? eq.replacesId : null });
    if (i.to) ev.push({ at: i.to, kind: i.endReason === 'replaced' ? 'replaced' : 'removed', positionId: i.positionId, code, disposition: i.endReason === 'replaced' ? eq.lifecycle : null, replacedById: i.endReason === 'replaced' ? eq.replacedById : null });
  }
  for (const wo of repo.where('workOrders', (w) => w.equipmentId === equipmentId && w.status === 'completed')) {
    ev.push({ at: wo.completedAt, kind: wo.type === 'inspection_followup' ? 'inspected' : 'repaired', woId: wo.id, number: wo.number, remedyCode: wo.remedyCode });
  }
  for (const a of repo.where('audit', (x) => x.entityId === equipmentId && x.action === 'equipment.setStatus')) {
    ev.push({ at: a.at, kind: 'status', from: a.before?.status, to: a.after?.status, actorId: a.actorId, reason: a.reason });
  }
  for (const c of repo.where('warrantyClaims', (x) => x.equipmentId === equipmentId)) {
    for (const h of c.history) ev.push({ at: h.at, kind: 'warranty', status: h.status, claimId: c.id, workOrderId: c.workOrderId });
  }
  return ev.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
