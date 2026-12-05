import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import * as H from '../../js/domain/hierarchy.js';
import { CATALOG } from '../../js/domain/integrations.js';

async function setup() {
  const f = await fixture();
  const eq = H.currentEquipment(f.repo, f.inv.id);
  const ind = f.d.dispatch('condition.indicatorSave', { key: 'temp', name: { mk: 'Температура', en: 'Temperature' }, unit: '°C', warnHigh: 65, critHigh: 80 }, f.admin);
  assert.equal(ind.ok, true, ind.error);
  return { ...f, eq };
}
const run = (f, rows, who = f.admin) => f.d.dispatch('integration.importFile', { rows, fileName: 'a.csv' }, who);

test('status: only owner-settable statuses; live statuses refused; non-Owner forbidden', async () => {
  const f = await fixture();
  assert.equal(f.d.dispatch('integration.save', { key: 'weather', status: 'connected' }, f.admin).error, 'connector_unavailable');
  assert.equal(f.d.dispatch('integration.save', { key: 'weather', status: 'error' }, f.admin).error, 'connector_unavailable');
  assert.equal(f.d.dispatch('integration.save', { key: 'nope', status: 'disabled' }, f.admin).error, 'not_found');
  assert.equal(f.d.dispatch('integration.save', { key: 'weather', status: 'disabled' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('integration.save', { key: 'weather', status: 'disabled' }, f.admin).ok, true);
  assert.equal(CATALOG.filter((c) => c.operational).length, 1);
});

test('import: good rows imported, bad rows listed, duplicates skipped, permissions', async () => {
  const f = await setup();
  const rows = [
    { asset: f.eq.assetCode, indicator: 'temp', value: '55', time: '2026-12-02T09:00:00Z' },
    { asset: f.eq.assetCode, indicator: 'temp', value: '57', time: '2026-12-02T10:00:00Z' },
    { asset: 'NOPE', indicator: 'temp', value: '1', time: '2026-12-02T09:00:00Z' },
    { asset: f.eq.assetCode, indicator: 'zzz', value: '1', time: '2026-12-02T09:00:00Z' },
    { asset: f.eq.assetCode, indicator: 'temp', value: 'abc', time: '2026-12-02T09:00:00Z' },
    { asset: f.eq.assetCode, indicator: 'temp', value: '5', time: '2099-01-01T00:00:00Z' },
  ];
  assert.equal(run(f, rows, f.emp).error, 'forbidden');
  const r = run(f, rows);
  assert.equal(r.ok, true, r.error);
  assert.deepEqual([r.result.imported, r.result.duplicates, r.result.rejected], [2, 0, 4]);
  assert.deepEqual(r.result.rejectedList.map((x) => x.why), ['unknown_asset', 'unknown_indicator', 'invalid_value', 'invalid_time']);
  const again = run(f, rows);
  assert.deepEqual([again.result.imported, again.result.duplicates], [0, 2]);
  assert.equal(f.repo.all('measurements').filter((m) => m.source === 'import').length, 2);
  assert.equal(f.repo.all('integrationLogs').length, 2);
  assert.equal(run(f, []).error, 'invalid_field');
});
