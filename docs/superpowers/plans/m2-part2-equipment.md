# M2 Part 2 — Equipment lifecycle, approvals, warranty, QR (Tasks 5–7)

### Task 5: Replace / transfer / create, and the fault rule

**File:** `js/domain/actions/equipment.js`

```js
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
      const openWo = repo.where('workOrders', (w) => w.positionId === pos.id && isActive(w))[0];
      result.followUp = openWo ? 'existing' : ctx.settings.faultRule;
      result.woId = openWo?.id || null;
      if (!openWo && ctx.settings.faultRule === 'auto') {
        const { wo, org } = buildWorkOrder(ctx, { positionId: pos.id, title: `${pos.code}: not working`, description: String(reason).trim() });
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
```

### Task 6: Approvals and warranty

**File:** `js/domain/actions/approvals.js`

```js
import * as eq from './equipment.js';
import { siteOf } from '../hierarchy.js';
import { admins } from './workorders.js';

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
    return {
      writes: [{ collection: 'approvals', record: a }], entityType: 'approval', entityId: a.id, siteId, positionId: pos.id,
      after: { type, status: 'pending' }, reason: a.note || null,
      summary: { key: 'audit.approval.request', params: { type: typeT(type), code: pos.code } },
      notify: admins(repo).map((u) => ({ userId: u.id, event: 'approval.requested', title: { key: 'notify.approvalRequested', params: { code: pos.code } }, link: '#/approvals' })),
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
    return {
      writes, extraAudits, result, entityType: 'approval', entityId: a.id, siteId: a.siteId, positionId: a.positionId,
      before: { status: 'pending' }, after: { status: decision }, reason: next.decisionNote,
      summary: { key: `audit.approval.${decision}`, params: { type: typeT(a.type), code: pos?.code ?? '' } },
      notify: [{ userId: a.requestedBy, event: 'approval.decided', title: { key: `notify.approval.${decision}`, params: { code: pos?.code ?? '' } }, link: '#/approvals' }],
    };
  },
};
```

**File:** `js/domain/actions/warranty.js`

```js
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
```

### Task 7: Lifecycle and QR helpers, with tests

**File:** `js/domain/lifecycle.js`

```js
// Chronological lifecycle of one physical unit, derived from installations, WOs, audits and claims.
const IN = { initial: 'installed', new: 'installed', replacement: 'installed', transfer: 'transferred' };

export function lifecycleEvents(repo, equipmentId) {
  const eq = repo.get('equipment', equipmentId);
  if (!eq) return [];
  const ev = [];
  for (const i of repo.where('installations', (x) => x.equipmentId === equipmentId)) {
    const code = repo.get('positions', i.positionId)?.code;
    ev.push({ at: i.from, kind: IN[i.reason] || 'installed', positionId: i.positionId, code, replacesId: i.reason === 'replacement' ? eq.replacesId : null });
    if (i.to) ev.push({ at: i.to, kind: i.endReason === 'replaced' ? 'replaced' : 'removed', positionId: i.positionId, code, disposition: i.endReason === 'replaced' ? eq.lifecycle : null, replacedById: i.endReason === 'replaced' ? eq.replacedById : null });
  }
  for (const wo of repo.where('workOrders', (w) => w.equipmentId === equipmentId && w.status === 'completed')) {
    ev.push({ at: wo.completedAt, kind: wo.type === 'inspection_followup' ? 'inspected' : 'repaired', woId: wo.id, number: wo.number, remedyCode: wo.remedyCode });
  }
  for (const a of repo.where('audit', (x) => x.entityId === equipmentId && x.action === 'equipment.setStatus')) {
    ev.push({ at: a.at, kind: 'status', from: a.before?.status, to: a.after?.status, actorId: a.actorId, reason: a.reason });
  }
  for (const c of repo.where('warrantyClaims', (x) => x.equipmentId === equipmentId)) {
    for (const h of c.history) ev.push({ at: h.at, kind: 'warranty', status: h.status, claimId: c.id, workOrderId: c.workOrderId });
  }
  return ev.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
```

