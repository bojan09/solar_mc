import { currentPosition, currentEquipment, currentInstallation, siteOf } from '../hierarchy.js';
import { buildWorkOrder, isActive } from '../workorders.js';
import { UNIT_POSITION_KINDS, fitsPosition, nextAssetCode, validateSpecs, splitSpecs } from '../catalog.js';
import { INSTALLABLE_FROM, REMOVE_DISPOSITIONS, FINAL } from '../lifecycle.js';

const DISPOSITIONS = ['removed', 'rma', 'scrapped'];
const UNIT_KINDS = UNIT_POSITION_KINDS;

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

// New serialised unit with its permanent asset ID (allocates from ctx.org counters; callers write ctx.org).
export function newUnit(ctx, { modelId, serial, cost, date, specs }) {
  const m = ctx.repo.get('models', modelId);
  const type = ctx.repo.get('equipmentTypes', m.typeId);
  const at = date ? `${date}T09:00:00Z` : ctx.now;
  const unitSpecs = type ? splitSpecs(type, 'unit', specs || {}) : { core: {}, specs: {} };
  return {
    id: ctx.newId('eq'), assetCode: nextAssetCode(ctx, type?.prefix || 'EQ'), modelId, serial: String(serial).trim(), status: 'operational', lifecycle: 'installed',
    purchaseDate: at.slice(0, 10), purchaseCost: cost !== undefined && cost !== null && cost !== '' ? Math.round(Number(cost)) : m.price,
    warrantyEnd: addYears(at, m.warrantyYears), commissionedAt: at.slice(0, 10), replacesId: null, replacedById: null,
    ...unitSpecs.core, specs: unitSpecs.specs, ...meta(ctx),
  };
}
export const installation = (ctx, equipmentId, positionId, reason) => ({
  id: ctx.newId('ins'), equipmentId, positionId, from: ctx.now, to: null, reason, endReason: null, ...meta(ctx),
});

export function validateNewUnit(ctx, pos, { modelId, serial, cost, specs }) {
  const m = ctx.repo.get('models', modelId);
  if (!m || !fitsPosition(ctx.repo, m, pos)) return 'model_mismatch';
  const type = ctx.repo.get('equipmentTypes', m.typeId);
  const se = validateSpecs(type, 'unit', specs || {});
  if (se) return se;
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
      { collection: 'orgs', record: ctx.org },
      { collection: 'installations', record: stamp(ctx, { ...ins, to: ctx.now, endReason: 'replaced' }) },
      { collection: 'equipment', record: stamp(ctx, { ...old, lifecycle: p.disposition === 'removed' ? 'replaced' : p.disposition, status: 'out_of_service', replacedById: unit.id }) },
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
    if (FINAL.includes(eq.lifecycle)) return 'unit_scrapped';
    if (!fitsPosition(repo, repo.get('models', eq.modelId), target)) return 'model_mismatch';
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
      writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'equipment', record: unit }, { collection: 'installations', record: installation(ctx, unit.id, pos.id, 'new') }],
      entityType: 'position', entityId: pos.id, siteId: siteOf(repo, pos.id)?.id ?? null, positionId: pos.id,
      after: { equipmentId: unit.id, serial: unit.serial }, reason: String(p.reason).trim(),
      summary: { key: 'audit.equipment.create', params: { code: pos.code, serial: unit.serial } },
      result: { equipmentId: unit.id },
    };
  },
};

