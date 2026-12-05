import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { workload, scheduleItems, capacityOf, DEFAULT_CAPACITY } from '../../js/domain/workload.js';
import * as H from '../../js/domain/hierarchy.js';

const T = '2026-12-05';
const inv = (repo) => repo.all('positions').find((p) => p.kind === 'inverter' && H.currentEquipment(repo, p.id));
test('workload per technician, conflicts beyond capacity, unassigned and overdue; capacity is an Owner setting', async () => {
  const { repo, d, admin, emp } = await fixture();
  const pos = inv(repo).id;
  const mk = (n, over = {}) => { for (let i = 0; i < n; i++) assert.ok(d.dispatch('wo.create', { positionId: pos, title: `Item ${i} ${over.dueDate}`, description: 'x', type: 'corrective', dueDate: over.dueDate, assigneeId: over.assigneeId }, admin).ok); };
  const base = workload(repo, { from: T, n: 14, settings: {}, today: T });
  mk(5, { dueDate: '2026-12-08', assigneeId: emp.id });
  mk(1, { dueDate: '2026-12-09' });
  let w = workload(repo, { from: T, n: 14, settings: {}, today: T });
  const row = w.rows.find((r) => r.user.id === emp.id);
  assert.equal(row.perDay['2026-12-08'].length - (base.rows.find((r) => r.user.id === emp.id).perDay['2026-12-08'].length), 5);
  assert.ok(w.conflicts.some((c) => c.user.id === emp.id && c.day === '2026-12-08'), `more than ${DEFAULT_CAPACITY} on one day`);
  assert.ok(w.unassigned.some((i) => i.due === '2026-12-09'));
  assert.equal(workload(repo, { from: T, n: 14, settings: { workloadCapacity: 20 }, today: T }).conflicts.length, 0);
  assert.equal(capacityOf({}), DEFAULT_CAPACITY);
  // only the Owner changes the capacity, validated, audited
  assert.equal(d.dispatch('org.setWorkloadCapacity', { capacity: 6 }, emp).error, 'forbidden');
  assert.equal(d.dispatch('org.setWorkloadCapacity', { capacity: 0 }, admin).error, 'invalid_number');
  assert.equal(d.dispatch('org.setWorkloadCapacity', { capacity: 6 }, admin).ok, true);
  assert.equal(repo.all('orgs')[0].settings.workloadCapacity, 6);
  w = workload(repo, { from: T, n: 14, settings: repo.all('orgs')[0].settings, today: T });
  assert.ok(!w.conflicts.some((c) => c.user.id === emp.id), '5 items fit capacity 6');
  assert.ok(scheduleItems(repo).every((i) => i.due && ['wo', 'inspection'].includes(i.kind)));
  // overdue counted before today only
  mk(1, { dueDate: '2026-12-01', assigneeId: emp.id });
  assert.ok(workload(repo, { from: T, n: 7, settings: {}, today: T }).rows.find((r) => r.user.id === emp.id).overdue.length >= 1);
});
