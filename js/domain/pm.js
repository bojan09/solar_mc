import { addDays, addMonths, isoDate } from '../core/dates.js';
import { buildWorkOrder } from './workorders.js';
import { siteOf } from './hierarchy.js';

export const OCC_STATUSES = ['upcoming', 'due', 'overdue', 'wo_created', 'done', 'skipped'];
export const OCC_OPEN = ['upcoming', 'due', 'overdue', 'wo_created'];
export const PM_TARGET_KINDS = ['site', 'block', 'inverter', 'string'];
export const INTERVALS = {
  weekly: { n: 1, unit: 'week' }, monthly: { n: 1, unit: 'month' }, quarterly: { n: 3, unit: 'month' },
  semiannual: { n: 6, unit: 'month' }, annual: { n: 12, unit: 'month' },
};
// Internal actor for the evaluator at boot; audit shows it as "System".
export const SYSTEM_ACTOR = (orgId) => ({ id: 'system', name: 'System', role: 'admin', active: true, orgId });

const D = (iso) => new Date(`${iso}T00:00:00Z`);
export const intervalKey = (iv) => Object.keys(INTERVALS).find((k) => INTERVALS[k].n === iv?.n && INTERVALS[k].unit === iv?.unit) || null;
export const isOccOpen = (o) => OCC_OPEN.includes(o.status);
export const isOccOverdue = (o, today) => isOccOpen(o) && o.dueDate < today;
// Default technician of a schedule, only while still active (deactivated staff never receive new work).
const activeUser = (repo, id) => (id && repo.get('users', id)?.active ? id : null);
export const taskList = (tpl) => tpl.tasks.map((text, i) => ({ id: `t${i + 1}`, text, done: false }));

// k-th due date, always computed from the anchor so month-end clamping never drifts.
export function dueAt(anchor, iv, k) {
  return isoDate(iv.unit === 'week' ? addDays(D(anchor), 7 * iv.n * k) : addMonths(D(anchor), iv.n * k));
}

// First due date strictly after `after`; the anchor itself when nothing came before it.
export function nextDueAfter(anchor, iv, after) {
  if (!after || after < anchor) return anchor;
  for (let k = 1; k < 10000; k++) {
    const d = dueAt(anchor, iv, k);
    if (d > after) return d;
  }
  throw new Error('interval too small');
}

// upcoming → due (within lead days) → overdue (after the due date).
export function dateStatus(dueDate, today, leadDays) {
  if (dueDate < today) return 'overdue';
  return isoDate(addDays(D(dueDate), -leadDays)) <= today ? 'due' : 'upcoming';
}
export const isOccDueSoon = (o, today, leadDays) => isOccOpen(o) && !isOccOverdue(o, today) && dateStatus(o.dueDate, today, leadDays) === 'due';

export const openOccurrence = (repo, scheduleId) => repo.where('pmOccurrences', (o) => o.scheduleId === scheduleId && isOccOpen(o))[0] || null;

// PM compliance (spec §6): occurrences due in [from, to] that are settled (done, skipped, or past due + grace)
// and how many of them were done by due + grace.
export function pmCompliance(repo, from, to, graceDays) {
  let due = 0, onTime = 0;
  for (const o of repo.all('pmOccurrences')) {
    if (o.dueDate < from || o.dueDate > to) continue;
    const deadline = isoDate(addDays(D(o.dueDate), graceDays));
    if (!(o.status === 'done' || o.status === 'skipped' || deadline < to)) continue;
    due++;
    if (o.status === 'done' && o.doneAt && o.doneAt.slice(0, 10) <= deadline) onTime++;
  }
  return { due, onTime, rate: due ? onTime / due : null };
}

export function preventiveWo(ctx, tpl, pos, occ, assigneeId = null) {
  return buildWorkOrder(ctx, {
    type: 'preventive', positionId: pos.id, title: tpl.name, description: '', dueDate: occ.dueDate,
    tasks: taskList(tpl), pmOccurrenceId: occ.id, permitRequired: tpl.requiresPermit, assigneeId: activeUser(ctx.repo, assigneeId),
  });
}

// Evaluator planner (spec §3.4). Pure: reads the repo and returns what to write for `today`.
// 1. Every active schedule of an active template without an open occurrence gets its next one.
// 2. Open occurrences without a WO move upcoming → due → overdue by date.
// 3. When an occurrence leaves `upcoming`, settings.pmRule applies once: create_wo | remind | none.
export function planPm(ctx, today) {
  const { repo, settings } = ctx;
  const at = today === ctx.today ? ctx.now : `${today}T06:00:00.000Z`;
  const c = { ...ctx, now: at, today };
  const writes = [], extraAudits = [], created = [], reminders = [];
  let changed = 0;
  const templates = new Map(repo.all('pmTemplates').map((x) => [x.id, x]));
  const open = new Map(), lastDue = new Map();
  for (const o of repo.all('pmOccurrences')) {
    if (isOccOpen(o)) open.set(o.scheduleId, o);
    if (!lastDue.has(o.scheduleId) || o.dueDate > lastDue.get(o.scheduleId)) lastDue.set(o.scheduleId, o.dueDate);
  }
  for (const s of repo.all('pmSchedules')) {
    const tpl = templates.get(s.templateId);
    const pos = repo.get('positions', s.positionId);
    if (!s.active || !tpl?.active || !pos || pos.decommissioned) continue;
    const prev = open.get(s.id);
    let occ = prev || {
      id: c.newId('pmo'), orgId: s.orgId, scheduleId: s.id, templateId: tpl.id, positionId: pos.id, siteId: siteOf(repo, pos.id)?.id ?? null,
      dueDate: nextDueAfter(s.anchorDate, tpl.interval, lastDue.get(s.id)), status: 'upcoming', workOrderId: null, doneAt: null, skipReason: null,
      createdAt: at, createdBy: c.actor.id, updatedAt: at, updatedBy: c.actor.id,
    };
    if (occ.status !== 'wo_created') {
      const st = dateStatus(occ.dueDate, today, settings.pmLeadDays);
      const entering = occ.status === 'upcoming' && st !== 'upcoming';
      if (st !== occ.status) occ = { ...occ, status: st, updatedAt: at, updatedBy: c.actor.id };
      if (entering && settings.pmRule === 'create_wo') {
        const { wo } = preventiveWo(c, tpl, pos, occ, s.assigneeId);
        occ = { ...occ, status: 'wo_created', workOrderId: wo.id };
        writes.push({ collection: 'workOrders', record: wo });
        created.push(wo);
        extraAudits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.pm.wo', params: { number: wo.number, template: tpl.name } } });
      }
      if (entering && settings.pmRule === 'remind') reminders.push(occ);
    }
    if (occ !== prev) { writes.push({ collection: 'pmOccurrences', record: occ }); changed++; }
  }
  if (created.length) writes.push({ collection: 'orgs', record: c.org });
  return { writes, extraAudits, created, reminders, changed };
}
