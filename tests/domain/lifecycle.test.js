import test from 'node:test';
import assert from 'node:assert/strict';
import { warrantyState, lifecycleEvents } from '../../js/domain/lifecycle.js';
import { woCost } from '../../js/domain/workorders.js';
import * as H from '../../js/domain/hierarchy.js';
import { fixture } from './fixture.js';

test('register → install → commission → remove to stock → retire; every step on the timeline and audited', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const eqId = d.dispatch('equipment.register', { modelId: 'mdl_ja550', serial: 'JA-LIFE-001' }, admin).result.equipmentId;
  let eq = repo.get('equipment', eqId);
  assert.equal(eq.lifecycle, 'registered');
  assert.equal(eq.commissionedAt, null);
  assert.ok(eq.assetCode.startsWith('MOD-'));
  const empty = repo.all('positions').find((p) => p.kind === 'module' && !H.currentEquipment(repo, p.id));
  const inv = repo.all('positions').find((p) => p.kind === 'inverter');
  assert.equal(d.dispatch('equipment.install', { equipmentId: eqId, positionId: inv.id, reason: 'x' }, admin).error, 'model_mismatch');
  assert.equal(d.dispatch('equipment.install', { equipmentId: eqId, positionId: empty.id }, admin).error, 'reason_required');
  assert.equal(d.dispatch('equipment.install', { equipmentId: eqId, positionId: empty.id, reason: 'Hail replacement' }, admin).ok, true);
  assert.equal(H.currentEquipment(repo, empty.id).id, eqId);
  assert.equal(d.dispatch('equipment.commission', { equipmentId: eqId, date: '2099-01-01' }, admin).error, 'date_in_future');
  assert.equal(d.dispatch('equipment.commission', { equipmentId: eqId, date: '2026-12-03' }, admin).ok, true);
  assert.equal(d.dispatch('equipment.retire', { equipmentId: eqId, reason: 'x' }, admin).error, 'still_installed');
  assert.equal(d.dispatch('equipment.remove', { equipmentId: eqId, disposition: 'registered', reason: 'Wrong slot' }, admin).ok, true);
  assert.equal(H.currentEquipment(repo, empty.id), null);
  eq = repo.get('equipment', eqId);
  assert.equal(eq.lifecycle, 'registered');
  assert.equal(d.dispatch('equipment.retire', { equipmentId: eqId, reason: 'Broken in transport' }, admin).ok, true);
  assert.equal(d.dispatch('equipment.install', { equipmentId: eqId, positionId: empty.id, reason: 'x' }, admin).error, 'unit_scrapped');
  const kinds = lifecycleEvents(repo, eqId).map((e) => e.kind);
  for (const k of ['registered', 'installed', 'commissioned', 'removed', 'disposition', 'retired']) assert.ok(kinds.includes(k), k);
});

test('install guards: occupied slot, already installed, technicians need direct permission', async () => {
  const f = await fixture();
  const { d, admin, emp, repo, inv } = f;
  assert.equal(d.dispatch('equipment.install', { equipmentId: 'eq_spare_inv_1', positionId: inv.id, reason: 'x' }, admin).error, 'position_occupied');
  const installed = H.currentEquipment(repo, inv.id);
  assert.equal(d.dispatch('equipment.install', { equipmentId: installed.id, positionId: inv.id, reason: 'x' }, admin).error, 'already_installed');
  assert.equal(d.dispatch('equipment.register', { modelId: 'mdl_ja550', serial: 'X1' }, emp).error, 'forbidden');
  assert.equal(d.dispatch('equipment.remove', { equipmentId: installed.id, disposition: 'lost', reason: 'x' }, admin).error, 'invalid_disposition');
});

test('replacement keeps the old unit\'s work orders, costs, installation history and serial history', async () => {
  const f = await fixture();
  const { d, admin, emp, repo, inv } = f;
  const old = H.currentEquipment(repo, inv.id);
  const woId = d.dispatch('wo.create', { positionId: inv.id, title: 'Inverter dead' }, emp).result.id;
  d.dispatch('wo.addExternal', { woId, description: 'Diagnosis', amount: 5000 }, admin);
  d.dispatch('equipment.update', { equipmentId: old.id, changes: { serial: `${old.serial}-CORR` } }, admin);
  assert.equal(d.dispatch('equipment.replace', { positionId: inv.id, modelId: old.modelId, serial: 'REPL-LIFE-1', disposition: 'removed', reason: 'IGBT', woId }, admin).ok, true);
  const o = repo.get('equipment', old.id);
  assert.equal(o.lifecycle, 'replaced');
  assert.equal(repo.get('workOrders', woId).equipmentId, old.id);
  assert.equal(woCost(repo, woId).external, 5000);
  assert.ok(repo.where('installations', (i) => i.equipmentId === old.id && i.to).length >= 1);
  assert.ok(lifecycleEvents(repo, old.id).some((e) => e.kind === 'serial' && e.to === `${old.serial}-CORR`));
});

test('warranty state boundaries', () => {
  const today = '2026-12-04';
  assert.equal(warrantyState({ warrantyEnd: null }, today), 'unknown');
  assert.equal(warrantyState({ warrantyEnd: '2026-12-03' }, today), 'expired');
  assert.equal(warrantyState({ warrantyEnd: '2026-12-04' }, today), 'expiring');
  assert.equal(warrantyState({ warrantyEnd: '2027-03-04' }, today), 'expiring', '90 days');
  assert.equal(warrantyState({ warrantyEnd: '2027-03-05' }, today), 'active');
});

test('seed has stock and retired units; migration v7 maps in_stock and adds the warning condition', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const f = await fixture();
  const { repo } = f;
  assert.equal(repo.where('equipment', (e) => e.lifecycle === 'registered').length, 6);
  assert.equal(repo.get('equipment', 'eq_retired_1').lifecycle, 'retired');
  repo.put('equipment', { ...repo.get('equipment', 'eq_spare_mod_1'), lifecycle: 'in_stock' });
  const org = repo.all('orgs')[0];
  repo.put('orgs', { ...org, settings: { ...org.settings, statuses: org.settings.statuses.filter((s) => s.id !== 'warning') } });
  repo.put('meta', { id: 'schemaVersion', value: 6 });
  assert.deepEqual(migrate(repo), [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.get('equipment', 'eq_spare_mod_1').lifecycle, 'registered');
  assert.deepEqual(repo.all('orgs')[0].settings.statuses.map((s) => s.id).slice(0, 2), ['operational', 'warning']);
});
