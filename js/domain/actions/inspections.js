import { buildFault, woForFaults } from './faults.js';
import { INS_OPEN, INS_TARGET_KINDS, INS_KINDS, defaultInsKind, RESULTS, inspectionGaps, failedItems } from '../inspections.js';
import { SEVERITIES } from '../faults.js';
import { buildWorkOrder } from '../workorders.js';
import { siteOf } from '../hierarchy.js';
import { admins, IMAGE, MAX_DATA_URL } from './workorders.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const link = (ins) => `#/inspections/${ins.id}`;
const insAudit = (ins, key, params = {}) => ({ entityType: 'inspection', entityId: ins.id, siteId: ins.siteId, positionId: ins.positionId, summary: { key, params: { number: ins.number, ...params } } });
const tplAudit = (t, key, params = {}) => ({ entityType: 'inspectionTemplate', entityId: t.id, summary: { key, params: { template: t.name, ...params } } });
const problemOk = (repo, id) => { const c = repo.get('failureCodes', id); return !!c && c.kind === 'problem'; };
const isMine = (ctx, ins) => ins.assigneeId === ctx.actor.id || ctx.can('assignWO');

// ---------- Templates ----------
export const templateCreate = {
  cap: 'managePlans',
  validate(ctx, { name, targetKind, kind }) {
    if (String(name || '').trim().length < 3) return 'name_required';
    if (kind && !INS_KINDS.includes(kind)) return 'invalid_kind';
    return INS_TARGET_KINDS.includes(targetKind) ? null : 'invalid_kind';
  },
  apply(ctx, { name, targetKind, kind }) {
    const t = { id: ctx.newId('ist'), name: String(name).trim(), targetKind, kind: kind || defaultInsKind(targetKind), items: [], active: true, ...meta(ctx) };
    return { writes: [{ collection: 'inspectionTemplates', record: t }], ...tplAudit(t, 'audit.insTemplate.create'), after: { name: t.name, targetKind }, result: { id: t.id } };
  },
};

export const templateUpdate = {
  cap: 'managePlans',
  validate(ctx, { templateId, changes = {} }) {
    if (!ctx.repo.get('inspectionTemplates', templateId)) return 'not_found';
    for (const k of Object.keys(changes)) if (!['name', 'targetKind', 'active', 'kind'].includes(k)) return 'invalid_field';
    if ('kind' in changes && !INS_KINDS.includes(changes.kind)) return 'invalid_kind';
    if ('name' in changes && String(changes.name || '').trim().length < 3) return 'name_required';
    if ('targetKind' in changes && !INS_TARGET_KINDS.includes(changes.targetKind)) return 'invalid_kind';
    return null;
  },
  apply(ctx, { templateId, changes }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const before = {}, after = {};
    for (const [k, v0] of Object.entries(changes)) {
      const v = k === 'active' ? !!v0 : String(v0).trim();
      if (t[k] !== v) { before[k] = t[k]; after[k] = v; }
    }
    return {
      noop: Object.keys(after).length === 0, writes: [{ collection: 'inspectionTemplates', record: stamp(ctx, { ...t, ...after }) }],
      before, after, ...tplAudit(t, 'audit.insTemplate.update', { fields: Object.keys(after).join(', ') }),
    };
  },
};

export const addItem = {
  cap: 'managePlans',
  validate(ctx, { templateId, text, failProblemCode, failSeverity }) {
    if (!ctx.repo.get('inspectionTemplates', templateId)) return 'not_found';
    if (String(text || '').trim().length < 3) return 'text_required';
    if (failSeverity && !SEVERITIES.includes(failSeverity)) return 'invalid_severity';
    return failProblemCode && !problemOk(ctx.repo, failProblemCode) ? 'invalid_code' : null;
  },
  apply(ctx, { templateId, text, ref, failProblemCode, failSeverity, recommendation }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const item = { id: ctx.newId('iti'), text: String(text).trim(), ref: String(ref || '').trim(), failProblemCode: failProblemCode || null, failSeverity: failSeverity || 'major', recommendation: String(recommendation || '').trim() };
    return {
      writes: [{ collection: 'inspectionTemplates', record: stamp(ctx, { ...t, items: [...t.items, item] }) }],
      ...tplAudit(t, 'audit.insTemplate.addItem', { text: item.text }), after: item, result: { id: item.id },
    };
  },
};

export const removeItem = {
  cap: 'managePlans',
  validate(ctx, { templateId, itemId }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    return t && t.items.some((i) => i.id === itemId) ? null : 'not_found';
  },
  apply(ctx, { templateId, itemId }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const item = t.items.find((i) => i.id === itemId);
    return {
      writes: [{ collection: 'inspectionTemplates', record: stamp(ctx, { ...t, items: t.items.filter((i) => i.id !== itemId) }) }],
      ...tplAudit(t, 'audit.insTemplate.removeItem', { text: item.text }), before: item,
    };
  },
};

