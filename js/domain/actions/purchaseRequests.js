import { prNumber, pendingFor } from '../replenishment.js';
import { buildPo } from './inventory.js';
import { partQty } from '../inventory.js';

// V4.14: Owner (managePOs). A purchase request is a decision record; converting it creates a DRAFT purchase order only.
const audit = (r, key, params = {}) => ({ entityType: 'purchaseRequest', entityId: r.id, siteId: null, positionId: null, summary: { key, params: { number: r.number, ...params } } });
const hist = (r, ctx, action, note = '') => [...(r.history || []), { at: ctx.now, by: ctx.actor.id, action, note }];
const get = (ctx, id) => ctx.repo.get('purchaseRequests', id);

export const create = {
  cap: 'managePOs',
  validate(ctx, { partId, qty, reason } = {}) {
    const p = ctx.repo.get('parts', partId);
    if (!p) return 'not_found';
    if (!Number.isInteger(qty) || qty < 1 || qty > 100000) return 'invalid_number';
    if (String(reason || '').trim().length < 3) return 'reason_required';
    return pendingFor(ctx.repo, partId) ? 'request_open' : null;
  },
  apply(ctx, { partId, qty, reason }) {
    const p = ctx.repo.get('parts', partId);
    const r = { id: ctx.newId('prq'), orgId: ctx.actor.orgId, number: prNumber(ctx.repo), partId, qty, reason: String(reason).trim().slice(0, 300), stockAtRequest: partQty(ctx.repo, partId), estUnitCost: p.unitCost, supplierId: p.supplierId || null, status: 'pending', requestedBy: ctx.actor.id, requestedAt: ctx.now, decidedBy: null, decidedAt: null, decisionNote: '', poId: null, history: [{ at: ctx.now, by: ctx.actor.id, action: 'requested', note: String(reason).trim() }], createdAt: ctx.now, updatedAt: ctx.now };
    return { writes: [{ collection: 'purchaseRequests', record: r }], ...audit(r, 'audit.pr.create', { part: p.name, qty }), result: { id: r.id, number: r.number } };
  },
};
export const decide = {
  cap: 'managePOs',
  validate(ctx, { requestId, decision, note } = {}) {
    const r = get(ctx, requestId);
    if (!r) return 'not_found';
    if (r.status !== 'pending') return 'approval_decided';
    if (!['approved', 'rejected'].includes(decision)) return 'invalid_decision';
    return decision === 'rejected' && String(note || '').trim().length < 3 ? 'reason_required' : null;
  },
  apply(ctx, { requestId, decision, note }) {
    const r = get(ctx, requestId);
    const next = { ...r, status: decision, decidedBy: ctx.actor.id, decidedAt: ctx.now, decisionNote: String(note || '').trim(), history: hist(r, ctx, decision, String(note || '').trim()), updatedAt: ctx.now };
    return { writes: [{ collection: 'purchaseRequests', record: next }], ...audit(r, `audit.pr.${decision}`), reason: next.decisionNote || null };
  },
};
export const toPo = {
  cap: 'managePOs',
  validate(ctx, { requestId } = {}) {
    const r = get(ctx, requestId);
    if (!r) return 'not_found';
    if (r.status !== 'approved') return 'invalid_transition';
    const p = ctx.repo.get('parts', r.partId);
    return p?.supplierId && ctx.repo.get('suppliers', p.supplierId) ? null : 'no_supplier';
  },
  apply(ctx, { requestId }) {
    const r = get(ctx, requestId);
    const p = ctx.repo.get('parts', r.partId);
    const po = buildPo(ctx, { supplierId: p.supplierId, lines: [{ partId: p.id, qty: r.qty, unitPrice: p.unitCost }], notes: `From purchase request ${r.number}` });
    const next = { ...r, status: 'converted', poId: po.id, history: hist(r, ctx, 'converted', po.number), updatedAt: ctx.now };
    return { writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'purchaseOrders', record: po }, { collection: 'purchaseRequests', record: next }], ...audit(r, 'audit.pr.converted', { po: po.number }), result: { poId: po.id, poNumber: po.number } };
  },
};