// Unit corrections: serial (typos; the previous value stays in the audit), dates, cost, unit-level technical fields.
// Applies unit corrections to a copy of the record and reports what changed (shared by the action and bulk imports).
export function unitChange(ctx, eq, changes) {
  const type = ctx.repo.get('equipmentTypes', ctx.repo.get('models', eq.modelId)?.typeId);
  const next = { ...eq };
  const before = {}, after = {};
  const set = (k, v) => { if ((eq[k] ?? null) !== (v ?? null)) { before[k] = eq[k] ?? null; after[k] = v; next[k] = v; } };
  if ('serial' in changes) set('serial', String(changes.serial).trim());
  if ('commissionedAt' in changes) set('commissionedAt', changes.commissionedAt || null);
  if ('warrantyStart' in changes) set('warrantyStart', changes.warrantyStart || null);
  if ('warrantyEnd' in changes) set('warrantyEnd', changes.warrantyEnd || null);
  if ('warrantyProvider' in changes) set('warrantyProvider', String(changes.warrantyProvider || '').trim().slice(0, 120) || null);
  if ('purchaseCost' in changes) set('purchaseCost', Math.round(Number(changes.purchaseCost)));
  if (changes.specs && type) {
    const { core, specs } = splitSpecs(type, 'unit', changes.specs);
    for (const [k, v] of Object.entries(core)) set(k, v);
    const merged = { ...(eq.specs || {}), ...specs };
    if (JSON.stringify(merged) !== JSON.stringify(eq.specs || {})) { before.specs = eq.specs || {}; after.specs = merged; next.specs = merged; }
  }
  return { next, before, after };
}
const UNIT_FIELDS = ['serial', 'commissionedAt', 'warrantyStart', 'warrantyEnd', 'warrantyProvider', 'purchaseCost', 'specs'];
export const updateUnit = {
  cap: 'editRecords',
  validate(ctx, { equipmentId, changes = {} }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    for (const k of Object.keys(changes)) if (!UNIT_FIELDS.includes(k)) return 'invalid_field';
    if ('serial' in changes) {
      if (!String(changes.serial || '').trim()) return 'serial_required';
      const s = String(changes.serial).trim().toLowerCase();
      if (ctx.repo.all('equipment').some((e) => e.id !== eq.id && e.serial.toLowerCase() === s)) return 'serial_taken';
    }
    for (const k of ['commissionedAt', 'warrantyStart', 'warrantyEnd']) if (changes[k] && (!/^\d{4}-\d{2}-\d{2}$/.test(changes[k]) || Number.isNaN(Date.parse(changes[k])) || new Date(changes[k]).toISOString().slice(0, 10) !== changes[k])) return 'invalid_date';
    { const st = 'warrantyStart' in changes ? changes.warrantyStart : eq.warrantyStart, en = 'warrantyEnd' in changes ? changes.warrantyEnd : eq.warrantyEnd; if (st && en && en < st) return 'invalid_date'; }
    if ('warrantyProvider' in changes && typeof changes.warrantyProvider !== 'string' && changes.warrantyProvider != null) return 'invalid_field';
    if ('purchaseCost' in changes && !(Number(changes.purchaseCost) >= 0)) return 'invalid_amount';
    if (changes.specs) {
      const type = ctx.repo.get('equipmentTypes', ctx.repo.get('models', eq.modelId)?.typeId);
      if (type) return validateSpecs(type, 'unit', changes.specs);
    }
    return null;
  },
  apply(ctx, { equipmentId, changes }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    const { next, before, after } = unitChange(ctx, eq, changes);
    const pos = currentPosition(ctx.repo, eq.id);
    return {
      noop: !Object.keys(after).length, writes: [{ collection: 'equipment', record: stamp(ctx, next) }],
      entityType: 'equipment', entityId: eq.id, siteId: pos ? siteOf(ctx.repo, pos.id)?.id ?? null : null, positionId: pos?.id ?? null, before, after,
      summary: { key: 'audit.equipment.update', params: { asset: eq.assetCode || eq.serial, fields: Object.keys(after).join(', ') } },
    };
  },
};

// ---------- V2.7 lifecycle ----------
const unitAudit = (ctx, eq, action, key, extra = {}) => {
  const pos = currentPosition(ctx.repo, eq.id);
  return { action, entityType: 'equipment', entityId: eq.id, siteId: pos ? siteOf(ctx.repo, pos.id)?.id ?? null : null, positionId: pos?.id ?? null,
    summary: { key, params: { asset: eq.assetCode || eq.serial, ...(extra.params || {}) } }, ...extra.fields };
};
const reasonOk = (r) => String(r || '').trim().length > 0;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// New unit into stock (no position): lifecycle 'registered'.
export const register = {
  cap: 'directEquipment',
  validate(ctx, { modelId, serial, cost, specs }) {
    const m = ctx.repo.get('models', modelId);
    if (!m) return 'not_found';
    if (!String(serial || '').trim()) return 'serial_required';
    if (serialTaken(ctx.repo, serial)) return 'serial_taken';
    if (cost !== undefined && cost !== null && cost !== '' && !(Number(cost) >= 0)) return 'invalid_amount';
    const type = ctx.repo.get('equipmentTypes', m.typeId);
    return type ? validateSpecs(type, 'unit', specs || {}) : null;
  },
  apply(ctx, p) {
    const unit = { ...newUnit(ctx, p), lifecycle: 'registered', commissionedAt: null };
    return { writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'equipment', record: unit }], ...unitAudit(ctx, unit, 'equipment.register', 'audit.equipment.register'), after: { lifecycle: 'registered' }, result: { equipmentId: unit.id } };
  },
};