// ---------- Inspections ----------
function insOpen(ctx, inspectionId) {
  const ins = ctx.repo.get('inspections', inspectionId);
  if (!ins) return 'not_found';
  if (!INS_OPEN.includes(ins.status)) return 'inspection_locked';
  return isMine(ctx, ins) ? null : 'not_assignee';
}

// One follow-up WO per failed item, prefilled with the item's problem code. Mutates ctx.org (counter) like buildWorkOrder.
function followUps(ctx, ins, items) {
  const writes = [], audits = [], links = [];
  for (const item of items) {
    const { wo } = buildWorkOrder(ctx, {
      type: 'inspection_followup', positionId: ins.positionId, title: item.text,
      description: String(ins.answers[item.id]?.comment || ''), problemCode: item.failProblemCode, inspectionId: ins.id,
    });
    writes.push({ collection: 'workOrders', record: wo });
    links.push({ itemId: item.id, woId: wo.id });
    audits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.ins.followUp', params: { number: wo.number, ins: ins.number } } });
  }
  if (links.length) writes.push({ collection: 'orgs', record: ctx.org });
  return { writes, audits, links };
}

export const create = {
  cap: 'assignWO',
  validate(ctx, { templateId, positionId, assigneeId, dueDate }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    if (!t) return 'not_found';
    if (!t.active) return 'template_inactive';
    if (!t.items.length) return 'template_empty';
    const p = ctx.repo.get('positions', positionId);
    if (!p || p.decommissioned) return 'not_found';
    if (p.kind !== t.targetKind) return 'kind_mismatch';
    const u = ctx.repo.get('users', assigneeId);
    if (!u || !u.active) return 'invalid_assignee';
    return DATE.test(String(dueDate || '')) ? null : 'invalid_date';
  },
  apply(ctx, { templateId, positionId, assigneeId, dueDate }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const n = (ctx.org.counters?.ins || 0) + 1;
    const org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), ins: n } };
    const ins = {
      id: ctx.newId('isp'), number: `INS-${String(n).padStart(4, '0')}`, templateId, templateName: t.name, positionId,
      siteId: siteOf(ctx.repo, positionId)?.id ?? null, assigneeId, dueDate, status: 'assigned', items: t.items.map((i) => ({ ...i })),
      answers: {}, proposals: [], dismissed: [], followUps: [], startedAt: null, submittedAt: null, submittedBy: null,
      reviewedAt: null, reviewedBy: null, reviewNote: '', ...meta(ctx),
    };
    return {
      writes: [{ collection: 'orgs', record: org }, { collection: 'inspections', record: ins }],
      ...insAudit(ins, 'audit.ins.create', { template: t.name }), after: { status: 'assigned', assigneeId },
      notify: [{ userId: assigneeId, event: 'inspection.assigned', title: { key: 'notify.insAssigned', params: { number: ins.number } }, link: link(ins) }],
      result: { id: ins.id, number: ins.number },
    };
  },
};

export const answer = {
  cap: 'updateWO',
  validate(ctx, { inspectionId, itemId, result }) {
    const e = insOpen(ctx, inspectionId);
    if (e) return e;
    if (!ctx.repo.get('inspections', inspectionId).items.some((i) => i.id === itemId)) return 'invalid_field';
    return result && !RESULTS.includes(result) ? 'invalid_result' : null;
  },
  apply(ctx, { inspectionId, itemId, result, comment }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const prev = ins.answers[itemId] || {};
    const a = {
      result: result === undefined ? prev.result || null : result || null,
      comment: comment === undefined ? prev.comment || '' : String(comment).trim(), at: ctx.now, by: ctx.actor.id,
    };
    const next = { ...ins, answers: { ...ins.answers, [itemId]: a } };
    if (ins.status === 'assigned') Object.assign(next, { status: 'in_progress', startedAt: ctx.now });
    const item = ins.items.find((i) => i.id === itemId);
    return {
      noop: prev.result === a.result && (prev.comment || '') === a.comment,
      writes: [{ collection: 'inspections', record: stamp(ctx, next) }],
      ...insAudit(ins, 'audit.ins.answer', { item: item.text, result: { t: a.result ? `ins.results.${a.result}` : 'ins.results.none' } }),
      before: { result: prev.result || null }, after: { result: a.result },
    };
  },
};

