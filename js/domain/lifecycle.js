// V2.7 lifecycle states (where a unit is in its life); condition (status) is a separate field.
export const LIFECYCLE_STATES = ['registered', 'installed', 'removed', 'replaced', 'rma', 'scrapped', 'retired'];
export const INSTALLABLE_FROM = ['registered', 'removed', 'replaced', 'rma'];
export const REMOVE_DISPOSITIONS = ['registered', 'removed', 'rma', 'scrapped'];
export const FINAL = ['scrapped', 'retired'];
export const WARRANTY_SOON_DAYS = 90;

// active | expiring (≤ 90 days) | expired | unknown
export function warrantyState(eq, today) {
  if (!eq?.warrantyEnd) return 'unknown';
  if (eq.warrantyEnd < today) return 'expired';
  const days = Math.round((Date.parse(eq.warrantyEnd) - Date.parse(today)) / 86400000);
  return days <= WARRANTY_SOON_DAYS ? 'expiring' : 'active';
}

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
  for (const wo of repo.where('workOrders', (w) => w.equipmentId === equipmentId && ['completed', 'closed'].includes(w.status) && w.completedAt)) {
    ev.push({ at: wo.completedAt, kind: wo.type === 'inspection_followup' ? 'inspected' : 'repaired', woId: wo.id, number: wo.number, remedyCode: wo.remedyCode });
  }
  for (const a of repo.where('audit', (x) => x.entityId === equipmentId)) {
    if (a.action === 'equipment.setStatus') ev.push({ at: a.at, kind: 'status', from: a.before?.status, to: a.after?.status, actorId: a.actorId, reason: a.reason });
    if (a.action === 'equipment.register') ev.push({ at: a.at, kind: 'registered', actorId: a.actorId });
    if (a.action === 'equipment.commission') ev.push({ at: a.at, kind: 'commissioned', date: a.after?.commissionedAt, actorId: a.actorId });
    if (a.action === 'equipment.remove') ev.push({ at: a.at, kind: 'disposition', disposition: a.after?.lifecycle, actorId: a.actorId, reason: a.reason });
    if (a.action === 'equipment.retire') ev.push({ at: a.at, kind: 'retired', actorId: a.actorId, reason: a.reason });
    if (a.action === 'equipment.update' && a.after && 'serial' in a.after) ev.push({ at: a.at, kind: 'serial', from: a.before?.serial, to: a.after.serial, actorId: a.actorId });
  }
  for (const c of repo.where('warrantyClaims', (x) => x.equipmentId === equipmentId)) {
    for (const h of c.history) ev.push({ at: h.at, kind: 'warranty', status: h.status, claimId: c.id, workOrderId: c.workOrderId });
  }
  return ev.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
