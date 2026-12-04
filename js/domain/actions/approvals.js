import * as eq from './equipment.js';
import { siteOf } from '../hierarchy.js';
import { recipientsFor } from '../notifications.js';
import { isActive } from '../workorders.js';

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
    if (decision === 'approved') {
      const e = APPROVAL_TYPES[a.type].validate(ctx, a.payload);
      if (e) return { code: 'approval_invalid', details: [asDetails(e)] };
    }
    return null;
  },
  apply(ctx, { approvalId, decision, note }) {
    const a = ctx.repo.get('approvals', approvalId);
    const pos = ctx.repo.get('positions', a.positionId);
    const next = { ...a, status: decision, decidedBy: ctx.actor.id, decidedAt: ctx.now, decisionNote: String(note || '').trim() || null, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    const writes = [{ collection: 'approvals', record: next }];
    const extraAudits = [];
    let result = {};
    if (decision === 'approved') {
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
