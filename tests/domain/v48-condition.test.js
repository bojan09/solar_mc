import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { levelOf, currentConditions, abnormal, indicatorKey } from '../../js/domain/condition.js';
import * as H from '../../js/domain/hierarchy.js';

const NOW = '2026-12-03T10:00:00Z';
async function setup() {
  const f = await fixture();
  const eq = H.currentEquipment(f.repo, f.inv.id);
  const ind = f.d.dispatch('condition.indicatorSave', { key: 'Inverter Temp', name: { mk: 'Температура', en: 'Temperature' }, unit: '°C', warnHigh: 65, critHigh: 80, limitSource: 'datasheet', typeId: f.repo.get('models', eq.modelId).typeId }, f.admin);
  assert.equal(ind.ok, true, ind.error);
  return { ...f, eq, ind: ind.result.id };
}
test('indicators: Owner configures with validated thresholds; unique key; no readings are invented', async () => {
  const f = await fixture();
  assert.equal(f.repo.all('measurements').length + f.repo.all('conditionIndicators').length, 0, 'the seed contains no fabricated readings or limits');
  const base = { key: 'temp', name: { mk: 'Т', en: 'T' }, unit: '°C' };
  assert.equal(f.d.dispatch('condition.indicatorSave', { ...base, name: { mk: 'x', en: 'x' }, warnHigh: 1 }, f.admin).error, 'title_required');
  assert.equal(f.d.dispatch('condition.indicatorSave', { ...base, name: { mk: 'Тм', en: 'Tm' } }, f.admin).error, 'invalid_threshold', 'at least one threshold');
  assert.equal(f.d.dispatch('condition.indicatorSave', { ...base, name: { mk: 'Тм', en: 'Tm' }, warnHigh: 80, critHigh: 70 }, f.admin).error, 'invalid_threshold');
  assert.equal(f.d.dispatch('condition.indicatorSave', { key: 'temp', name: { mk: 'Тм', en: 'Tm' }, warnHigh: 60, critHigh: 80 }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('condition.indicatorSave', { key: 'temp', name: { mk: 'Тм', en: 'Tm' }, warnHigh: 60, critHigh: 80 }, f.admin).ok, true);
  assert.equal(f.d.dispatch('condition.indicatorSave', { key: 'TEMP', name: { mk: 'Тм', en: 'Tm' }, warnHigh: 60 }, f.admin).error, 'code_taken');
  assert.equal(indicatorKey(' Inverter Temp! '), 'inverter_temp');
  assert.equal(levelOf({ warnHigh: 60, critHigh: 80 }, 59), 'normal'); assert.equal(levelOf({ warnHigh: 60, critHigh: 80 }, 60), 'warning'); assert.equal(levelOf({ warnHigh: 60, critHigh: 80 }, 95), 'critical');
  assert.equal(levelOf({ warnLow: 5, critLow: 1 }, 3), 'warning'); assert.equal(levelOf({ warnLow: 5, critLow: 1 }, 0), 'critical'); assert.equal(levelOf({ warnHigh: 1 }, 'x'), null);
});

test('readings: technicians and the Owner record with time, source and person; viewers cannot; duplicates and bad input refused', async () => {
  const f = await setup();
  const viewer = f.repo.get('users', 'usr_v1');
  const rec = (p, who = f.emp) => f.d.dispatch('measurement.record', { equipmentId: f.eq.id, indicatorId: f.ind, value: 70, at: '2026-12-02T09:00:00Z', ...p }, who);
  assert.equal(rec({}, viewer).error, 'forbidden');
  assert.equal(rec({ value: 'abc' }).error, 'invalid_number');
  assert.equal(rec({ value: '' }).error, 'invalid_number');
  assert.equal(rec({ at: '2099-01-01T00:00:00Z' }).error, 'invalid_date');
  assert.equal(rec({ at: 'soon' }).error, 'invalid_date');
  assert.equal(rec({ source: 'telepathy' }).error, 'invalid_field');
  assert.equal(rec({ equipmentId: 'nope' }).error, 'not_found');
  const other = f.repo.all('equipment').find((e) => f.repo.get('models', e.modelId).typeId !== f.repo.get('models', f.eq.modelId).typeId);
  assert.equal(rec({ equipmentId: other.id }).error, 'indicator_not_applicable');
  const r = rec({});
  assert.deepEqual([r.ok, r.result.level], [true, 'warning']);
  const m = f.repo.get('measurements', r.result.id);
  assert.deepEqual([m.enteredBy, m.source, m.at, m.positionId], [f.emp.id, 'manual', '2026-12-02T09:00:00Z', f.inv.id]);
  assert.equal(rec({}).error, 'duplicate');
  assert.equal(rec({ value: 90, at: '2026-12-03T08:00:00Z' }).result.level, 'critical');
  const rows = currentConditions(f.repo, '2026-12-03');
  assert.equal(rows.length, 1, 'latest reading per unit and indicator');
  assert.deepEqual([rows[0].level, rows[0].measurement.value, rows[0].stale], ['critical', 90, false]);
  assert.equal(abnormal(rows).length, 1);
  assert.equal(currentConditions(f.repo, '2027-03-01')[0].stale, true, 'old readings are flagged and not treated as abnormal now');
  assert.equal(abnormal(currentConditions(f.repo, '2027-03-01')).length, 0);
  f.d.dispatch('condition.indicatorActive', { id: f.ind, active: false }, f.admin);
  assert.equal(rec({ at: '2026-12-03T09:00:00Z' }).error, 'not_found', 'disabled indicator takes no readings');
  assert.equal(currentConditions(f.repo, '2026-12-03').length, 0);
});

test('import is all-or-nothing, Owner only, source import; reading can be linked to a fault', async () => {
  const f = await setup();
  const row = (v, at) => ({ equipmentId: f.eq.id, indicatorId: f.ind, value: v, at });
  assert.equal(f.d.dispatch('measurement.import', { rows: [row(50, '2026-12-01T00:00:00Z')] }, f.emp).error, 'forbidden');
  const bad = f.d.dispatch('measurement.import', { rows: [row(50, '2026-12-01T00:00:00Z'), row('x', '2026-12-01T01:00:00Z')] }, f.admin);
  assert.deepEqual([bad.error, bad.details[0]], ['import_invalid', '2:invalid_number']);
  assert.equal(f.repo.all('measurements').length, 0, 'nothing written when one row fails');
  assert.equal(f.d.dispatch('measurement.import', { rows: [row(50, '2026-12-01T00:00:00Z'), row(51, '2026-12-01T00:00:00Z')] }, f.admin).error, 'import_invalid', 'duplicate inside the file');
  const ok = f.d.dispatch('measurement.import', { rows: [row(50, '2026-12-01T00:00:00Z'), row(85, '2026-12-01T01:00:00Z')] }, f.admin);
  assert.equal(ok.result.imported, 2);
  assert.ok(f.repo.all('measurements').every((m) => m.source === 'import' && m.enteredBy === f.admin.id));
  const hot = f.repo.all('measurements').find((m) => m.value === 85);
  const fault = f.d.dispatch('fault.report', { positionId: hot.positionId, title: 'Temp 85', description: 'Reading above limit', category: 'electrical', severity: 'minor' }, f.admin);
  assert.equal(f.d.dispatch('measurement.link', { measurementId: hot.id, faultId: fault.result.id }, f.admin).ok, true);
  assert.equal(f.repo.get('measurements', hot.id).faultId, fault.result.id);
  assert.equal(f.d.dispatch('measurement.link', { measurementId: hot.id, faultId: fault.result.id }, f.emp).error, 'forbidden');
  void NOW;
});
