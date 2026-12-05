import test from 'node:test';
import assert from 'node:assert/strict';
import { roles, fixture, readyToComplete } from './fixture.js';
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

test('replace linked to a WO adds a replacement cost line; technicians may replace when their role allows', async () => {
  const f = await fixture({ settings: { roles: roles({ technician: { add: ['directEquipment'] } }) } });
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
  const r = f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Offline since 06:00' }, f.admin);
  assert.equal(r.result.followUp, 'auto');
  assert.ok(f.repo.get('workOrders', r.result.woId));
  f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'in_maintenance', reason: 'x' }, f.admin);
  const again = f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'again' }, f.admin);
  assert.equal(again.result.followUp, 'existing');
  assert.equal(f.repo.where('workOrders', (w) => w.positionId === f.inv.id && isActive(w)).length, 1);
  const g = await fixture();
  const e2 = H.currentEquipment(g.repo, g.inv.id);
  assert.equal(g.d.dispatch('equipment.setStatus', { equipmentId: e2.id, status: 'not_working', reason: 'x' }, g.admin).result.followUp, 'ask');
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
