// Fault reports and condition reports (V2.10).
import * as H from '../hierarchy.js';
import { FAULT_OPEN, SEVERITIES, FAULT_POSITION_KINDS, severityFloor, maxSeverity, commonAncestor, ratingSeverity } from '../faults.js';
import { FAULT_CATEGORIES, buildWorkOrder, isActive } from '../workorders.js';
import { recipientsFor } from '../notifications.js';

export const IMAGE = /^data:image\/(png|jpeg|webp);base64,/;
const MAX_DATA_URL = 1_500_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const txt = (v) => String(v || '').trim();
const link = (f) => `#/faults/${f.id}`;
const fAudit = (f, key, params = {}) => ({ entityType: 'fault', entityId: f.id, siteId: f.siteId, positionId: f.positionId, summary: { key, params: { number: f.number, ...params } } });
const codeOk = (repo, id) => repo.get('failureCodes', id)?.kind === 'problem';

function nextNo(ctx, key, prefix) {
  const n = (ctx.org.counters?.[key] || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), [key]: n } };
  return `${prefix}-${String(n).padStart(6, '0')}`;
}

// Builds a fault record (mutates ctx.org counter). Shared by report, inspection submit and condition reports.
export function buildFault(ctx, p) {
  const { repo } = ctx;
  const pos = repo.get('positions', p.positionId);
  const eq = p.equipmentId !== undefined ? (p.equipmentId ? repo.get('equipment', p.equipmentId) : null) : H.currentEquipment(repo, pos.id);
  const code = p.problemCode && codeOk(repo, p.problemCode) ? p.problemCode : null;
  const category = p.category || (code ? repo.get('failureCodes', code).category : null) || 'electrical';
  return {
    id: ctx.newId('flt'), number: nextNo(ctx, 'fault', 'FLT'), positionId: pos.id, equipmentId: eq?.id || null, siteId: H.siteOf(repo, pos.id)?.id ?? null,
    title: txt(p.title), description: txt(p.description), recommendedAction: txt(p.recommendedAction), category, severity: SEVERITIES.includes(p.severity) ? p.severity : 'major',
    problemCode: code, status: 'new', source: p.source || 'manual', inspectionId: p.inspectionId || null, itemId: p.itemId || null, conditionReportId: p.conditionReportId || null,
    woId: null, dismissReason: null, triagedBy: null, triagedAt: null, resolvedAt: null, ...meta(ctx),
  };
}

// One WO for one or more faults: position = their lowest common ancestor, priority floored by the worst severity.
export function woForFaults(ctx, faults, { title, assigneeId } = {}) {
  const positionId = faults.length === 1 ? faults[0].positionId : commonAncestor(ctx.repo, faults.map((f) => f.positionId));
  const first = faults[0];
  const { wo } = buildWorkOrder(ctx, {
    positionId, title: txt(title) || (faults.length > 1 ? `${first.title} (+${faults.length - 1})` : first.title),
    description: faults.map((f) => `${f.number}: ${f.description || f.title}${f.recommendedAction ? ` → ${f.recommendedAction}` : ''}`).join('\n'),
    problemCode: faults.find((f) => f.problemCode)?.problemCode, minPriority: severityFloor(faults.map((f) => f.severity)),
    type: faults.every((f) => f.source === 'inspection') ? 'inspection_followup' : 'corrective', inspectionId: faults.find((f) => f.inspectionId)?.inspectionId,
    assigneeId: assigneeId || undefined, faultIds: faults.map((f) => f.id),
  });
  // A single unit affected by every fault becomes the WO's unit even when the WO sits higher in the tree.
  const units = [...new Set(faults.map((f) => f.equipmentId).filter(Boolean))];
  if (!wo.equipmentId && units.length === 1) wo.equipmentId = units[0];
  return wo;
}
const woAuditFor = (wo, faults) => ({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
  summary: { key: 'audit.fault.wo', params: { number: wo.number, faults: faults.map((f) => f.number).join(', ') } } });

