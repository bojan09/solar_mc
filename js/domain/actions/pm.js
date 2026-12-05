import { PM_TARGET_KINDS, PLAN_TYPES, intervalOk, planPm, isOccOpen, preventiveWo, planInspection, planFits, occOwner } from '../pm.js';
import { PRIORITIES } from '../priority.js';
import { siteOf } from '../hierarchy.js';
import { recipientsFor } from '../notifications.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TPL_FIELDS = ['name', 'planType', 'targetKind', 'typeId', 'modelId', 'interval', 'tasks', 'estHours', 'requiresPermit', 'priority', 'inspectionTemplateId', 'active'];
const PM_LINK = '#/maintenance?filter=due';
const OVERDUE_LINK = '#/maintenance?filter=overdue';
const TPL_DEFAULTS = { planType: 'preventive', typeId: null, modelId: null, priority: null, inspectionTemplateId: null, requiresPermit: true, active: true };

// Validates the merged plan (V2.8): type, interval, category and inspection link must agree.
function validateTpl(repo, t) {
  if (String(t.name || '').trim().length < 3) return 'name_required';
  if (!PLAN_TYPES.includes(t.planType)) return 'invalid_type';
  if (!PM_TARGET_KINDS.includes(t.targetKind)) return 'invalid_kind';
  if (t.interval === undefined || !intervalOk(t.interval)) return 'invalid_interval';
  if (t.planType === 'corrective' ? t.interval !== null : t.interval === null) return 'invalid_interval';
  if (t.planType !== 'inspection' && (!Array.isArray(t.tasks) || !t.tasks.some((x) => String(x).trim()))) return 'tasks_required';
  if (!(Number(t.estHours) > 0 && Number(t.estHours) <= 200)) return 'invalid_hours';
  if (t.priority && !PRIORITIES.includes(t.priority)) return 'invalid_priority';
  if (t.typeId) {
    const ty = repo.get('equipmentTypes', t.typeId);
    if (!ty) return 'invalid_type_ref';
    if (ty.positionKind !== t.targetKind) return 'kind_mismatch';
  }
  if (t.modelId) {
    const m = repo.get('models', t.modelId);
    if (!m) return 'invalid_model';
    const ty = repo.get('equipmentTypes', m.typeId);
    if ((t.typeId && m.typeId !== t.typeId) || (ty && ty.positionKind !== t.targetKind)) return 'kind_mismatch';
  }
  if (t.planType === 'inspection') {
    const it = repo.get('inspectionTemplates', t.inspectionTemplateId);
    if (!it || !it.active) return 'invalid_inspection_template';
    if (it.targetKind !== t.targetKind) return 'kind_mismatch';
  }
  return null;
}
function normTpl(f) {
  const out = {};
  for (const k of TPL_FIELDS) if (k in f) out[k] = f[k];
  if ('name' in out) out.name = String(out.name).trim();
  if ('tasks' in out) out.tasks = (out.tasks || []).map((x) => String(x).trim()).filter(Boolean);
  if ('estHours' in out) out.estHours = Number(out.estHours);
  if ('requiresPermit' in out) out.requiresPermit = !!out.requiresPermit;
  if ('active' in out) out.active = !!out.active;
  if ('interval' in out) out.interval = out.interval ? { n: Number(out.interval.n), unit: out.interval.unit } : null;
  for (const k of ['typeId', 'modelId', 'priority', 'inspectionTemplateId']) if (k in out) out[k] = out[k] || null;
  if (out.planType && out.planType !== 'inspection' && 'inspectionTemplateId' in out) out.inspectionTemplateId = null;
  return out;
}
const tplAudit = (t, key, params = {}) => ({ entityType: 'pmTemplate', entityId: t.id, summary: { key, params: { template: t.name, ...params } } });
const occLabel = (ctx, occ) => ({ template: ctx.repo.get('pmTemplates', occ.templateId)?.name || '', code: ctx.repo.get('positions', occ.positionId)?.code || '', date: occ.dueDate });
const occAudit = (ctx, occ, key) => ({ entityType: 'pmOccurrence', entityId: occ.id, siteId: occ.siteId, positionId: occ.positionId, summary: { key, params: occLabel(ctx, occ) } });
const skipOpen = (ctx, occs) => occs.filter((o) => isOccOpen(o) && !o.workOrderId && !o.inspectionId)
  .map((o) => ({ collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'skipped', skipReason: null }) }));

export const templateCreate = {
  cap: 'managePlans',
  validate(ctx, p) {
    const t = { ...TPL_DEFAULTS, tasks: [], ...normTpl(p) };
    if (!('interval' in p)) return 'invalid_interval';
    return validateTpl(ctx.repo, t);
  },
  apply(ctx, p) {
    const t = { id: ctx.newId('pmt'), ...TPL_DEFAULTS, tasks: [], ...normTpl(p), ...meta(ctx) };
    if (t.planType === 'inspection' && !p.tasks) t.tasks = [];
    return { writes: [{ collection: 'pmTemplates', record: t }], ...tplAudit(t, 'audit.pmTemplate.create'), after: normTpl(p), result: { id: t.id } };
  },
};

