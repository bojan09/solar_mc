import { addDays, addMonths, isoDate } from '../core/dates.js';
import { buildWorkOrder } from './workorders.js';
import { PRIORITIES } from './priority.js';
import { siteOf, subtree, currentEquipment } from './hierarchy.js';
import { buildInspection } from './inspections.js';

export const OCC_STATUSES = ['upcoming', 'due', 'overdue', 'wo_created', 'done', 'skipped'];
export const OCC_OPEN = ['upcoming', 'due', 'overdue', 'wo_created'];
export const PM_TARGET_KINDS = ['site', 'block', 'inverter', 'device', 'string'];
export const PLAN_TYPES = ['preventive', 'corrective', 'inspection'];
export const INTERVAL_UNITS = ['day', 'week', 'month', 'year'];
export const INTERVALS = {
  weekly: { n: 1, unit: 'week' }, monthly: { n: 1, unit: 'month' }, quarterly: { n: 3, unit: 'month' },
  semiannual: { n: 6, unit: 'month' }, annual: { n: 12, unit: 'month' },
};
// Internal actor for the evaluator at boot; audit shows it as "System".
export const SYSTEM_ACTOR = (orgId) => ({ id: 'system', name: 'System', role: 'admin', active: true, orgId });

const D = (iso) => new Date(`${iso}T00:00:00Z`);
// Custom interval: every N days/weeks/months/years, at most 10 years long; null = one-off (V2.8).
const UNIT_DAYS = { day: 1, week: 7, month: 31, year: 366 };
export function intervalOk(iv) {
  if (iv === null) return true;
  const n = Number(iv?.n);
  return INTERVAL_UNITS.includes(iv?.unit) && Number.isInteger(n) && n >= 1 && n <= 99 && n * UNIT_DAYS[iv.unit] <= 3660;
}
// Presets keep their names ("Quarterly"); one year reads "Annually"; anything else "Every N <unit>".
export function intervalText(t, iv) {
  if (!iv) return t('pm.oneOff');
  const key = iv.unit === 'year' && iv.n === 1 ? 'annual' : intervalKey(iv);
  if (key) return t(`pm.intervals.${key}`);
  return iv.n === 1 ? t(`pm.every1.${iv.unit}`) : t(`pm.every.${iv.unit}`, { n: iv.n });
}
export const intervalKey = (iv) => Object.keys(INTERVALS).find((k) => INTERVALS[k].n === iv?.n && INTERVALS[k].unit === iv?.unit) || null;
export const isOccOpen = (o) => OCC_OPEN.includes(o.status);
export const isOccOverdue = (o, today) => isOccOpen(o) && o.dueDate < today;
// Default technician of a schedule, only while still active (deactivated staff never receive new work).
const activeUser = (repo, id) => (id && repo.get('users', id)?.active ? id : null);
export const taskList = (tpl) => tpl.tasks.map((text, i) => ({ id: `t${i + 1}`, text, done: false }));

// k-th due date, always computed from the anchor so month-end clamping never drifts.
export function dueAt(anchor, iv, k) {
  if (iv.unit === 'day') return isoDate(addDays(D(anchor), iv.n * k));
  if (iv.unit === 'week') return isoDate(addDays(D(anchor), 7 * iv.n * k));
  return isoDate(addMonths(D(anchor), iv.n * k * (iv.unit === 'year' ? 12 : 1)));
}