function validPhotos(ctx, photos) {
  if (!photos?.length) return null;
  if (!ctx.can('woAttachments') && !ctx.can('uploadPhotos')) return 'forbidden';
  return photos.every((ph) => IMAGE.test(String(ph?.dataUrl)) && String(ph.dataUrl).length <= MAX_DATA_URL) ? null : 'invalid_file';
}
const photoDocs = (ctx, ownerType, ownerId, siteId, photos) => (photos || []).map((ph) => ({
  collection: 'documents', record: { id: ctx.newId('doc'), orgId: ctx.actor.orgId, ownerType, ownerId, kind: 'photo', name: String(ph.name || 'photo').slice(0, 120),
    mime: String(ph.dataUrl).slice(5, String(ph.dataUrl).indexOf(';')), size: Math.floor(String(ph.dataUrl).length * 0.75), note: '', dataUrl: ph.dataUrl, siteId, createdAt: ctx.now, createdBy: ctx.actor.id },
}));

export const report = {
  cap: 'reportFault',
  validate(ctx, p) {
    const pos = ctx.repo.get('positions', p.positionId);
    if (!pos || pos.decommissioned) return 'not_found';
    if (!FAULT_POSITION_KINDS.includes(pos.kind)) return 'invalid_position';
    if (txt(p.title).length < 3) return 'title_required';
    if (!SEVERITIES.includes(p.severity)) return 'invalid_severity';
    if (p.category && !FAULT_CATEGORIES.includes(p.category)) return 'invalid_field';
    if (!p.category && !p.problemCode) return 'category_required';
    if (p.problemCode && !codeOk(ctx.repo, p.problemCode)) return 'invalid_code';
    if (p.createWo && !ctx.can('assignWO')) return 'forbidden';
    if (p.assigneeId && !ctx.repo.get('users', p.assigneeId)?.active) return 'invalid_assignee';
    if (p.markNotWorking && !H.currentEquipment(ctx.repo, pos.id)) return 'no_equipment';
    return validPhotos(ctx, p.photos);
  },
  apply(ctx, p) {
    const { repo } = ctx;
    const f = buildFault(ctx, { ...p, source: 'manual' });
    const writes = [], extraAudits = [], notify = [];
    const result = { id: f.id, number: f.number };
    const auto = p.createWo || (f.severity === 'critical' && ctx.settings.faultRule === 'auto');
    if (auto) {
      const wo = woForFaults(ctx, [f], { assigneeId: p.createWo ? p.assigneeId : null });
      Object.assign(f, { status: 'wo_created', woId: wo.id, triagedBy: ctx.actor.id, triagedAt: ctx.now });
      writes.push({ collection: 'workOrders', record: wo });
      extraAudits.push(woAuditFor(wo, [f]));
      if (wo.assigneeId) notify.push({ userId: wo.assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: `#/work-orders/${wo.id}` });
      Object.assign(result, { woId: wo.id, woNumber: wo.number });
    }
    if (p.markNotWorking) {
      const eq = H.currentEquipment(repo, f.positionId);
      if (eq.status !== 'not_working') {
        writes.push({ collection: 'equipment', record: stamp(ctx, { ...eq, status: 'not_working' }) });
        extraAudits.push({ action: 'equipment.setStatus', entityType: 'equipment', entityId: eq.id, siteId: f.siteId, positionId: f.positionId, before: { status: eq.status }, after: { status: 'not_working' }, reason: f.number,
          summary: { key: 'audit.equipment.setStatus', params: { code: repo.get('positions', f.positionId).code, from: { t: `status.${eq.status}` }, to: { t: 'status.not_working' } } } });
      }
    }
    for (const u of recipientsFor(repo, 'faults')) notify.push({ userId: u.id, event: f.severity === 'critical' ? 'fault.critical' : 'fault.reported', title: { key: f.severity === 'critical' ? 'notify.faultCritical' : 'notify.faultReported', params: { number: f.number, code: repo.get('positions', f.positionId).code } }, link: link(f) });
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'faults', record: f });
    writes.push(...photoDocs(ctx, 'fault', f.id, f.siteId, p.photos));
    return { writes, extraAudits, notify, ...fAudit(f, 'audit.fault.report', { title: f.title }), after: { severity: f.severity, status: f.status }, result };
  },
};