export const templateUpdate = {
  cap: 'managePlans',
  validate(ctx, { templateId, changes = {} }) {
    const t = ctx.repo.get('pmTemplates', templateId);
    if (!t) return 'not_found';
    for (const k of Object.keys(changes)) if (!TPL_FIELDS.includes(k)) return 'invalid_field';
    const used = ctx.repo.where('pmSchedules', (s) => s.templateId === t.id).length > 0;
    for (const k of ['targetKind', 'planType', 'typeId', 'modelId']) if (k in changes && used && (changes[k] || null) !== (t[k] ?? null)) return 'template_in_use';
    return validateTpl(ctx.repo, { ...TPL_DEFAULTS, ...t, ...normTpl(changes) });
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
      if (!planFits(ctx.repo, tpl, p)) return 'kind_mismatch';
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
  return o.workOrderId || o.inspectionId ? 'occurrence_has_wo' : null;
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
  validate(ctx, { occurrenceId, assigneeId }) {
    const e = openWithoutWo(ctx, occurrenceId);
    if (e) return e;
    const o = ctx.repo.get('pmOccurrences', occurrenceId);
    const tpl = ctx.repo.get('pmTemplates', o.templateId);
    if (!tpl || !ctx.repo.get('positions', o.positionId)) return 'not_found';
    if (tpl.planType !== 'inspection') return null;
    if (!ctx.can('assignWO')) return 'forbidden';
    const tech = assigneeId || ctx.repo.get('pmSchedules', o.scheduleId)?.assigneeId;
    if (!tech || !ctx.repo.get('users', tech)?.active) return 'invalid_assignee';
    const it = ctx.repo.get('inspectionTemplates', tpl.inspectionTemplateId);
    return it?.active && it.items?.length ? null : 'template_inactive';
  },
  apply(ctx, { occurrenceId, assigneeId }) {
    const { repo } = ctx;
    const o = repo.get('pmOccurrences', occurrenceId);
    const tpl = repo.get('pmTemplates', o.templateId);
    if (tpl.planType === 'inspection') {
      const ins = planInspection(ctx, tpl, o, assigneeId || repo.get('pmSchedules', o.scheduleId)?.assigneeId);
      return {
        writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'inspections', record: ins },
          { collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'wo_created', inspectionId: ins.id }) }],
        entityType: 'inspection', entityId: ins.id, siteId: ins.siteId, positionId: ins.positionId,
        summary: { key: 'audit.pm.ins', params: { number: ins.number, template: tpl.name } }, after: { status: ins.status, assigneeId: ins.assigneeId },
        notify: [{ userId: ins.assigneeId, event: 'inspection.assigned', title: { key: 'notify.insAssigned', params: { number: ins.number } }, link: `#/inspections/${ins.id}` }],
        result: { id: ins.id, number: ins.number, kind: 'inspection' },
      };
    }
    const { wo, org } = preventiveWo(ctx, tpl, repo.get('positions', o.positionId), o, repo.get('pmSchedules', o.scheduleId)?.assigneeId);
    return {
      writes: [{ collection: 'orgs', record: org }, { collection: 'workOrders', record: wo },
        { collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'wo_created', workOrderId: wo.id }) }],
      entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
      summary: { key: 'audit.pm.wo', params: { number: wo.number, template: tpl.name } }, after: { status: wo.status },
      result: { id: wo.id, number: wo.number, kind: 'workOrder' },
    };
  },
};

// Scheduler pass: runs as the system at start-up and after plan changes; people cannot trigger it directly.
export const evaluate = {
  cap: 'view',
  validate: (ctx) => (ctx.actor.id === 'system' ? null : 'forbidden'),
  apply(ctx) {
    const { repo } = ctx;
    const plan = planPm(ctx, ctx.today);
    const result = { created: plan.created.length, inspections: plan.inspections.length, changed: plan.changed, reminders: plan.reminders.length, overdue: plan.overdue.length };
    if (!plan.writes.length) return { noop: true, result };
    const notify = [];
    const disp = recipientsFor(repo, 'maintenance');
    for (const u of disp) {
      if (plan.created.length) notify.push({ userId: u.id, event: 'pm.woCreated', title: { key: 'notify.pmWos', params: { count: plan.created.length } }, link: PM_LINK });
      if (plan.reminders.length) notify.push({ userId: u.id, event: 'pm.due', title: { key: 'notify.pmDue', params: { count: plan.reminders.length } }, link: PM_LINK });
      if (plan.overdue.length) notify.push({ userId: u.id, event: 'pm.overdue', title: { key: 'notify.pmOverdue', params: { count: plan.overdue.length } }, link: OVERDUE_LINK });
    }
    for (const wo of plan.created.filter((w) => w.assigneeId)) {
      notify.push({ userId: wo.assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: `#/work-orders/${wo.id}` });
    }
    for (const ins of plan.inspections) {
      notify.push({ userId: ins.assigneeId, event: 'inspection.assigned', title: { key: 'notify.insAssigned', params: { number: ins.number } }, link: `#/inspections/${ins.id}` });
    }
    // Overdue: the responsible technician once per occurrence (dispatchers already got the summary).
    const dispIds = new Set(disp.map((u) => u.id));
    const issued = new Map([...plan.created.map((w) => [w.id, w]), ...plan.inspections.map((i) => [i.id, i])]);
    for (const o of plan.overdue) {
      const work = issued.get(o.workOrderId) || issued.get(o.inspectionId);
      const owner = work?.assigneeId || occOwner(repo, o);
      if (!owner || dispIds.has(owner) || !repo.get('users', owner)?.active) continue;
      const tpl = repo.get('pmTemplates', o.templateId);
      notify.push({ userId: owner, event: 'pm.overdue', title: { key: 'notify.pmOverdueOne', params: { template: tpl?.name || '', code: repo.get('positions', o.positionId)?.code || '' } }, link: `#/maintenance/plans/${o.templateId}` });
    }
    return {
      writes: plan.writes, extraAudits: plan.extraAudits, notify, result, entityType: 'org', entityId: ctx.org.id,
      summary: { key: 'audit.pm.evaluate', params: { occ: plan.changed, wos: plan.created.length + plan.inspections.length } },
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
