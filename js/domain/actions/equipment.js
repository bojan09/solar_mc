import { currentPosition, currentEquipment, currentInstallation, siteOf } from '../hierarchy.js';
import { buildWorkOrder, isActive } from '../workorders.js';

const DISPOSITIONS = ['removed', 'rma', 'scrapped'];
const UNIT_KINDS = ['inverter', 'module'];

function addYears(iso, n) {
  const d = new Date(iso);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
}
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const serialTaken = (repo, serial) => {
  const s = String(serial).trim().toLowerCase();
  return repo.all('equipment').some((e) => e.serial.toLowerCase() === s);
};
const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });

function newUnit(ctx, { modelId, serial, cost, date }) {
  const m = ctx.repo.get('models', modelId);
  const at = date ? `${date}T09:00:00Z` : ctx.now;
  return {
    id: ctx.newId('eq'), modelId, serial: String(serial).trim(), status: 'operational', lifecycle: 'installed',
    purchaseDate: at.slice(0, 10), purchaseCost: cost !== undefined && cost !== null && cost !== '' ? Math.round(Number(cost)) : m.price,
    warrantyEnd: addYears(at, m.warrantyYears), replacesId: null, replacedById: null, ...meta(ctx),
  };
}
const installation = (ctx, equipmentId, positionId, reason) => ({
  id: ctx.newId('ins'), equipmentId, positionId, from: ctx.now, to: null, reason, endReason: null, ...meta(ctx),
});

function validateNewUnit(ctx, pos, { modelId, serial, cost }) {
  const m = ctx.repo.get('models', modelId);
  if (!m || m.type !== pos.kind) return 'model_mismatch';
  if (!String(serial || '').trim()) return 'serial_required';
  if (serialTaken(ctx.repo, serial)) return 'serial_taken';
  if (cost !== undefined && cost !== null && cost !== '' && !(Number(cost) >= 0)) return 'invalid_amount';
  return null;
}

export const setStatus = {
  cap: 'editRecords',
  validate(ctx, { equipmentId, status, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (!ctx.settings.statuses?.some((s) => s.id === status)) return 'invalid_status';
    if (eq.status === status) return 'same_status';
    if (!reason || !String(reason).trim()) return 'reason_required';
    return null;
  },
  apply(ctx, { equipmentId, status, reason }) {
    const { repo } = ctx;
    const eq = repo.get('equipment', equipmentId);
    const pos = currentPosition(repo, eq.id);
    const site = pos ? siteOf(repo, pos.id) : null;
    const writes = [{ collection: 'equipment', record: stamp(ctx, { ...eq, status }) }];
    const extraAudits = [];
    const result = { followUp: null };
    if (status === 'not_working' && pos) {
      const openWo = repo.where('workOrders', (w) => w.positionId === pos.id && isActive(w) && w.type !== 'preventive')[0];
      result.followUp = openWo ? 'existing' : ctx.settings.faultRule;
      result.woId = openWo?.id || null;
      if (!openWo && ctx.settings.faultRule === 'auto') {
        const { wo, org } = buildWorkOrder(ctx, { positionId: pos.id, title: `${pos.code}: не работи`, description: String(reason).trim() });
        writes.push({ collection: 'orgs', record: org }, { collection: 'workOrders', record: wo });
        extraAudits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: pos.id, summary: { key: 'audit.wo.auto', params: { number: wo.number } } });
        result.woId = wo.id;
        result.woNumber = wo.number;
      }
    }
    return {
      writes, extraAudits, result,
      entityType: 'equipment', entityId: eq.id, siteId: site?.id ?? null, positionId: pos?.id ?? null,
      before: { status: eq.status }, after: { status }, reason: String(reason).trim(),
      summary: { key: 'audit.equipment.setStatus', params: { code: pos?.code ?? eq.serial, from: { t: `status.${eq.status}` }, to: { t: `status.${status}` } } },
    };
  },
};