const openFault = (ctx, id) => { const f = ctx.repo.get('faults', id); if (!f) return 'not_found'; return FAULT_OPEN.includes(f.status) ? null : 'fault_closed'; };

export const triage = {
  cap: 'assignWO',
  validate(ctx, { faultId, severity, category, problemCode }) {
    const e = openFault(ctx, faultId);
    if (e) return e;
    if (severity && !SEVERITIES.includes(severity)) return 'invalid_severity';
    if (category && !FAULT_CATEGORIES.includes(category)) return 'invalid_field';
    return problemCode && !codeOk(ctx.repo, problemCode) ? 'invalid_code' : null;
  },
  apply(ctx, { faultId, severity, category, problemCode, recommendedAction }) {
    const f = ctx.repo.get('faults', faultId);
    const next = { ...f, status: 'triaged', triagedBy: ctx.actor.id, triagedAt: ctx.now };
    const before = {}, after = {};
    const set = (k, v) => { if (v !== undefined && (f[k] ?? '') !== (v ?? '')) { before[k] = f[k] ?? null; after[k] = v; next[k] = v; } };
    set('severity', severity); set('category', category); set('problemCode', problemCode || (problemCode === '' ? null : undefined)); set('recommendedAction', recommendedAction === undefined ? undefined : txt(recommendedAction));
    return { writes: [{ collection: 'faults', record: stamp(ctx, next) }], ...fAudit(f, 'audit.fault.triage'), before: { status: f.status, ...before }, after: { status: 'triaged', ...after } };
  },
};

export const dismiss = {
  cap: 'assignWO',
  validate(ctx, { faultId, reason }) { return openFault(ctx, faultId) || (txt(reason) ? null : 'reason_required'); },
  apply(ctx, { faultId, reason }) {
    const f = ctx.repo.get('faults', faultId);
    return { writes: [{ collection: 'faults', record: stamp(ctx, { ...f, status: 'dismissed', dismissReason: txt(reason) }) }], ...fAudit(f, 'audit.fault.dismiss'), before: { status: f.status }, after: { status: 'dismissed' }, reason: txt(reason) };
  },
};

function groupCheck(ctx, faultIds) {
  if (!Array.isArray(faultIds) || !faultIds.length || faultIds.length > 200) return 'invalid_field';
  const fs = faultIds.map((id) => ctx.repo.get('faults', id));
  if (fs.some((f) => !f)) return 'not_found';
  if (fs.some((f) => !FAULT_OPEN.includes(f.status))) return 'fault_closed';
  return new Set(fs.map((f) => f.siteId)).size > 1 ? 'cross_site' : null;
}

export const createWo = {
  cap: 'createWO',
  validate(ctx, { faultIds, assigneeId }) {
    const e = groupCheck(ctx, faultIds);
    if (e) return e;
    if (assigneeId && !ctx.can('assignWO')) return 'forbidden';
    if (assigneeId && !ctx.repo.get('users', assigneeId)?.active) return 'invalid_assignee';
    return null;
  },
  apply(ctx, { faultIds, title, assigneeId }) {
    const faults = faultIds.map((id) => ctx.repo.get('faults', id));
    const wo = woForFaults(ctx, faults, { title, assigneeId });
    const writes = [{ collection: 'orgs', record: ctx.org }, { collection: 'workOrders', record: wo }];
    for (const f of faults) writes.push({ collection: 'faults', record: stamp(ctx, { ...f, status: 'wo_created', woId: wo.id, triagedBy: f.triagedBy || ctx.actor.id, triagedAt: f.triagedAt || ctx.now }) });
    return {
      writes, ...woAuditFor(wo, faults),
      extraAudits: faults.map((f) => ({ ...fAudit(f, 'audit.fault.toWo', { wo: wo.number }), action: 'fault.createWo', after: { woId: wo.id } })),
      notify: wo.assigneeId ? [{ userId: wo.assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: `#/work-orders/${wo.id}` }] : [],
      after: { status: wo.status, priority: wo.priority, faults: faults.length }, result: { id: wo.id, number: wo.number },
    };
  },
};

