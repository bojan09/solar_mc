import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { reliability, failures, unitPass } from '../../js/domain/reliability.js';

const T = '2026-12-03';
test('filters by category, manufacturer, model and asset restrict failures, units and drill-down consistently', async () => {
  const { repo } = await fixture();
  const all = reliability(repo, { from: '2020-01-01', to: T, today: T });
  assert.ok(all.failures > 3, 'the seed has corrective history');
  assert.equal(all.failureList.length, all.failures);
  const unitId = all.units[0].equipmentId;
  const e = repo.get('equipment', unitId), m = repo.get('models', e.modelId);
  const one = reliability(repo, { from: '2020-01-01', to: T, today: T, equipmentId: unitId });
  assert.equal(one.failures, all.units[0].failures);
  assert.ok(one.failureList.every((w) => w.equipmentId === unitId));
  assert.ok(one.unitScoped && !all.unitScoped);
  const byModel = reliability(repo, { from: '2020-01-01', to: T, today: T, modelId: m.id });
  assert.ok(byModel.failureList.every((w) => repo.get('equipment', w.equipmentId).modelId === m.id));
  const byMfr = reliability(repo, { from: '2020-01-01', to: T, today: T, manufacturer: m.manufacturer });
  assert.ok(byMfr.failures >= byModel.failures && byMfr.failures <= all.failures);
  const byType = reliability(repo, { from: '2020-01-01', to: T, today: T, typeId: m.typeId });
  assert.ok(byType.failureList.every((w) => repo.get('models', repo.get('equipment', w.equipmentId).modelId).typeId === m.typeId));
  const none = reliability(repo, { from: '2020-01-01', to: T, today: T, manufacturer: 'Nobody' });
  assert.deepEqual([none.failures, none.mttr.hours, none.unitCount], [0, null, 0], 'no data stays "not enough data", not zero hours');
  // combined filters never widen the result
  assert.ok(reliability(repo, { from: '2020-01-01', to: T, today: T, modelId: m.id, equipmentId: unitId }).failures <= one.failures + 0);
  // source list equals what failures() returns for the same scope
  assert.deepEqual(failures(repo, { from: '2020-01-01', to: T, modelId: m.id }).map((w) => w.id), byModel.failureList.map((w) => w.id));
  assert.equal(unitPass(repo, {}), null);
});

test('sample size rule holds under filters: MTBF needs at least two failures', async () => {
  const { repo } = await fixture();
  const all = reliability(repo, { from: '2020-01-01', to: T, today: T });
  for (const t of all.types) assert.equal(t.mtbfHours !== null, t.failures >= 2);
  const thin = all.units.find((u) => u.failures === 1);
  if (thin) assert.equal(reliability(repo, { from: '2020-01-01', to: T, today: T, equipmentId: thin.equipmentId }).mttr.hours, null, 'one failure is not enough for MTTR');
});
