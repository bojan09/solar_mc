import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import { createDispatcher } from '../../js/domain/dispatch.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { createClock } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';
import { ACTIVE } from '../../js/domain/workorders.js';
import * as H from '../../js/domain/hierarchy.js';

async function setup() {
  const repo = createRepo();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  const bus = createBus();
  let n = 0;
  const d = createDispatcher({ repo, clock: createClock(() => '2026-12-03'), newId: (p) => `${p}_${++n}`, bus });
  registerCoreActions(d);
  // An operational inverter with no active work order, so fault-rule results are predictable.
  const inv = collections.positions.find((p) => p.kind === 'inverter' && H.currentEquipment(repo, p.id).status === 'operational'
    && !repo.where('workOrders', (w) => w.positionId === p.id && ACTIVE.includes(w.status)).length);
  return { repo, d, bus, inv, eq: H.currentEquipment(repo, inv.id), admin: repo.get('users', 'usr_admin') };
}

test('setStatus updates equipment and writes a complete audit entry', async () => {
  const { repo, d, inv, eq, admin } = await setup();
  const r = d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'in_maintenance', reason: 'Fan noise' }, admin);
  assert.equal(r.ok, true);
  assert.equal(repo.get('equipment', eq.id).status, 'in_maintenance');
  assert.equal(repo.get('equipment', eq.id).updatedBy, 'usr_admin');
  const a = repo.all('audit').find((x) => x.action === 'equipment.setStatus' && x.entityId === eq.id);
  assert.equal(a.actorId, 'usr_admin');
  assert.equal(a.positionId, inv.id);
  assert.equal(a.siteId, H.siteOf(repo, inv.id).id);
  assert.deepEqual(a.before, { status: 'operational' });
  assert.deepEqual(a.after, { status: 'in_maintenance' });
  assert.equal(a.reason, 'Fan noise');
  assert.ok(a.at.startsWith('2026-12-03T'));
});

test('marking not_working returns the configured fault rule', async () => {
  const { repo, d, eq, admin } = await setup();
  const r = d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Offline' }, admin);
  assert.equal(r.result.followUp, repo.all('orgs')[0].settings.faultRule);
});

test('validation errors leave data untouched and write no audit', async () => {
  const { repo, d, eq, admin } = await setup();
  const before = repo.count('audit');
  const run = (p) => d.dispatch('equipment.setStatus', p, admin).error;
  assert.equal(run({ equipmentId: 'nope', status: 'operational', reason: 'x' }), 'not_found');
  assert.equal(run({ equipmentId: eq.id, status: 'bogus', reason: 'x' }), 'invalid_status');
  assert.equal(run({ equipmentId: eq.id, status: eq.status, reason: 'x' }), 'same_status');
  assert.equal(run({ equipmentId: eq.id, status: 'in_maintenance', reason: '  ' }), 'reason_required');
  assert.equal(repo.count('audit'), before);
});

test('inactive user is forbidden; unknown action rejected', async () => {
  const { repo, d, eq } = await setup();
  const inactive = repo.get('users', 'usr_e4');
  assert.equal(d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'out_of_service', reason: 'x' }, inactive).error, 'forbidden');
  assert.equal(d.dispatch('nope', {}, repo.get('users', 'usr_admin')).error, 'unknown_action');
});

test('position.update allows whitelisted fields only; no-op writes no audit', async () => {
  const { repo, d, inv } = await setup();
  const emp = repo.get('users', 'usr_admin'); // V3.0: editing positions is an Owner action
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'x' } }, repo.get('users', 'usr_e1')).error, 'forbidden', 'technicians do not edit positions');
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { code: 'X' } }, emp).error, 'invalid_field');
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { name: ' ' } }, emp).error, 'name_required');
  const r = d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'Fan replaced 2025' } }, emp);
  assert.equal(r.ok, true);
  assert.equal(repo.get('positions', inv.id).notes, 'Fan replaced 2025');
  const count = repo.count('audit');
  const noop = d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'Fan replaced 2025' } }, emp);
  assert.equal(noop.ok, true);
  assert.equal(repo.count('audit'), count);
});

test('emits change on success', async () => {
  const { d, bus, eq, admin } = await setup();
  let fired = 0;
  bus.on('change', () => fired++);
  d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'in_maintenance', reason: 'x' }, admin);
  assert.equal(fired, 1);
});
