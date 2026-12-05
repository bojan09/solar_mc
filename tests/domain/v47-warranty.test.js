import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import { warrantyReport, warrantyRows } from '../../js/domain/warranty.js';
import * as H from '../../js/domain/hierarchy.js';

const T = '2026-12-03';
test('warranty fields are validated, Owner-only and audited; states follow the registered dates', async () => {
  const f = await fixture();
  const eq = H.currentEquipment(f.repo, f.inv.id);
  const up = (changes, who = f.admin) => f.d.dispatch('equipment.update', { equipmentId: eq.id, changes }, who);
  assert.equal(up({ warrantyStart: '2026-13-01' }).error, 'invalid_date');
  assert.equal(up({ warrantyStart: '2026-06-01', warrantyEnd: '2026-01-01' }).error, 'invalid_date', 'end before start');
  assert.equal(up({ warrantyStart: '2026-01-01' }, f.emp).error, 'forbidden');
  assert.equal(up({ warrantyStart: '2025-01-15', warrantyEnd: '2026-12-31', warrantyProvider: 'Huawei Macedonia' }).ok, true);
  const r = warrantyRows(f.repo, T).find((x) => x.unit.id === eq.id);
  assert.deepEqual([r.state, r.start, r.end, r.provider, r.providerSource, r.daysLeft], ['expiring', '2025-01-15', '2026-12-31', 'Huawei Macedonia', 'unit', 28]);
  assert.ok(f.repo.all('audit').some((a) => a.action === 'equipment.update' && a.after?.warrantyProvider === 'Huawei Macedonia'));
  assert.equal(up({ warrantyEnd: '2026-01-01' }).ok, true);
  assert.equal(warrantyRows(f.repo, T).find((x) => x.unit.id === eq.id).state, 'expired');
  assert.equal(up({ warrantyEnd: null }).ok, true);
  const u = warrantyRows(f.repo, T).find((x) => x.unit.id === eq.id);
  assert.deepEqual([u.state, u.daysLeft, u.problems.includes('no_end')], ['unknown', null, true], 'nothing is invented');
});

test('report lists: expiring, expired, incomplete, replacement planning from real failures, lifecycle figures', async () => {
  const f = await fixture();
  const eq = H.currentEquipment(f.repo, f.inv.id);
  f.d.dispatch('equipment.update', { equipmentId: eq.id, changes: { warrantyStart: '2020-01-01', warrantyEnd: '2026-01-01', warrantyProvider: 'X' } }, f.admin);
  for (let i = 0; i < 2; i++) { const id = f.d.dispatch('wo.create', { positionId: f.inv.id, title: `Corrective ${i}` }, f.emp).result.id; readyToComplete(f, id); f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: 'Replaced worn inverter fan; 30 min test run passed.' }, f.emp); }
  const rep = warrantyReport(f.repo, T);
  assert.ok(rep.expired.some((r) => r.unit.id === eq.id));
  assert.ok(rep.planning.some((r) => r.unit.id === eq.id && r.failures >= 2));
  assert.ok(rep.incomplete.every((r) => r.problems.length > 0));
  const row = rep.rows.find((r) => r.unit.id === eq.id);
  assert.ok(row.cost > 0 && row.operationalDays > 0 && row.firstInstalled);
  assert.equal(rep.counts.total, rep.counts.active + rep.counts.expiring + rep.counts.expired + rep.counts.unknown);
  assert.ok(rep.expiring.every((r) => r.state === 'expiring') && rep.expired.every((r) => r.state === 'expired'));
  // unit with a model manufacturer but no provider shows the manufacturer, labelled as such
  const other = rep.rows.find((r) => r.unit.id !== eq.id && r.model?.manufacturer && !r.unit.warrantyProvider);
  assert.equal(other.providerSource, 'model');
});
