import { normaliseNotification } from '../domain/notifications.js';

// SYNTHETIC demo notifications (V2.15): a short mixed read / unread inbox for a few demo users.
export function addNotifications({ C, ORG_ID, today }) {
  const at = (h) => new Date(Date.parse(`${today}T08:00:00Z`) - h * 3600_000).toISOString();
  let n = 0;
  const add = (userId, event, title, link, hoursAgo, read) => {
    const when = at(hoursAgo);
    C.notifications.push(normaliseNotification({
      id: `ntf_seed_${++n}`, orgId: ORG_ID, userId, event, title, link, at: when, readAt: read ? at(Math.max(0, hoursAgo - 2)) : null, channel: 'inapp', actorId: 'usr_admin',
    }));
  };
  const wo = C.workOrders.find((w) => w.assigneeId === 'usr_e1' && !['completed', 'closed', 'cancelled'].includes(w.status));
  const ins = C.inspections.find((i) => i.assigneeId === 'usr_e1' && i.status === 'assigned');
  if (wo) { add('usr_e1', 'wo.assigned', { key: 'notify.woAssigned', params: { number: wo.number } }, `#/work-orders/${wo.id}`, 30, true); add('usr_e1', 'wo.rework', { key: 'notify.woRework', params: { number: wo.number } }, `#/work-orders/${wo.id}`, 3, false); }
  if (ins) add('usr_e1', 'inspection.assigned', { key: 'notify.insAssigned', params: { number: ins.number } }, `#/inspections/${ins.id}`, 5, false);
  const low = C.parts.find((p) => p.minQty > 0);
  if (low) add('usr_admin', 'stock.low', { key: 'notify.lowStock', params: { part: low.name, qty: low.minQty } }, `#/parts/${low.id}`, 6, false);
  const fault = C.faults.find((f) => f.severity === 'critical') || C.faults[0];
  if (fault) add('usr_admin', 'fault.critical', { key: 'notify.faultCritical', params: { number: fault.number, code: C.positions.find((p) => p.id === fault.positionId)?.code || '' } }, `#/faults/${fault.id}`, 8, false);
  add('usr_admin', 'pm.overdue', { key: 'notify.pmOverdue', params: { count: 2 } }, '#/maintenance?filter=overdue', 26, true);
  if (wo) add('usr_admin', 'wo.completed', { key: 'notify.woCompleted', params: { number: wo.number } }, `#/work-orders/${wo.id}`, 50, true);
  add('usr_mg1', 'pm.overdue', { key: 'notify.pmOverdue', params: { count: 2 } }, '#/maintenance?filter=overdue', 26, false);
}
