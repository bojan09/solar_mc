import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { detect, fingerprint } from '../../js/domain/dataQuality.js';
import * as H from '../../js/domain/hierarchy.js';

const T = '2026-12-03';
const snap = (repo) => JSON.stringify(['equipment', 'positions', 'workOrders', 'parts', 'stockMovements', 'incidents'].map((c) => repo.all(c)));
const by = (found, rule) => found.filter((x) => x.rule === rule);

test('detection finds injected problems with severity and a link; the clean seed has no critical findings', async () => {
  const f = await fixture();
  assert.equal(detect(f.repo, T).filter((x) => x.severity === 'critical').length, 0, 'seed data is consistent');
  const [a, b] = f.repo.all('equipment').filter((e) => e.modelId === f.repo.all('equipment')[0].modelId).slice(0, 2);
  f.repo.put('equipment', { ...b, serial: a.serial });
  f.repo.put('equipment', { ...a, commissionedAt: null });
  const inv = H.currentEquipment(f.repo, f.inv.id);
  f.repo.put('equipment', { ...inv, status: 'in_maintenance' });
  const w = f.repo.all('workOrders')[0];
  f.repo.put('workOrders', { ...w, reportedAt: '2026-05-02T00:00:00Z', startedAt: '2026-05-01T00:00:00Z' });
  const part = f.repo.all('parts')[0];
  f.repo.put('stockMovements', { id: 'mv_bad', partId: part.id, warehouseId: f.repo.all('warehouses')[0].id, qty: -99999, kind: 'adjust', at: '2026-12-01T00:00:00Z', unitCost: 1 });
  f.repo.put('stockMovements', { id: 'mv_orphan', partId: 'gone', warehouseId: f.repo.all('warehouses')[0].id, qty: 1, kind: 'receive', at: '2026-12-01T00:00:00Z' });
  const found = detect(f.repo, T);
  assert.equal(by(found, 'dup_serial').length, 2);
  assert.ok(by(found, 'missing_info').some((x) => x.id === a.id && x.severity === 'minor'));
  assert.ok(by(found, 'status_no_wo').some((x) => x.id === inv.id && x.link === `#/units/${inv.id}`));
  assert.ok(by(found, 'wo_time_order').some((x) => x.id === w.id));
  assert.ok(by(found, 'negative_stock').some((x) => x.id === part.id && x.severity === 'critical'));
  assert.ok(by(found, 'movement_no_part').length >= 1);
  assert.equal(new Set(found.map((x) => fingerprint(x.rule, x.collection, x.id))).size, found.length, 'one finding per rule and record');
});

test('a scan records findings, keeps resolution status, auto-resolves what was fixed, keeps history and changes no operational data', async () => {
  const f = await fixture();
  const [a, b] = f.repo.all('equipment').filter((e) => e.modelId === f.repo.all('equipment')[0].modelId).slice(0, 2);
  f.repo.put('equipment', { ...b, serial: a.serial });
  const before = snap(f.repo);
  assert.equal(f.d.dispatch('dq.scan', {}, f.emp).error, 'forbidden');
  const r1 = f.d.dispatch('dq.scan', {}, f.admin);
  assert.ok(r1.ok && r1.result.critical >= 2 && r1.result.new >= 2);
  assert.equal(snap(f.repo), before, 'validation never modifies operational records');
  const issue = f.repo.get('dqIssues', fingerprint('dup_serial', 'equipment', a.id));
  assert.equal(issue.status, 'open');
  assert.equal(f.d.dispatch('dq.setStatus', { issueId: issue.id, status: 'ignored' }, f.admin).error, 'reason_required');
  assert.equal(f.d.dispatch('dq.setStatus', { issueId: issue.id, status: 'resolved' }, f.admin).error, 'invalid_field', 'only the data can resolve a finding');
  assert.equal(f.d.dispatch('dq.setStatus', { issueId: issue.id, status: 'acknowledged' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('dq.setStatus', { issueId: issue.id, status: 'acknowledged' }, f.admin).ok, true);
  const r2 = f.d.dispatch('dq.scan', {}, f.admin);
  assert.equal(r2.result.new, 0, 'same findings are not duplicated');
  assert.equal(f.repo.get('dqIssues', issue.id).status, 'acknowledged', 'status survives a new scan');
  // fix the data: the finding resolves by itself and a regression reopens it
  f.repo.put('equipment', { ...f.repo.get('equipment', b.id), serial: `${b.serial}-X` });
  const r3 = f.d.dispatch('dq.scan', {}, f.admin);
  assert.ok(r3.result.autoResolved >= 2);
  assert.equal(f.repo.get('dqIssues', issue.id).status, 'resolved');
  f.repo.put('equipment', { ...f.repo.get('equipment', b.id), serial: a.serial });
  f.d.dispatch('dq.scan', {}, f.admin);
  assert.equal(f.repo.get('dqIssues', issue.id).status, 'open');
  assert.deepEqual(f.repo.get('dqIssues', issue.id).history.map((h) => h.action), ['found', 'acknowledged', 'resolved_in_data', 'reopened']);
  assert.equal(f.repo.all('dqRuns').length, 4, 'every scan is in the validation history');
});
