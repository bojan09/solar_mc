import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { compatOf, statusFor, partsForModel, usageHistory } from '../../js/domain/compat.js';
import { partQty } from '../../js/domain/inventory.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';

async function setup() {
  const f = await fixture();
  const part = f.repo.all('parts').find((p) => (p.compatibleModelIds || []).length) || f.repo.all('parts')[0];
  const models = f.repo.all('models');
  return { ...f, part, m1: part.compatibleModelIds?.[0] || models[0].id, other: models.find((m) => !(part.compatibleModelIds || []).includes(m.id)) };
}
test('legacy links are "not verified"; confirmation needs a source; incompatible is never offered; undefined is not compatible', async () => {
  const f = await setup();
  assert.equal(statusFor(f.repo, f.part, f.m1), f.part.compatibleModelIds?.length ? 'unverified' : 'undefined');
  assert.equal(statusFor(f.repo, f.part, f.other.id), 'undefined', 'no record means not compatible');
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.m1, status: 'confirmed' }, f.admin).error, 'source_required');
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.m1, status: 'confirmed', source: 'ab' }, f.admin).error, 'source_required');
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.m1, status: 'confirmed', source: 'Manufacturer datasheet p.12' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.m1, status: 'maybe', source: 'x' }, f.admin).error, 'invalid_field');
  assert.equal(f.d.dispatch('compat.set', { partId: 'nope', modelId: f.m1, status: 'unverified' }, f.admin).error, 'not_found');
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.m1, status: 'confirmed', source: 'Manufacturer datasheet p.12' }, f.admin).ok, true);
  assert.equal(statusFor(f.repo, f.part, f.m1), 'confirmed');
  assert.ok(partsForModel(f.repo, f.m1, (id) => partQty(f.repo, id)).some((x) => x.part.id === f.part.id && x.status === 'confirmed'));
  // adding a model without a source is allowed only as unverified
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.other.id, status: 'unverified' }, f.admin).ok, true);
  assert.equal(statusFor(f.repo, f.part, f.other.id), 'unverified');
  assert.ok(f.repo.get('parts', f.part.id).compatibleModelIds.includes(f.other.id));
  // marking incompatible removes it from the part's list and from offered parts
  assert.equal(f.d.dispatch('compat.set', { partId: f.part.id, modelId: f.other.id, status: 'incompatible', source: 'Different connector, datasheet' }, f.admin).ok, true);
  assert.ok(!f.repo.get('parts', f.part.id).compatibleModelIds.includes(f.other.id));
  assert.ok(!partsForModel(f.repo, f.other.id, () => 0).some((x) => x.part.id === f.part.id));
  assert.equal(statusFor(f.repo, f.part, f.other.id), 'incompatible');
  assert.equal(compatOf(f.repo, f.repo.get('parts', f.part.id)).find((r) => r.modelId === f.m1).history.length >= 1, true);
  assert.equal(f.d.dispatch('compat.remove', { partId: f.part.id, modelId: f.other.id }, f.admin).ok, true);
  assert.equal(statusFor(f.repo, f.part, f.other.id), 'undefined');
});

test('replacement references and specifications are validated; usage history comes from issued stock', async () => {
  const f = await setup();
  const other = f.repo.all('parts').find((p) => p.id !== f.part.id);
  assert.equal(f.d.dispatch('part.update', { partId: f.part.id, changes: { replacementPartIds: [f.part.id] } }, f.admin).error, 'not_found', 'a part cannot replace itself');
  assert.equal(f.d.dispatch('part.update', { partId: f.part.id, changes: { replacementPartIds: ['nope'] } }, f.admin).error, 'not_found');
  assert.equal(f.d.dispatch('part.update', { partId: f.part.id, changes: { specs: [{ k: '', v: 'x' }] } }, f.admin).error, 'invalid_field');
  assert.equal(f.d.dispatch('part.update', { partId: f.part.id, changes: { replacementPartIds: [other.id], specs: [{ k: 'Voltage', v: '1000 V' }] } }, f.admin).ok, true);
  assert.deepEqual(f.repo.get('parts', f.part.id).replacementPartIds, [other.id]);
  assert.equal(f.d.dispatch('part.update', { partId: f.part.id, changes: { specs: [{ k: 'x', v: 'y' }] } }, f.emp).error, 'forbidden');
  const used = f.repo.all('stockMovements').find((m) => m.workOrderId && m.kind === 'issue');
  if (used) assert.ok(usageHistory(f.repo, used.partId).some((u) => u.wo.id === used.workOrderId && u.qty > 0));
});

test('migration v29 turns existing model links into unverified records, idempotently', () => {
  const r = createRepo();
  r.put('meta', { id: 'schemaVersion', value: 28 });
  r.put('orgs', { id: 'o', settings: { roles: {} } });
  r.put('models', { id: 'm1', manufacturer: 'A', model: 'B' });
  r.put('parts', { id: 'p1', orgId: 'o', name: 'Fan', compatibleModelIds: ['m1', 'gone'] });
  assert.deepEqual(migrate(r), [29, 30, 31]);
  assert.deepEqual(r.all('partCompat').map((c) => [c.partId, c.modelId, c.status]), [['p1', 'm1', 'unverified']]);
  assert.deepEqual(migrate(r), []);
});
