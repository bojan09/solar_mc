import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { buildBackup, verifyBackup, BACKUP_COLLECTIONS, restoreDiff } from '../../js/domain/backup.js';
import { createRepo } from '../../js/store/repo.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';
import * as H from '../../js/domain/hierarchy.js';

const V4C = ['incidents', 'downtimes', 'conditionIndicators', 'measurements', 'monitoringEvents', 'partCompat', 'purchaseRequests', 'dqIssues', 'dqRuns', 'integrations', 'integrationLogs'];

test('every V4 collection is part of the backup (nothing silently left out)', () => {
  for (const c of V4C) assert.ok(BACKUP_COLLECTIONS.includes(c), c);
});

test('recovery drill: V4 records survive backup → verify → restore into an empty store', async () => {
  const f = await fixture();
  const eq = H.currentEquipment(f.repo, f.inv.id);
  assert.equal(f.d.dispatch('incident.create', { title: 'Inverter trip', classification: 'equipment_failure', severity: 'major', positionId: f.inv.id, startedAt: '2026-12-01T08:00:00Z' }, f.admin).ok, true);
  const ind = f.d.dispatch('condition.indicatorSave', { key: 'temp', name: { mk: 'Температура', en: 'Temperature' }, unit: '°C', warnHigh: 65 }, f.admin);
  assert.equal(f.d.dispatch('measurement.record', { equipmentId: eq.id, indicatorId: ind.result.id, value: 50, at: '2026-12-02T09:00:00Z' }, f.emp).ok, true);
  const b = await buildBackup(f.repo, { user: f.admin, orgName: 'Test', now: '2026-12-03T10:00:00Z' });
  const v = await verifyBackup(b.bytes);
  assert.equal(v.ok, true);
  const fresh = createRepo();
  for (const [c, rows] of v.data) await fresh.bulkPut(c, rows);
  for (const c of V4C) assert.equal(fresh.count(c), f.repo.count(c), c);
  assert.ok(fresh.count('incidents') >= 1 && fresh.count('measurements') >= 1);
  assert.deepEqual(critical(checkIntegrity(fresh)), []);
  assert.deepEqual(restoreDiff(f.repo, v.data), []);
});