// Existing unit (stock, removed, RMA return) into an empty fitting position.
export const install = {
  cap: 'directEquipment',
  validate(ctx, { equipmentId, positionId, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    const pos = ctx.repo.get('positions', positionId);
    if (!eq || !pos) return 'not_found';
    if (FINAL.includes(eq.lifecycle)) return 'unit_scrapped';
    if (currentPosition(ctx.repo, eq.id)) return 'already_installed';
    if (!INSTALLABLE_FROM.includes(eq.lifecycle)) return 'invalid_transition';
    if (!fitsPosition(ctx.repo, ctx.repo.get('models', eq.modelId), pos)) return 'model_mismatch';
    if (currentEquipment(ctx.repo, pos.id)) return 'position_occupied';
    return reasonOk(reason) ? null : 'reason_required';
  },
  apply(ctx, { equipmentId, positionId, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    const pos = ctx.repo.get('positions', positionId);
    return {
      writes: [{ collection: 'installations', record: installation(ctx, eq.id, pos.id, 'new') }, { collection: 'equipment', record: stamp(ctx, { ...eq, lifecycle: 'installed' }) }],
      entityType: 'equipment', entityId: eq.id, siteId: siteOf(ctx.repo, pos.id)?.id ?? null, positionId: pos.id, before: { lifecycle: eq.lifecycle }, after: { lifecycle: 'installed', positionId: pos.id },
      reason: String(reason).trim(), summary: { key: 'audit.equipment.install', params: { asset: eq.assetCode || eq.serial, code: pos.code } },
    };
  },
};

export const commission = {
  cap: 'directEquipment',
  validate(ctx, { equipmentId, date }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (!currentPosition(ctx.repo, eq.id)) return 'not_installed';
    if (!DATE_RE.test(String(date || ''))) return 'invalid_date';
    return date > ctx.today ? 'date_in_future' : null;
  },
  apply(ctx, { equipmentId, date }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    return { writes: [{ collection: 'equipment', record: stamp(ctx, { ...eq, commissionedAt: date }) }], ...unitAudit(ctx, eq, 'equipment.commission', 'audit.equipment.commission', { params: { date } }),
      before: { commissionedAt: eq.commissionedAt || null }, after: { commissionedAt: date } };
  },
};

// Take an installed unit out without a replacement; the position becomes empty.
export const remove = {
  cap: 'directEquipment',
  validate(ctx, { equipmentId, disposition, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (!currentPosition(ctx.repo, eq.id)) return 'not_installed';
    if (!REMOVE_DISPOSITIONS.includes(disposition)) return 'invalid_disposition';
    return reasonOk(reason) ? null : 'reason_required';
  },
  apply(ctx, { equipmentId, disposition, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    const pos = currentPosition(ctx.repo, eq.id);
    const ins = currentInstallation(ctx.repo, pos.id);
    const audit = unitAudit(ctx, eq, 'equipment.remove', 'audit.equipment.remove', { params: { code: pos.code, disposition: { t: `lifecycle.${disposition}` } } });
    return {
      writes: [{ collection: 'installations', record: stamp(ctx, { ...ins, to: ctx.now, endReason: 'removed' }) }, { collection: 'equipment', record: stamp(ctx, { ...eq, lifecycle: disposition, status: disposition === 'registered' ? eq.status : 'out_of_service' }) }],
      ...audit, before: { lifecycle: eq.lifecycle, positionId: pos.id }, after: { lifecycle: disposition, positionId: null }, reason: String(reason).trim(),
    };
  },
};

export const retire = {
  cap: 'directEquipment',
  validate(ctx, { equipmentId, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (currentPosition(ctx.repo, eq.id)) return 'still_installed';
    if (eq.lifecycle === 'retired') return 'no_change';
    return reasonOk(reason) ? null : 'reason_required';
  },
  apply(ctx, { equipmentId, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    return { writes: [{ collection: 'equipment', record: stamp(ctx, { ...eq, lifecycle: 'retired', status: 'out_of_service', retiredAt: ctx.now }) }],
      ...unitAudit(ctx, eq, 'equipment.retire', 'audit.equipment.retire'), before: { lifecycle: eq.lifecycle }, after: { lifecycle: 'retired' }, reason: String(reason).trim() };
  },
};