export const submit = {
  cap: 'updateWO',
  validate(ctx, { inspectionId }) {
    const e = insOpen(ctx, inspectionId);
    if (e) return e;
    const gaps = inspectionGaps(ctx.repo.get('inspections', inspectionId));
    return gaps.length ? { code: 'inspection_incomplete', details: gaps } : null;
  },
  apply(ctx, { inspectionId }) {
    const { repo, settings } = ctx;
    const ins = repo.get('inspections', inspectionId);
    const failed = failedItems(ins);
    const next = { ...ins, status: 'submitted', submittedAt: ctx.now, submittedBy: ctx.actor.id, startedAt: ins.startedAt || ctx.now };
    const writes = [], extraAudits = [];
    // V2.10: every failed item becomes a fault report; auto_wo also opens a WO per fault.
    const faults = failed.map((item) => buildFault(ctx, {
      positionId: ins.positionId, title: item.text, description: String(ins.answers[item.id]?.comment || ''), recommendedAction: item.recommendation || '',
      problemCode: item.failProblemCode, severity: item.failSeverity || 'major', category: item.failProblemCode ? undefined : 'electrical',
      source: 'inspection', inspectionId: ins.id, itemId: item.id,
    }));
    let created = 0;
    for (const f of faults) {
      if (settings.failedInspectionRule === 'auto_wo') {
        const wo = woForFaults(ctx, [f]);
        Object.assign(f, { status: 'wo_created', woId: wo.id });
        writes.push({ collection: 'workOrders', record: wo });
        next.followUps = [...(next.followUps || []), { itemId: f.itemId, woId: wo.id }];
        extraAudits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.ins.followUp', params: { number: wo.number, ins: ins.number } } });
        created++;
      }
      writes.push({ collection: 'faults', record: f });
      extraAudits.push({ action: 'fault.report', entityType: 'fault', entityId: f.id, siteId: f.siteId, positionId: f.positionId, summary: { key: 'audit.fault.fromInspection', params: { number: f.number, ins: ins.number } }, after: { severity: f.severity } });
    }
    next.faultIds = faults.map((f) => f.id);
    if (faults.length) writes.push({ collection: 'orgs', record: ctx.org });
    writes.unshift({ collection: 'inspections', record: stamp(ctx, next) });
    const notify = settings.failedInspectionRule === 'none' && failed.length ? [] : admins(repo).map((u) => ({
      userId: u.id, event: 'inspection.submitted', link: link(ins),
      title: { key: failed.length ? 'notify.insFailed' : 'notify.insSubmitted', params: { number: ins.number, count: failed.length } },
    }));
    return {
      writes, extraAudits, notify, ...insAudit(ins, 'audit.ins.submit', { failed: failed.length }),
      before: { status: ins.status }, after: { status: 'submitted', failed: failed.length },
      result: { failed: failed.length, created, faults: faults.length },
    };
  },
};

export const createWos = {
  cap: 'createWO',
  validate(ctx, { inspectionId, itemIds }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    if (!ins) return 'not_found';
    if (ins.status !== 'submitted') return 'invalid_transition';
    if (!Array.isArray(itemIds) || !itemIds.length) return 'nothing_selected';
    return itemIds.every((id) => ins.proposals.includes(id)) ? null : 'invalid_field';
  },
  apply(ctx, { inspectionId, itemIds }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const r = followUps(ctx, ins, ins.items.filter((i) => itemIds.includes(i.id)));
    const next = { ...ins, proposals: ins.proposals.filter((id) => !itemIds.includes(id)), followUps: [...ins.followUps, ...r.links] };
    return {
      writes: [{ collection: 'inspections', record: stamp(ctx, next) }, ...r.writes], extraAudits: r.audits,
      ...insAudit(ins, 'audit.ins.createWos', { count: r.links.length }), after: { followUps: r.links.length },
      result: { ids: r.links.map((l) => l.woId) },
    };
  },
};

export const review = {
  cap: 'assignWO',
  validate(ctx, { inspectionId }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    if (!ins) return 'not_found';
    return ins.status === 'submitted' ? null : 'invalid_transition';
  },
  apply(ctx, { inspectionId, note }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const next = { ...ins, status: 'reviewed', reviewedAt: ctx.now, reviewedBy: ctx.actor.id, reviewNote: String(note || '').trim(), dismissed: [...(ins.dismissed || []), ...(ins.proposals || [])], proposals: [] };
    return {
      writes: [{ collection: 'inspections', record: stamp(ctx, next) }], ...insAudit(ins, 'audit.ins.review'),
      before: { status: 'submitted' }, after: { status: 'reviewed', dismissed: ins.proposals.length }, reason: next.reviewNote || null,
      notify: ins.submittedBy ? [{ userId: ins.submittedBy, event: 'inspection.reviewed', title: { key: 'notify.insReviewed', params: { number: ins.number } }, link: link(ins) }] : [],
    };
  },
};

export const attach = {
  cap: 'uploadInspectionReports',
  validate(ctx, { inspectionId, dataUrl }) {
    if (!ctx.repo.get('inspections', inspectionId)) return 'not_found';
    if (!IMAGE.test(String(dataUrl))) return 'invalid_file';
    return String(dataUrl).length > MAX_DATA_URL ? 'file_too_large' : null;
  },
  apply(ctx, { inspectionId, name, dataUrl }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const doc = { id: ctx.newId('doc'), orgId: ins.orgId, ownerType: 'inspection', ownerId: ins.id, kind: 'photo', name: String(name || 'photo').slice(0, 120), dataUrl, createdAt: ctx.now, createdBy: ctx.actor.id };
    return { writes: [{ collection: 'documents', record: doc }], ...insAudit(ins, 'audit.ins.attach', { name: doc.name }) };
  },
};