// First due date strictly after `after`; the anchor itself when nothing came before it. One-off plans end after the anchor (null).
export function nextDueAfter(anchor, iv, after) {
  if (!after || after < anchor) return anchor;
  if (!iv) return null;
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
export function pmCompliance(repo, from, to, graceDays, filter = null) {
  let due = 0, onTime = 0;
  for (const o of repo.all('pmOccurrences')) {
    if (filter && !filter(o)) continue;
    if (o.dueDate < from || o.dueDate > to) continue;
    const deadline = isoDate(addDays(D(o.dueDate), graceDays));
    if (!(o.status === 'done' || o.status === 'skipped' || deadline < to)) continue;
    due++;
    if (o.status === 'done' && o.doneAt && o.doneAt.slice(0, 10) <= deadline) onTime++;
  }
  return { due, onTime, rate: due ? onTime / due : null };
}

export function preventiveWo(ctx, tpl, pos, occ, assigneeId = null) {
  const corrective = tpl.planType === 'corrective';
  return buildWorkOrder(ctx, {
    type: corrective ? 'corrective' : 'preventive', positionId: pos.id, title: tpl.name, description: '', dueDate: occ.dueDate,
    priority: PRIORITIES.includes(tpl.priority) ? tpl.priority : undefined, priorityOverrideReason: tpl.name,
    tasks: taskList(tpl), pmOccurrenceId: occ.id, permitRequired: tpl.requiresPermit, assigneeId: activeUser(ctx.repo, assigneeId),
  });
}

// Inspection plans issue an inspection instead of a WO; it needs an active technician.
export function planInspection(ctx, tpl, occ, assigneeId) {
  const it = ctx.repo.get('inspectionTemplates', tpl.inspectionTemplateId);
  const tech = activeUser(ctx.repo, assigneeId);
  if (!it?.active || !it.items?.length || !tech) return null;
  return buildInspection(ctx, it, { positionId: occ.positionId, assigneeId: tech, dueDate: occ.dueDate, pmOccurrenceId: occ.id });
}

// Positions a plan may be applied to: its target kind, narrowed by equipment type (device slots) and installed model.
export function planCandidates(repo, tpl, rootId = null) {
  return subtree(repo, rootId).filter((p) => planFits(repo, tpl, p));
}
export function planFits(repo, tpl, p) {
  if (!p || p.decommissioned || p.kind !== tpl.targetKind) return false;
  if (tpl.typeId && p.kind === 'device' && p.typeId !== tpl.typeId) return false;
  if (tpl.modelId && currentEquipment(repo, p.id)?.modelId !== tpl.modelId) return false;
  return true;
}

// Future due dates of a schedule after its last stored occurrence, up to `to` (calendar; never stored).
export function projectDues(repo, s, tpl, to, lastDue = undefined) {
  if (!s.active || !tpl?.active || !tpl.interval) return [];
  const last = lastDue !== undefined ? lastDue : repo.where('pmOccurrences', (o) => o.scheduleId === s.id).reduce((m, o) => (o.dueDate > m ? o.dueDate : m), '');
  const out = [];
  let d = nextDueAfter(s.anchorDate, tpl.interval, last || null);
  while (d && d <= to && out.length < 400) { out.push(d); d = nextDueAfter(s.anchorDate, tpl.interval, d); }
  return out;
}

// Outcome of an occurrence for completion tracking: on_time | late | skipped | open, with the delay in days.
export function occOutcome(o, graceDays) {
  if (o.status === 'skipped') return { outcome: 'skipped', delay: null };
  if (o.status !== 'done' || !o.doneAt) return { outcome: 'open', delay: null };
  const delay = Math.round((D(o.doneAt.slice(0, 10)) - D(o.dueDate)) / 86400000);
  return { outcome: delay <= graceDays ? 'on_time' : 'late', delay };
}

// Who answers for an occurrence: the issued WO / inspection's assignee, else the schedule's technician.
export function occOwner(repo, o) {
  const work = o.workOrderId ? repo.get('workOrders', o.workOrderId) : o.inspectionId ? repo.get('inspections', o.inspectionId) : null;
  return work?.assigneeId || repo.get('pmSchedules', o.scheduleId)?.assigneeId || null;
}

// Evaluator planner (spec §3.4, V2.8). Pure: reads the repo and returns what to write for `today`.
// 1. Every active schedule of an active plan without an open occurrence gets its next one (one-off plans: only the first).
// 2. Open occurrences without issued work move upcoming → due → overdue by date.
// 3. When an occurrence leaves `upcoming`, settings.pmRule applies once: create_wo | remind | none.
//    Inspection plans issue their inspection instead (when the schedule has a technician).
// 4. An open occurrence past its due date is reported overdue once (overdueNotifiedAt).
export function planPm(ctx, today) {
  const { repo, settings } = ctx;
  const at = today === ctx.today ? ctx.now : `${today}T06:00:00.000Z`;
  const c = { ...ctx, now: at, today };
  const writes = [], extraAudits = [], created = [], inspections = [], reminders = [], overdue = [];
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
    let occ = prev;
    if (!occ) {
      const dueDate = nextDueAfter(s.anchorDate, tpl.interval ?? null, lastDue.get(s.id));
      if (!dueDate) continue;
      occ = {
        id: c.newId('pmo'), orgId: s.orgId, scheduleId: s.id, templateId: tpl.id, positionId: pos.id, siteId: siteOf(repo, pos.id)?.id ?? null,
        dueDate, status: 'upcoming', workOrderId: null, inspectionId: null, doneAt: null, skipReason: null, overdueNotifiedAt: null,
        createdAt: at, createdBy: c.actor.id, updatedAt: at, updatedBy: c.actor.id,
      };
    }
    if (occ.status !== 'wo_created') {
      const st = dateStatus(occ.dueDate, today, settings.pmLeadDays);
      const entering = occ.status === 'upcoming' && st !== 'upcoming';
      if (st !== occ.status) occ = { ...occ, status: st, updatedAt: at, updatedBy: c.actor.id };
      if (entering && tpl.planType === 'inspection' && settings.pmRule !== 'none') {
        const ins = planInspection(c, tpl, occ, s.assigneeId);
        if (ins) {
          occ = { ...occ, status: 'wo_created', inspectionId: ins.id };
          writes.push({ collection: 'inspections', record: ins });
          inspections.push(ins);
          extraAudits.push({ action: 'inspection.create', entityType: 'inspection', entityId: ins.id, siteId: ins.siteId, positionId: ins.positionId, summary: { key: 'audit.pm.ins', params: { number: ins.number, template: tpl.name } } });
        } else reminders.push(occ);
      } else if (entering && settings.pmRule === 'create_wo') {
        const { wo } = preventiveWo(c, tpl, pos, occ, s.assigneeId);
        occ = { ...occ, status: 'wo_created', workOrderId: wo.id };
        writes.push({ collection: 'workOrders', record: wo });
        created.push(wo);
        extraAudits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.pm.wo', params: { number: wo.number, template: tpl.name } } });
      } else if (entering && settings.pmRule === 'remind') reminders.push(occ);
    }
    if (occ.dueDate < today && !occ.overdueNotifiedAt) {
      occ = { ...occ, overdueNotifiedAt: at };
      overdue.push(occ);
    }
    if (occ !== prev) { writes.push({ collection: 'pmOccurrences', record: occ }); changed++; }
  }
  if (created.length || inspections.length) writes.push({ collection: 'orgs', record: c.org });
  return { writes, extraAudits, created, inspections, reminders, overdue, changed };
}
