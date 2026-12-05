import * as eq from './equipment.js';
import { siteOf } from '../hierarchy.js';
import { recipientsFor } from '../notifications.js';
import { isActive } from '../workorders.js';
import { historyOf, isReview, reviewRecord, reviewNotify, rulesOf, isEscalated } from '../reviews.js';

export const APPROVAL_TYPES = { replace_equipment: eq.replace, create_equipment: eq.create, transfer_equipment: eq.transfer };
const ACTION_NAME = { replace_equipment: 'equipment.replace', create_equipment: 'equipment.create', transfer_equipment: 'equipment.transfer' };
export const targetPositionId = (type, p) => (type === 'transfer_equipment' ? p.toPositionId : p.positionId);
const asDetails = (e) => (typeof e === 'string' ? e : e.code);
const typeT = (type) => ({ t: `approvals.type.${type}` });

export const request = {
  cap: 'createWO',
  validate(ctx, { type, payload = {} }) {
    const h = APPROVAL_TYPES[type];
    if (!h) return 'invalid_type';
    const e = h.validate(ctx, payload);
    if (e) return { code: 'approval_invalid', details: [asDetails(e)] };
    const pos = targetPositionId(type, payload);
    if (ctx.repo.where('approvals', (a) => a.status === 'pending' && a.positionId === pos).length) return 'approval_pending';
    if (payload.woId) {
      const wo = ctx.repo.get('workOrders', payload.woId);
      if (!wo || !isActive(wo)) return 'wo_locked';
    }
    return null;
  },
  apply(ctx, { type, payload, note }) {
    const { repo } = ctx;
    const pos = repo.get('positions', targetPositionId(type, payload));
    const siteId = siteOf(repo, pos.id)?.id ?? null;
    const a = {
      id: ctx.newId('apr'), orgId: ctx.actor.orgId, type, payload, status: 'pending', note: String(note || '').trim(),
      requestedBy: ctx.actor.id, requestedAt: ctx.now, decidedBy: null, decidedAt: null, decisionNote: null,
      siteId, positionId: pos.id, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id,
    };
    const writes = [{ collection: 'approvals', record: a }];
    // A request raised from a running WO parks it until the decision (V2.9).
    const wo = payload.woId ? repo.get('workOrders', payload.woId) : null;
    if (wo && wo.status === 'in_progress') writes.push({ collection: 'workOrders', record: { ...wo, status: 'waiting_approval', approvalId: a.id, waitReason: null, updatedAt: ctx.now, updatedBy: ctx.actor.id } });
    return {
      writes, entityType: 'approval', entityId: a.id, siteId, positionId: pos.id,
      after: { type, status: 'pending' }, reason: a.note || null,
      summary: { key: 'audit.approval.request', params: { type: typeT(type), code: pos.code } },
      notify: recipientsFor(repo, 'approvals').map((u) => ({ userId: u.id, event: 'approval.requested', title: { key: 'notify.approvalRequested', params: { code: pos.code } }, link: '#/approvals' })),
      result: { id: a.id },
    };
  },
};

export const decide = {
  cap: 'approveEquipment',
  validate(ctx, { approvalId, decision, note }) {
    const a = ctx.repo.get('approvals', approvalId);
    if (!a) return 'not_found';
    if (a.status !== 'pending') return 'approval_decided';
    if (!['approved', 'rejected'].includes(decision)) return 'invalid_decision';
    if (decision === 'rejected' && !String(note || '').trim()) return 'reason_required';
    if (decision === 'approved' && !isReview(a.type)) {
      const e = APPROVAL_TYPES[a.type].validate(ctx, a.payload);
      if (e) return { code: 'approval_invalid', details: [asDetails(e)] };
    }
    return null;
  },
  apply(ctx, { approvalId, decision, note }) {
    const a = ctx.repo.get('approvals', approvalId);
    const pos = ctx.repo.get('positions', a.positionId);
    const dn = String(note || '').trim();
    const next = { ...a, status: decision, decidedBy: ctx.actor.id, decidedAt: ctx.now, decisionNote: dn || null, history: [...historyOf(a), { at: ctx.now, by: ctx.actor.id, action: decision, note: dn }], updatedAt: ctx.now, updatedBy: ctx.actor.id };
    const writes = [{ collection: 'approvals', record: next }];
    const extraAudits = [];
    let result = {};
    if (decision === 'approved' && !isReview(a.type)) {
      const eff = APPROVAL_TYPES[a.type].apply(ctx, a.payload);
      writes.push(...eff.writes);
      const { writes: _w, extraAudits: ex = [], notify: _n, result: r, noop: _x, ...fields } = eff;
      extraAudits.push({ ...fields, action: ACTION_NAME[a.type] }, ...ex);
      result = r || {};
    }
    const notify = [{ userId: a.requestedBy, event: 'approval.decided', title: { key: `notify.approval.${decision}`, params: { code: pos?.code ?? '' } }, link: '#/approvals' }];
    const wo = a.payload?.woId ? ctx.repo.get('workOrders', a.payload.woId) : null;
    if (wo && wo.status === 'waiting_approval') {
      writes.push({ collection: 'workOrders', record: { ...wo, status: 'in_progress', approvalId: null, updatedAt: ctx.now, updatedBy: ctx.actor.id } });
      extraAudits.push({ action: 'wo.transition', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, before: { status: 'waiting_approval' }, after: { status: 'in_progress' },
        summary: { key: 'audit.wo.approvalDone', params: { number: wo.number, decision: { t: `approvals.status.${decision}` } } } });
      if (wo.assigneeId && wo.assigneeId !== a.requestedBy) notify.push({ userId: wo.assigneeId, event: 'approval.decided', title: { key: `notify.approval.${decision}`, params: { code: pos?.code ?? '' } }, link: `#/work-orders/${wo.id}` });
    }
    return {
      writes, extraAudits, result, notify, entityType: 'approval', entityId: a.id, siteId: a.siteId, positionId: a.positionId,
      before: { status: 'pending' }, after: { status: decision }, reason: next.decisionNote,
      summary: { key: `audit.approval.${decision}`, params: { type: typeT(a.type), code: pos?.code ?? '' } },
    };
  },
};

