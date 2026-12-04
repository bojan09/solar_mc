import { PERMIT_ITEMS } from '../domain/workorders.js';

// SYNTHETIC (seed v16): Марија's accepted WO is in progress since 07:30 today with a running timer,
// so the technician workbench shows a current job on first sign-in.
export function addWorkbenchDemo({ C, today }) {
  const wo = C.workOrders.filter((w) => w.assigneeId === 'usr_e1' && w.status === 'accepted').sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  if (!wo) return;
  const at = `${today}T07:30:00.000Z`;
  Object.assign(wo, { status: 'in_progress', startedAt: at, permit: Object.fromEntries(PERMIT_ITEMS.map((k) => [k, true])), timers: { usr_e1: at }, updatedAt: at, updatedBy: 'usr_e1' });
  C.audit.push({ id: 'aud_wb_start', orgId: wo.orgId, at, actorId: 'usr_e1', action: 'wo.transition', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
    before: { status: 'accepted' }, after: { status: 'in_progress' }, reason: null, summary: { key: 'audit.wo.in_progress', params: { number: wo.number } } });
}
