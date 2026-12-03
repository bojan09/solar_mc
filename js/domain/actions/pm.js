import { INTERVALS, PM_TARGET_KINDS, planPm, isOccOpen, openOccurrence, preventiveWo } from '../pm.js';
import { siteOf } from '../hierarchy.js';
import { admins } from './workorders.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TPL_FIELDS = ['name', 'targetKind', 'interval', 'tasks', 'estHours', 'requiresPermit', 'active'];
const PM_LINK = '#/maintenance?filter=due';

function validateTpl(f) {
  if ('name' in f && String(f.name || '').trim().length < 3) return 'name_required';
  if ('targetKind' in f && !PM_TARGET_KINDS.includes(f.targetKind)) return 'invalid_kind';
  if ('interval' in f && !Object.values(INTERVALS).some((iv) => iv.n === Number(f.interval?.n) && iv.unit === f.interval?.unit)) return 'invalid_interval';
  if ('tasks' in f && (!Array.isArray(f.tasks) || !f.tasks.some((x) => String(x).trim()))) return 'tasks_required';
  if ('estHours' in f && !(Number(f.estHours) > 0 && Number(f.estHours) <= 200)) return 'invalid_hours';
  return null;
}
function normTpl(f) {
  const out = {};
  for (const k of TPL_FIELDS) if (k in f) out[k] = f[k];
  if ('name' in out) out.name = String(out.name).trim();
  if ('tasks' in out) out.tasks = out.tasks.map((x) => String(x).trim()).filter(Boolean);
  if ('estHours' in out) out.estHours = Number(out.estHours);
  if ('requiresPermit' in out) out.requiresPermit = !!out.requiresPermit;
  if ('active' in out) out.active = !!out.active;
  if ('interval' in out) out.interval = { n: Number(out.interval.n), unit: out.interval.unit };
  return out;
}
const tplAudit = (t, key, params = {}) => ({ entityType: 'pmTemplate', entityId: t.id, summary: { key, params: { template: t.name, ...params } } });
const occLabel = (ctx, occ) => ({ template: ctx.repo.get('pmTemplates', occ.templateId)?.name || '', code: ctx.repo.get('positions', occ.positionId)?.code || '', date: occ.dueDate });
const occAudit = (ctx, occ, key) => ({ entityType: 'pmOccurrence', entityId: occ.id, siteId: occ.siteId, positionId: occ.positionId, summary: { key, params: occLabel(ctx, occ) } });
const skipOpen = (ctx, occs) => occs.filter((o) => isOccOpen(o) && !o.workOrderId)
  .map((o) => ({ collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'skipped', skipReason: null }) }));

export const templateCreate = {
  cap: 'managePlans',
  validate(ctx, p) {
    if (!('name' in p)) return 'name_required';
    if (!('targetKind' in p)) return 'invalid_kind';
    if (!('interval' in p)) return 'invalid_interval';
    if (!('tasks' in p)) return 'tasks_required';
    if (!('estHours' in p)) return 'invalid_hours';
    return validateTpl(p);
  },
  apply(ctx, p) {
    const t = { id: ctx.newId('pmt'), requiresPermit: true, active: true, ...normTpl(p), ...meta(ctx) };
    return { writes: [{ collection: 'pmTemplates', record: t }], ...tplAudit(t, 'audit.pmTemplate.create'), after: normTpl(p), result: { id: t.id } };
  },
};

export const templateUpdate = {
  cap: 'managePlans',
  validate(ctx, { templateId, changes = {} }) {
    const t = ctx.repo.get('pmTemplates', templateId);
    if (!t) return 'not_found';
    for (const k of Object.keys(changes)) if (!TPL_FIELDS.includes(k)) return 'invalid_field';
    if ('targetKind' in changes && changes.targetKind !== t.targetKind && ctx.repo.where('pmSchedules', (s) => s.templateId === t.id).length) return 'template_in_use';
    return validateTpl(changes);
  },
  apply(ctx, { templateId, changes }) {
    const t = ctx.repo.get('pmTemplates', templateId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(normTpl(changes))) {
      if (JSON.stringify(t[k]) !== JSON.stringify(v)) { before[k] = t[k]; after[k] = v; }
    }
    const writes = [{ collection: 'pmTemplates', record: stamp(ctx, { ...t, ...after }) }];
    if (after.active === false) writes.push(...skipOpen(ctx, ctx.repo.where('pmOccurrences', (o) => o.templateId === t.id)));
    return {
      noop: Object.keys(after).length === 0, writes, before, after,
      ...tplAudit(t, 'audit.pmTemplate.update', { fields: Object.keys(after).join(', ') }),
    };
  },
};