**File:** `js/domain/qr.js`

```js
// QR payloads encode an immutable record id, never a name or serial.
// Positions (blocks, inverter slots) and physical units each have their own identity.
export const qrHash = (id) => `#/q/${encodeURIComponent(id)}`;
export const qrUrl = (pageUrl, id) => `${String(pageUrl).split('#')[0]}${qrHash(id)}`;

export function extractId(text) {
  const s = String(text || '').trim();
  const m = s.match(/#\/q\/([^?#\s]+)/);
  return m ? decodeURIComponent(m[1]) : s;
}

export function resolveQr(repo, id) {
  const p = repo.get('positions', id);
  if (p) return { type: 'position', record: p };
  const e = repo.get('equipment', id);
  if (e) return { type: 'equipment', record: e };
  return null;
}
```

**File:** `tests/domain/equipment-m2.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import * as H from '../../js/domain/hierarchy.js';
import { lifecycleEvents } from '../../js/domain/lifecycle.js';
import { qrUrl, extractId, resolveQr } from '../../js/domain/qr.js';
import { woCost, isActive } from '../../js/domain/workorders.js';

const replacement = (f, extra = {}) => ({ positionId: f.inv.id, modelId: 'mdl_hua100', serial: 'HV21NEW0001', disposition: 'rma', reason: 'IGBT failure', ...extra });

test('replace: employee forbidden by default; admin replaces and both histories survive', async () => {
  const f = await fixture();
  const old = H.currentEquipment(f.repo, f.inv.id);
  assert.equal(f.d.dispatch('equipment.replace', replacement(f), f.emp).error, 'forbidden');
  const r = f.d.dispatch('equipment.replace', replacement(f), f.admin);
  assert.equal(r.ok, true);
  const unit = H.currentEquipment(f.repo, f.inv.id);
  assert.equal(unit.id, r.result.equipmentId);
  assert.notEqual(unit.id, old.id);
  assert.equal(unit.replacesId, old.id);
  const o = f.repo.get('equipment', old.id);
  assert.equal(o.replacedById, unit.id);
  assert.equal(o.lifecycle, 'rma');
  assert.equal(H.currentPosition(f.repo, old.id), null);
  const ins = f.repo.where('installations', (i) => i.positionId === f.inv.id);
  assert.equal(ins.length, 2);
  assert.equal(ins.filter((i) => !i.to).length, 1);
  assert.equal(f.d.dispatch('equipment.replace', replacement(f), f.admin).error, 'serial_taken');
  assert.equal(f.d.dispatch('equipment.replace', replacement(f, { serial: 'X1', modelId: 'mdl_ja550' }), f.admin).error, 'model_mismatch');
});

test('replace linked to a WO adds a replacement cost line; employees may replace when the setting allows', async () => {
  const f = await fixture({ settings: { employeeDirectEquipment: true } });
  const woId = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Inverter dead' }, f.emp).result.id;
  assert.equal(f.d.dispatch('equipment.replace', replacement(f, { woId, cost: 310000 }), f.emp).ok, true);
  assert.equal(woCost(f.repo, woId).replacement, 310000);
});

test('transfer and create into empty positions', async () => {
  const f = await fixture();
  const mod = f.repo.all('positions').find((p) => p.kind === 'module');
  const ins = H.currentInstallation(f.repo, mod.id);
  const unit = f.repo.get('equipment', ins.equipmentId);
  f.repo.put('installations', { ...ins, to: '2026-11-01T00:00:00Z', endReason: 'removed' });
  f.repo.put('equipment', { ...unit, lifecycle: 'in_stock' });
  assert.equal(f.d.dispatch('equipment.transfer', { equipmentId: unit.id, toPositionId: f.inv.id, reason: 'x' }, f.admin).error, 'model_mismatch');
  const other = f.repo.all('positions').find((p) => p.kind === 'module' && p.id !== mod.id);
  assert.equal(f.d.dispatch('equipment.transfer', { equipmentId: unit.id, toPositionId: other.id, reason: 'x' }, f.admin).error, 'position_occupied');
  assert.equal(f.d.dispatch('equipment.transfer', { equipmentId: unit.id, toPositionId: mod.id, reason: 'Reinstalled after cleaning' }, f.admin).ok, true);
  assert.equal(H.currentEquipment(f.repo, mod.id).id, unit.id);
  assert.equal(f.repo.get('equipment', unit.id).lifecycle, 'installed');
  f.repo.put('installations', { ...H.currentInstallation(f.repo, mod.id), to: '2026-11-02T00:00:00Z', endReason: 'removed' });
  const r = f.d.dispatch('equipment.create', { positionId: mod.id, modelId: 'mdl_ja550', serial: 'JA-NEW-1', reason: 'Broken glass' }, f.admin);
  assert.equal(r.ok, true);
  assert.equal(H.currentEquipment(f.repo, mod.id).serial, 'JA-NEW-1');
});

test('approval flow: request, no duplicates, reject needs note, approve applies effects with audits', async () => {
  const f = await fixture();
  const req = f.d.dispatch('approval.request', { type: 'replace_equipment', payload: replacement(f), note: 'Unit dead' }, f.emp);
  assert.equal(req.ok, true);
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'approval.requested' && n.userId === 'usr_admin'));
  assert.equal(f.d.dispatch('approval.request', { type: 'replace_equipment', payload: replacement(f, { serial: 'OTHER' }) }, f.emp).error, 'approval_pending');
  const bad = f.d.dispatch('approval.request', { type: 'replace_equipment', payload: replacement(f, { positionId: 'nope' }) }, f.emp2);
  assert.deepEqual([bad.error, bad.details], ['approval_invalid', ['not_found']]);
  assert.equal(f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'approved' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'rejected' }, f.admin).error, 'reason_required');
  const ok = f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'approved', note: 'OK' }, f.admin);
  assert.equal(ok.ok, true);
  assert.equal(H.currentEquipment(f.repo, f.inv.id).serial, 'HV21NEW0001');
  assert.equal(f.repo.get('approvals', req.result.id).status, 'approved');
  assert.ok(f.repo.all('audit').some((a) => a.action === 'equipment.replace' && a.positionId === f.inv.id));
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'approval.decided' && n.userId === 'usr_e1'));
  assert.equal(f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'approved' }, f.admin).error, 'approval_decided');
});