// ---- V4.5 ----
// A person asks for a review of work that is already done. Technicians may ask for their own work orders; the Owner for any.
export const requestReview = {
  cap: 'createWO',
  validate(ctx, { type, woId, note } = {}) {
    if (!['wo_review', 'incident_review'].includes(type) && type !== 'major_expense') return 'invalid_type';
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    if (ctx.actor.role !== 'admin' && wo.assigneeId !== ctx.actor.id && wo.reportedBy !== ctx.actor.id) return 'forbidden';
    if (!['completed', 'closed'].includes(wo.status)) return 'invalid_transition';
    if (ctx.repo.where('approvals', (a) => a.type === type && a.payload?.woId === woId && a.status === 'pending').length) return 'approval_pending';
    return note != null && typeof note !== 'string' ? 'invalid_field' : null;
  },
  apply(ctx, { type, woId, note }) {
    const wo = ctx.repo.get('workOrders', woId);
    const rec = reviewRecord(ctx, type, { positionId: wo.positionId, payload: { woId }, note });
    return { writes: [{ collection: 'approvals', record: rec }], entityType: 'approval', entityId: rec.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.approval.review', params: { type: { t: `approvals.type.${type}` }, number: wo.number } }, notify: reviewNotify(ctx, rec, 'notify.review.wo', { number: wo.number }), result: { id: rec.id } };
  },
};

export const comment = {
  cap: 'view',
  validate(ctx, { approvalId, text } = {}) {
    const a = ctx.repo.get('approvals', approvalId);
    if (!a) return 'not_found';
    if (ctx.actor.id !== a.requestedBy && !ctx.can('approveEquipment')) return 'not_found';
    return String(text || '').trim().length < 2 ? 'message_required' : null;
  },
  apply(ctx, { approvalId, text }) {
    const a = ctx.repo.get('approvals', approvalId);
    const entry = { at: ctx.now, by: ctx.actor.id, action: 'comment', note: String(text).trim().slice(0, 1000) };
    const rec = { ...a, history: [...historyOf(a), entry], updatedAt: ctx.now, updatedBy: ctx.actor.id };
    const to = ctx.actor.id === a.requestedBy ? reviewNotify(ctx, a, 'notify.review.comment', { code: ctx.repo.get('positions', a.positionId)?.code || '' }) : [{ userId: a.requestedBy, event: 'approval.decided', title: { key: 'notify.review.comment', params: { code: ctx.repo.get('positions', a.positionId)?.code || '' } }, link: '#/approvals' }];
    return { writes: [{ collection: 'approvals', record: rec }], entityType: 'approval', entityId: a.id, siteId: a.siteId, positionId: a.positionId, summary: { key: 'audit.approval.comment', params: {} }, notify: to };
  },
};

export const setRules = {
  cap: 'configure',
  validate(ctx, { rules } = {}) {
    if (!rules || typeof rules !== 'object') return 'invalid_field';
    const r = rules.major_expense;
    if (r && (typeof r.enabled !== 'boolean' || !(Number(r.threshold) >= 0))) return 'invalid_number';
    if (rules.wo_review && typeof rules.wo_review.enabled !== 'boolean') return 'invalid_field';
    if (rules.incident_review && typeof rules.incident_review.enabled !== 'boolean') return 'invalid_field';
    if ('escalationDays' in rules && !(Number.isInteger(rules.escalationDays) && rules.escalationDays >= 1 && rules.escalationDays <= 30)) return 'invalid_number';
    return null;
  },
  apply(ctx, { rules }) {
    const before = rulesOf(ctx.settings);
    const next = rulesOf({ approvalRules: { ...before, ...rules } });
    return { writes: [{ collection: 'orgs', record: { ...ctx.org, settings: { ...ctx.org.settings, approvalRules: next } } }], entityType: 'org', entityId: ctx.org.id, before, after: next, summary: { key: 'audit.approval.rules', params: {} } };
  },
};

// System job: reviews waiting longer than the Owner's escalation period are flagged once and the Owner is reminded.
export const escalate = {
  cap: 'view',
  validate(ctx) { return ctx.actor.id === 'system' ? null : 'forbidden'; },
  apply(ctx) {
    const rules = rulesOf(ctx.settings);
    const late = ctx.repo.where('approvals', (a) => !a.escalatedAt && isEscalated(a, ctx.today, rules));
    const writes = late.map((a) => ({ collection: 'approvals', record: { ...a, escalatedAt: ctx.now, history: [...historyOf(a), { at: ctx.now, by: 'system', action: 'escalated', note: '' }] } }));
    const notify = late.flatMap((a) => reviewNotify(ctx, a, 'notify.review.escalated', { code: ctx.repo.get('positions', a.positionId)?.code || '' }));
    return { noop: !late.length, writes, notify, silent: !late.length, entityType: 'approval', entityId: late[0]?.id || 'none', siteId: null, positionId: null, summary: { key: 'audit.approval.escalated', params: { n: late.length } }, result: { escalated: late.length } };
  },
};