export const apply = {
  cap: 'managePlans',
  validate(ctx, { templateId, positionIds, anchorDate, assigneeId }) {
    const tpl = ctx.repo.get('pmTemplates', templateId);
    if (assigneeId && !ctx.repo.get('users', assigneeId)?.active) return 'invalid_assignee';
    if (!tpl) return 'not_found';
    if (!tpl.active) return 'template_inactive';
    if (!Array.isArray(positionIds) || !positionIds.length) return 'nothing_selected';
    if (!DATE.test(String(anchorDate || ''))) return 'invalid_date';
    for (const id of positionIds) {
      const p = ctx.repo.get('positions', id);
      if (!p || p.decommissioned) return 'not_found';
      if (p.kind !== tpl.targetKind) return 'kind_mismatch';
    }
    const existing = new Set(ctx.repo.where('pmSchedules', (s) => s.templateId === tpl.id && s.active).map((s) => s.positionId));
    return positionIds.every((id) => existing.has(id)) ? 'already_scheduled' : null;
  },
  apply(ctx, { templateId, positionIds, anchorDate, assigneeId }) {
    const { repo } = ctx;
    const tpl = repo.get('pmTemplates', templateId);
    const existing = new Set(repo.where('pmSchedules', (s) => s.templateId === tpl.id && s.active).map((s) => s.positionId));
    const ids = [...new Set(positionIds)].filter((id) => !existing.has(id));
    const writes = ids.map((positionId) => ({ collection: 'pmSchedules', record: {
      id: ctx.newId('pms'), templateId, positionId, siteId: siteOf(repo, positionId)?.id ?? null, anchorDate, assigneeId: assigneeId || null, active: true, ...meta(ctx),
    } }));
    return {
      writes, ...tplAudit(tpl, 'audit.pm.apply', { count: ids.length }), after: { anchorDate, positions: ids.length },
      result: { created: ids.length, skipped: positionIds.length - ids.length },
    };
  },
};

export const scheduleSet = {
  cap: 'managePlans',
  validate(ctx, { scheduleId, active }) {
    const s = ctx.repo.get('pmSchedules', scheduleId);
    if (!s) return 'not_found';
    return s.active === !!active ? 'no_change' : null;
  },
  apply(ctx, { scheduleId, active }) {
    const { repo } = ctx;
    const s = repo.get('pmSchedules', scheduleId);
    const writes = [{ collection: 'pmSchedules', record: stamp(ctx, { ...s, active: !!active }) }];
    if (!active) writes.push(...skipOpen(ctx, repo.where('pmOccurrences', (o) => o.scheduleId === s.id)));
    return {
      writes, entityType: 'pmSchedule', entityId: s.id, siteId: s.siteId, positionId: s.positionId, before: { active: s.active }, after: { active: !!active },
      summary: { key: 'audit.pm.schedule', params: { template: repo.get('pmTemplates', s.templateId)?.name || '', code: repo.get('positions', s.positionId)?.code || '', state: { t: active ? 'pm.active' : 'pm.inactive' } } },
    };
  },
};

export const scheduleAssign = {
  cap: 'managePlans',
  validate(ctx, { scheduleId, assigneeId }) {
    const s = ctx.repo.get('pmSchedules', scheduleId);
    if (!s) return 'not_found';
    if (assigneeId && !ctx.repo.get('users', assigneeId)?.active) return 'invalid_assignee';
    return (s.assigneeId || null) === (assigneeId || null) ? 'no_change' : null;
  },
  apply(ctx, { scheduleId, assigneeId }) {
    const { repo } = ctx;
    const s = repo.get('pmSchedules', scheduleId);
    return {
      writes: [{ collection: 'pmSchedules', record: stamp(ctx, { ...s, assigneeId: assigneeId || null }) }],
      entityType: 'pmSchedule', entityId: s.id, siteId: s.siteId, positionId: s.positionId,
      before: { assigneeId: s.assigneeId || null }, after: { assigneeId: assigneeId || null },
      summary: { key: 'audit.pm.assign', params: { template: repo.get('pmTemplates', s.templateId)?.name || '', code: repo.get('positions', s.positionId)?.code || '', name: assigneeId ? repo.get('users', assigneeId).name : '—' } },
    };
  },
};