export const linkWo = {
  cap: 'createWO',
  validate(ctx, { faultIds, woId }) {
    const e = groupCheck(ctx, faultIds);
    if (e) return e;
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    if (!isActive(wo)) return 'wo_locked';
    return faultIds.some((id) => ctx.repo.get('faults', id).siteId !== wo.siteId) ? 'cross_site' : null;
  },
  apply(ctx, { faultIds, woId }) {
    const wo = ctx.repo.get('workOrders', woId);
    const faults = faultIds.map((id) => ctx.repo.get('faults', id));
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, faultIds: [...new Set([...(wo.faultIds || []), ...faultIds])] }) },
        ...faults.map((f) => ({ collection: 'faults', record: stamp(ctx, { ...f, status: 'wo_created', woId, triagedBy: f.triagedBy || ctx.actor.id, triagedAt: f.triagedAt || ctx.now }) }))],
      entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
      summary: { key: 'audit.fault.linked', params: { number: wo.number, faults: faults.map((f) => f.number).join(', ') } }, after: { faultIds },
    };
  },
};

// ---- Condition reports ----
export const conditionCreate = {
  cap: 'reportFault',
  validate(ctx, { equipmentId, rating, observations, nextCheckDate, inspectionId, photos }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (!H.currentPosition(ctx.repo, eq.id)) return 'not_installed';
    if (![1, 2, 3, 4, 5].includes(Number(rating))) return 'invalid_rating';
    if (!txt(observations)) return 'observations_required';
    if (nextCheckDate && !DATE.test(nextCheckDate)) return 'invalid_date';
    if (inspectionId && !ctx.repo.get('inspections', inspectionId)) return 'not_found';
    return validPhotos(ctx, photos);
  },
  apply(ctx, p) {
    const { repo } = ctx;
    const eq = repo.get('equipment', p.equipmentId);
    const pos = H.currentPosition(repo, eq.id);
    const rating = Number(p.rating);
    const cr = {
      id: ctx.newId('cr'), number: nextNo(ctx, 'condition', 'CR'), equipmentId: eq.id, positionId: pos.id, siteId: H.siteOf(repo, pos.id)?.id ?? null, rating,
      observations: txt(p.observations), recommendedAction: txt(p.recommendedAction), nextCheckDate: p.nextCheckDate || null, inspectionId: p.inspectionId || null, faultId: null, ...meta(ctx),
    };
    const writes = [];
    const extraAudits = [];
    const result = { id: cr.id, number: cr.number };
    if (p.raiseFault && rating <= 2) {
      const f = buildFault(ctx, { positionId: pos.id, equipmentId: eq.id, title: `${repo.get('positions', pos.id).code}: ${txt(p.observations).slice(0, 80)}`, description: txt(p.observations),
        recommendedAction: cr.recommendedAction, severity: ratingSeverity(rating), category: p.category || 'electrical', source: 'condition', conditionReportId: cr.id });
      cr.faultId = f.id;
      writes.push({ collection: 'faults', record: f });
      extraAudits.push({ ...fAudit(f, 'audit.fault.report', { title: f.title }), action: 'fault.report', after: { severity: f.severity } });
      Object.assign(result, { faultId: f.id, faultNumber: f.number });
    }
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'conditionReports', record: cr });
    writes.push(...photoDocs(ctx, 'condition', cr.id, cr.siteId, p.photos));
    return {
      writes, extraAudits, entityType: 'equipment', entityId: eq.id, siteId: cr.siteId, positionId: pos.id, after: { rating, number: cr.number },
      summary: { key: 'audit.condition.create', params: { number: cr.number, asset: eq.assetCode || eq.serial, rating: { t: `cond.ratings.${rating}` } } }, result,
    };
  },
};