export const replace = {
  cap: 'directEquipment',
  validate(ctx, p) {
    const pos = ctx.repo.get('positions', p.positionId);
    if (!pos) return 'not_found';
    if (!UNIT_KINDS.includes(pos.kind)) return 'invalid_position';
    if (!currentEquipment(ctx.repo, pos.id)) return 'no_equipment';
    const e = validateNewUnit(ctx, pos, p);
    if (e) return e;
    if (!DISPOSITIONS.includes(p.disposition)) return 'invalid_disposition';
    if (!String(p.reason || '').trim()) return 'reason_required';
    if (p.woId && !ctx.repo.get('workOrders', p.woId)) return 'not_found';
    return null;
  },
  apply(ctx, p) {
    const { repo } = ctx;
    const pos = repo.get('positions', p.positionId);
    const old = currentEquipment(repo, pos.id);
    const ins = currentInstallation(repo, pos.id);
    const unit = { ...newUnit(ctx, p), replacesId: old.id };
    const writes = [
      { collection: 'installations', record: stamp(ctx, { ...ins, to: ctx.now, endReason: 'replaced' }) },
      { collection: 'equipment', record: stamp(ctx, { ...old, lifecycle: p.disposition, status: 'out_of_service', replacedById: unit.id }) },
      { collection: 'equipment', record: unit },
      { collection: 'installations', record: installation(ctx, unit.id, pos.id, 'replacement') },
    ];
    if (p.woId) {
      const m = repo.get('models', p.modelId);
      writes.push({ collection: 'costLines', record: {
        id: ctx.newId('cost'), workOrderId: p.woId, purchaseOrderId: null, warrantyClaimId: null, kind: 'replacement',
        equipmentId: unit.id, quantity: 1, unitCost: unit.purchaseCost, amount: unit.purchaseCost, date: ctx.today,
        note: `${m.manufacturer} ${m.model} ${unit.serial}`, ...meta(ctx),
      } });
    }
    return {
      writes, entityType: 'position', entityId: pos.id, siteId: siteOf(repo, pos.id)?.id ?? null, positionId: pos.id,
      before: { equipmentId: old.id, serial: old.serial }, after: { equipmentId: unit.id, serial: unit.serial },
      reason: String(p.reason).trim(),
      summary: { key: 'audit.equipment.replace', params: { code: pos.code, old: old.serial, new: unit.serial } },
      result: { equipmentId: unit.id },
    };
  },
};

export const transfer = {
  cap: 'directEquipment',
  validate(ctx, { equipmentId, toPositionId, reason }) {
    const { repo } = ctx;
    const eq = repo.get('equipment', equipmentId);
    const target = repo.get('positions', toPositionId);
    if (!eq || !target) return 'not_found';
    if (eq.lifecycle === 'scrapped') return 'unit_scrapped';
    if (repo.get('models', eq.modelId).type !== target.kind) return 'model_mismatch';
    if (currentPosition(repo, eq.id)?.id === target.id) return 'same_position';
    if (currentEquipment(repo, target.id)) return 'position_occupied';
    if (!String(reason || '').trim()) return 'reason_required';
    return null;
  },
  apply(ctx, { equipmentId, toPositionId, reason }) {
    const { repo } = ctx;
    const eq = repo.get('equipment', equipmentId);
    const from = currentPosition(repo, eq.id);
    const target = repo.get('positions', toPositionId);
    const writes = [];
    if (from) writes.push({ collection: 'installations', record: stamp(ctx, { ...currentInstallation(repo, from.id), to: ctx.now, endReason: 'transferred' }) });
    writes.push({ collection: 'installations', record: installation(ctx, eq.id, target.id, 'transfer') });
    writes.push({ collection: 'equipment', record: stamp(ctx, { ...eq, lifecycle: 'installed' }) });
    return {
      writes, entityType: 'equipment', entityId: eq.id, siteId: siteOf(repo, target.id)?.id ?? null, positionId: target.id,
      before: { positionId: from?.id ?? null }, after: { positionId: target.id }, reason: String(reason).trim(),
      summary: { key: 'audit.equipment.transfer', params: { serial: eq.serial, from: from?.code ?? '—', to: target.code } },
      result: { equipmentId: eq.id },
    };
  },
};

export const create = {
  cap: 'directEquipment',
  validate(ctx, p) {
    const pos = ctx.repo.get('positions', p.positionId);
    if (!pos) return 'not_found';
    if (!UNIT_KINDS.includes(pos.kind)) return 'invalid_position';
    if (currentEquipment(ctx.repo, pos.id)) return 'position_occupied';
    const e = validateNewUnit(ctx, pos, p);
    if (e) return e;
    if (!String(p.reason || '').trim()) return 'reason_required';
    return null;
  },
  apply(ctx, p) {
    const { repo } = ctx;
    const pos = repo.get('positions', p.positionId);
    const unit = newUnit(ctx, p);
    return {
      writes: [{ collection: 'equipment', record: unit }, { collection: 'installations', record: installation(ctx, unit.id, pos.id, 'new') }],
      entityType: 'position', entityId: pos.id, siteId: siteOf(repo, pos.id)?.id ?? null, positionId: pos.id,
      after: { equipmentId: unit.id, serial: unit.serial }, reason: String(p.reason).trim(),
      summary: { key: 'audit.equipment.create', params: { code: pos.code, serial: unit.serial } },
      result: { equipmentId: unit.id },
    };
  },
};