function openWithoutWo(ctx, occurrenceId) {
  const o = ctx.repo.get('pmOccurrences', occurrenceId);
  if (!o) return 'not_found';
  if (!isOccOpen(o)) return 'occurrence_closed';
  return o.workOrderId ? 'occurrence_has_wo' : null;
}

export const skip = {
  cap: 'managePlans',
  validate(ctx, { occurrenceId, reason }) {
    const e = openWithoutWo(ctx, occurrenceId);
    if (e) return e;
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { occurrenceId, reason }) {
    const o = ctx.repo.get('pmOccurrences', occurrenceId);
    return {
      writes: [{ collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'skipped', skipReason: String(reason).trim() }) }],
      ...occAudit(ctx, o, 'audit.pm.skip'), before: { status: o.status }, after: { status: 'skipped' }, reason: String(reason).trim(),
    };
  },
};

export const createWo = {
  cap: 'createWO',
  validate(ctx, { occurrenceId }) {
    const e = openWithoutWo(ctx, occurrenceId);
    if (e) return e;
    const o = ctx.repo.get('pmOccurrences', occurrenceId);
    return ctx.repo.get('pmTemplates', o.templateId) && ctx.repo.get('positions', o.positionId) ? null : 'not_found';
  },
  apply(ctx, { occurrenceId }) {
    const { repo } = ctx;
    const o = repo.get('pmOccurrences', occurrenceId);
    const tpl = repo.get('pmTemplates', o.templateId);
    const { wo, org } = preventiveWo(ctx, tpl, repo.get('positions', o.positionId), o);
    return {
      writes: [{ collection: 'orgs', record: org }, { collection: 'workOrders', record: wo },
        { collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'wo_created', workOrderId: wo.id }) }],
      entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
      summary: { key: 'audit.pm.wo', params: { number: wo.number, template: tpl.name } }, after: { status: wo.status },
      result: { id: wo.id, number: wo.number },
    };
  },
};

export const evaluate = {
  cap: 'view',
  apply(ctx) {
    const plan = planPm(ctx, ctx.today);
    const result = { created: plan.created.length, changed: plan.changed, reminders: plan.reminders.length };
    if (!plan.writes.length) return { noop: true, result };
    const notify = [];
    for (const u of admins(ctx.repo)) {
      if (plan.created.length) notify.push({ userId: u.id, event: 'pm.woCreated', title: { key: 'notify.pmWos', params: { count: plan.created.length } }, link: PM_LINK });
      if (plan.reminders.length) notify.push({ userId: u.id, event: 'pm.due', title: { key: 'notify.pmDue', params: { count: plan.reminders.length } }, link: PM_LINK });
    }
    for (const wo of plan.created.filter((w) => w.assigneeId)) {
      notify.push({ userId: wo.assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: `#/work-orders/${wo.id}` });
    }
    return {
      writes: plan.writes, extraAudits: plan.extraAudits, notify, result, entityType: 'org', entityId: ctx.org.id,
      summary: { key: 'audit.pm.evaluate', params: { occ: plan.changed, wos: plan.created.length } },
    };
  },
};

// Simulated "today" for demos: moves forward only; null returns to the real date.
export const simSetDate = {
  cap: 'configure',
  validate(ctx, { date }) {
    const cur = ctx.repo.get('meta', 'simToday')?.value || null;
    if (!date) return cur ? null : 'no_change';
    if (!DATE.test(String(date))) return 'invalid_date';
    if (date === cur) return 'no_change';
    return date < ctx.today ? 'date_in_past' : null;
  },
  apply(ctx, { date }) {
    const cur = ctx.repo.get('meta', 'simToday')?.value || null;
    return {
      writes: [{ collection: 'meta', record: { id: 'simToday', value: date || null } }],
      entityType: 'org', entityId: ctx.org.id, before: { simToday: cur }, after: { simToday: date || null },
      summary: date ? { key: 'audit.sim.set', params: { date } } : { key: 'audit.sim.clear', params: {} },
    };
  },
};
