import { currentPosition } from '../hierarchy.js';

export const CLAIM_FLOW = { draft: ['submitted'], submitted: ['approved', 'rejected'], approved: ['shipped'], shipped: ['credited'] };
const meta = (ctx) => ({ createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });

export const create = {
  cap: 'updateWO',
  validate(ctx, { woId }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    const eq = wo.equipmentId && ctx.repo.get('equipment', wo.equipmentId);
    if (!eq) return 'no_equipment';
    if (eq.warrantyEnd < ctx.today) return 'out_of_warranty';
    if (ctx.repo.where('warrantyClaims', (c) => c.workOrderId === woId).length) return 'claim_exists';
    return null;
  },
  apply(ctx, { woId, note }) {
    const { repo } = ctx;
    const wo = repo.get('workOrders', woId);
    const eq = repo.get('equipment', wo.equipmentId);
    const m = repo.get('models', eq.modelId);
    const claim = {
      id: ctx.newId('wc'), orgId: wo.orgId, workOrderId: wo.id, equipmentId: eq.id, manufacturer: m.manufacturer,
      status: 'draft', rmaNumber: '', creditedAmount: 0, note: String(note || '').trim(),
      history: [{ at: ctx.now, status: 'draft', by: ctx.actor.id }], ...meta(ctx),
    };
    return {
      writes: [{ collection: 'warrantyClaims', record: claim }], entityType: 'warrantyClaim', entityId: claim.id,
      siteId: wo.siteId, positionId: wo.positionId, after: { status: 'draft' },
      summary: { key: 'audit.warranty.create', params: { number: wo.number, serial: eq.serial } }, result: { id: claim.id },
    };
  },
};

export const advance = {
  cap: 'updateWO',
  validate(ctx, { claimId, to, rmaNumber, creditedAmount }) {
    const c = ctx.repo.get('warrantyClaims', claimId);
    if (!c) return 'not_found';
    if (!(CLAIM_FLOW[c.status] || []).includes(to)) return 'invalid_transition';
    if (to === 'approved' && !String(rmaNumber || c.rmaNumber || '').trim()) return 'rma_required';
    if (to === 'credited' && !(Number(creditedAmount) > 0)) return 'invalid_amount';
    return null;
  },
  apply(ctx, { claimId, to, rmaNumber, creditedAmount }) {
    const { repo } = ctx;
    const c = repo.get('warrantyClaims', claimId);
    const wo = repo.get('workOrders', c.workOrderId);
    const next = {
      ...c, status: to, rmaNumber: String(rmaNumber || c.rmaNumber || '').trim(),
      history: [...c.history, { at: ctx.now, status: to, by: ctx.actor.id }], updatedAt: ctx.now, updatedBy: ctx.actor.id,
    };
    const writes = [];
    if (to === 'credited') {
      next.creditedAmount = Math.round(Number(creditedAmount));
      writes.push({ collection: 'costLines', record: {
        id: ctx.newId('cost'), orgId: c.orgId, workOrderId: c.workOrderId, purchaseOrderId: null, warrantyClaimId: c.id,
        kind: 'warranty_credit', quantity: 1, unitCost: -next.creditedAmount, amount: -next.creditedAmount, date: ctx.today,
        note: `RMA ${next.rmaNumber}`, ...meta(ctx),
      } });
    }
    writes.unshift({ collection: 'warrantyClaims', record: next });
    const pos = currentPosition(repo, c.equipmentId);
    return {
      writes, entityType: 'warrantyClaim', entityId: c.id, siteId: wo?.siteId ?? null, positionId: wo?.positionId ?? pos?.id ?? null,
      before: { status: c.status }, after: { status: to },
      summary: { key: 'audit.warranty.advance', params: { number: wo?.number ?? '', status: { t: `warranty.status.${to}` } } },
    };
  },
};