test('stale approval cannot be approved', async () => {
  const f = await fixture();
  const req = f.d.dispatch('approval.request', { type: 'replace_equipment', payload: replacement(f) }, f.emp);
  f.d.dispatch('equipment.replace', replacement(f, { serial: 'HV21NEW0001' }), f.admin);
  const r = f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'approved' }, f.admin);
  assert.deepEqual([r.error, r.details], ['approval_invalid', ['serial_taken']]);
});

test('warranty claim flow ends with a negative cost line on the WO', async () => {
  const f = await fixture();
  const woId = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'IGBT failure' }, f.emp).result.id;
  const c = f.d.dispatch('warranty.create', { woId }, f.emp);
  assert.equal(c.ok, true);
  assert.equal(f.d.dispatch('warranty.create', { woId }, f.emp).error, 'claim_exists');
  const id = c.result.id;
  assert.equal(f.d.dispatch('warranty.advance', { claimId: id, to: 'approved' }, f.emp).error, 'invalid_transition');
  f.d.dispatch('warranty.advance', { claimId: id, to: 'submitted' }, f.emp);
  assert.equal(f.d.dispatch('warranty.advance', { claimId: id, to: 'approved' }, f.emp).error, 'rma_required');
  f.d.dispatch('warranty.advance', { claimId: id, to: 'approved', rmaNumber: 'RMA-778812' }, f.emp);
  f.d.dispatch('warranty.advance', { claimId: id, to: 'shipped' }, f.emp);
  assert.equal(f.d.dispatch('warranty.advance', { claimId: id, to: 'credited', creditedAmount: 0 }, f.emp).error, 'invalid_amount');
  assert.equal(f.d.dispatch('warranty.advance', { claimId: id, to: 'credited', creditedAmount: 250000 }, f.emp).ok, true);
  assert.equal(woCost(f.repo, woId).warranty_credit, -250000);
  assert.equal(f.repo.get('warrantyClaims', id).history.length, 5);
});

test('completion flags warranty eligibility for replace/RMA remedies on in-warranty units', async () => {
  const f = await fixture();
  const woId = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Dead unit' }, f.emp).result.id;
  readyToComplete(f, woId);
  f.d.dispatch('wo.update', { woId, changes: { remedyCode: 'R08' } }, f.emp);
  const r = f.d.dispatch('wo.transition', { woId, to: 'completed', completionNote: 'Unit sent back to manufacturer under RMA, spare installed.' }, f.emp);
  assert.equal(r.result.warrantyEligible, true);
});

test('fault rule: auto creates a WO once; ask and none only report', async () => {
  const f = await fixture({ settings: { faultRule: 'auto' } });
  const eq = H.currentEquipment(f.repo, f.inv.id);
  const r = f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Offline since 06:00' }, f.emp);
  assert.equal(r.result.followUp, 'auto');
  assert.ok(f.repo.get('workOrders', r.result.woId));
  f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'in_maintenance', reason: 'x' }, f.emp);
  const again = f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'again' }, f.emp);
  assert.equal(again.result.followUp, 'existing');
  assert.equal(f.repo.where('workOrders', (w) => w.positionId === f.inv.id && isActive(w)).length, 1);
  const g = await fixture();
  const e2 = H.currentEquipment(g.repo, g.inv.id);
  assert.equal(g.d.dispatch('equipment.setStatus', { equipmentId: e2.id, status: 'not_working', reason: 'x' }, g.emp).result.followUp, 'ask');
  assert.equal(g.repo.where('workOrders', (w) => w.positionId === g.inv.id && isActive(w)).length, 0);
});

test('lifecycle timeline covers install, repair, status, replacement and warranty', async () => {
  const f = await fixture();
  const old = H.currentEquipment(f.repo, f.inv.id);
  const woId = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan', markNotWorking: true }, f.emp).result.id;
  readyToComplete(f, woId);
  f.d.dispatch('wo.transition', { woId, to: 'completed', completionNote: 'Replaced worn inverter fan; 30 min test run passed.' }, f.emp);
  f.d.dispatch('warranty.create', { woId }, f.emp);
  f.d.dispatch('equipment.replace', replacement(f), f.admin);
  const kinds = lifecycleEvents(f.repo, old.id).map((e) => e.kind);
  for (const k of ['installed', 'status', 'repaired', 'warranty', 'replaced']) assert.ok(kinds.includes(k), k);
  const unitEv = lifecycleEvents(f.repo, H.currentEquipment(f.repo, f.inv.id).id);
  assert.equal(unitEv[0].kind, 'installed');
  assert.equal(unitEv[0].replacesId, old.id);
});

test('QR helpers encode immutable ids and resolve both record types', async () => {
  const f = await fixture();
  const url = qrUrl('https://ops.example/app/index.html#/sites', f.inv.id);
  assert.equal(url, `https://ops.example/app/index.html#/q/${f.inv.id}`);
  assert.equal(extractId(url), f.inv.id);
  assert.equal(extractId(`  ${f.inv.id} `), f.inv.id);
  assert.equal(resolveQr(f.repo, f.inv.id).type, 'position');
  const eq = H.currentEquipment(f.repo, f.inv.id);
  assert.equal(resolveQr(f.repo, eq.id).type, 'equipment');
  assert.equal(resolveQr(f.repo, 'nope'), null);
  f.d.dispatch('position.update', { positionId: f.inv.id, changes: { name: 'Renamed' } }, f.admin);
  assert.equal(resolveQr(f.repo, f.inv.id).record.name, 'Renamed');
});
```

- [ ] Write the test (FAIL) → implement Tasks 5–7 → `npm test` PASS (Parts 1 and 2 together).
- [ ] Commit: `feat(domain): replace/transfer/create, approvals, warranty claims, lifecycle, QR, fault rule`.
