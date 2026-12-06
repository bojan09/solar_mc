import test from 'node:test';
import assert from 'node:assert/strict';
import { myWork, runningTimer, elapsedHours, myActiveWoAt, isFieldRole } from '../../js/domain/workbench.js';
import { resolveQr } from '../../js/domain/qr.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';
import { fixture, readyToComplete } from './fixture.js';

test('seed v16: Марија has an in-progress job with a running timer; technician is a field role', async () => {
  const f = await fixture();
  const t = runningTimer(f.repo, 'usr_e1');
  assert.ok(t, 'running timer');
  assert.equal(t.wo.status, 'in_progress');
  assert.equal(t.wo.assigneeId, 'usr_e1');
  const s = f.repo.all('orgs')[0].settings;
  assert.equal(isFieldRole(s, 'technician'), true);
  assert.equal(isFieldRole(s, 'viewer'), false);
});

test('myWork groups WOs, inspections and planned items by state and date', async () => {
  const f = await fixture();
  const g = myWork(f.repo, 'usr_e1', '2026-12-03');
  assert.ok(g.inProgress.some((x) => x.kind === 'wo' && x.record.status === 'in_progress'));
  for (const x of g.overdue) assert.ok(x.date < '2026-12-03');
  for (const x of g.today) assert.equal(x.date, '2026-12-03');
  for (const x of g.week) assert.ok(x.date > '2026-12-03' && x.date <= '2026-12-10');
  for (const x of g.waiting) assert.ok(['waiting_parts', 'waiting_approval', 'paused'].includes(x.record.status));
  const all = Object.values(g).flat();
  assert.ok(all.every((x) => (x.kind === 'pm' ? f.repo.get('pmSchedules', x.record.scheduleId).assigneeId === 'usr_e1' : x.record.assigneeId === 'usr_e1')));
  assert.ok(all.some((x) => x.kind === 'inspection'));
  assert.ok(all.some((x) => x.kind === 'pm'));
  // Someone else's work never appears.
  assert.ok(!all.some((x) => x.kind === 'wo' && x.record.assigneeId !== 'usr_e1'));
});

test('elapsed hours round to quarters, at least 0.25 and at most 24', () => {
  assert.equal(elapsedHours('2026-12-03T07:30:00Z', '2026-12-03T09:10:00Z'), 1.75);
  assert.equal(elapsedHours('2026-12-03T07:30:00Z', '2026-12-03T07:31:00Z'), 0.25);
  assert.equal(elapsedHours('2026-12-01T07:30:00Z', '2026-12-03T07:30:00Z'), 24);
});

test('timer: one per person, conflict names the other WO, stop saves labour, complete clears', async () => {
  const f = await fixture();
  const { d, repo, admin, emp, emp2 } = f;
  const running = runningTimer(repo, emp.id).wo;
  // A second WO for the same technician.
  const id = d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan noise on inverter', description: 'x' }, admin).result.id;
  readyToComplete(f, id);
  assert.equal(d.dispatch('wo.timerStart', { woId: id }, emp2).error, 'forbidden', 'not the assignee');
  const r = d.dispatch('wo.timerStart', { woId: id }, emp);
  assert.equal(r.error, 'timer_running');
  assert.equal(r.details, running.id);
  const before = repo.where('costLines', (c) => c.workOrderId === running.id && c.kind === 'labour').length;
  assert.equal(d.dispatch('wo.timerStop', { woId: running.id, hours: 0, save: true }, emp).error, 'invalid_hours');
  const s = d.dispatch('wo.timerStop', { woId: running.id, hours: 1.6, save: true, note: 'Fan swap' }, emp);
  assert.equal(s.result.hours, 1.5);
  assert.equal(repo.where('costLines', (c) => c.workOrderId === running.id && c.kind === 'labour').length, before + 1);
  assert.equal(runningTimer(repo, emp.id), null);
  assert.equal(d.dispatch('wo.timerStop', { woId: running.id, save: false }, emp).error, 'no_timer');
  assert.equal(d.dispatch('wo.timerStart', { woId: id }, emp).ok, true);
  assert.equal(d.dispatch('wo.timerStart', { woId: id }, emp).error, 'no_change');
  assert.equal(runningTimer(repo, emp.id).wo.id, id);
  assert.equal(d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: 'Replaced the fan and verified operation under load for twenty minutes.' }, emp).ok, true);
  assert.deepEqual(repo.get('workOrders', id).timers, {});
  assert.equal(runningTimer(repo, emp.id), null);
});

test('scan target: my active WO on the unit or below the scanned position', async () => {
  const f = await fixture();
  const wo = runningTimer(f.repo, 'usr_e1').wo;
  const pos = f.repo.get('positions', wo.positionId);
  assert.equal(myActiveWoAt(f.repo, 'usr_e1', resolveQr(f.repo, pos.id))?.id, wo.id);
  if (wo.equipmentId) assert.equal(myActiveWoAt(f.repo, 'usr_e1', resolveQr(f.repo, wo.equipmentId))?.id, wo.id);
  assert.equal(myActiveWoAt(f.repo, 'usr_e1', resolveQr(f.repo, wo.siteId))?.status, 'in_progress', 'site scan prefers the job in progress');
  assert.equal(myActiveWoAt(f.repo, 'usr_e4', resolveQr(f.repo, pos.id)), null, 'not my WO');
});

test('role.setField toggles field mode; admin locked; migration v13 sets the technician flag once', async () => {
  const f = await fixture();
  const { d, admin, emp } = f;
  assert.equal(d.dispatch('role.setField', { roleId: 'viewer', field: true }, emp).error, 'forbidden');
  assert.equal(d.dispatch('role.setField', { roleId: 'admin', field: true }, admin).error, 'role_locked');
  assert.equal(d.dispatch('role.setField', { roleId: 'technician', field: true }, admin).error, 'no_change');
  assert.equal(d.dispatch('role.setField', { roleId: 'viewer', field: true }, admin).ok, true);
  assert.equal(isFieldRole(f.repo.all('orgs')[0].settings, 'viewer'), true);
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 12 });
  repo.put('orgs', { id: 'o', settings: { roles: { technician: { caps: ['view'] }, viewer: { caps: ['view'] } } } });
  assert.deepEqual(migrate(repo), [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.get('orgs', 'o').settings.roles.technician.field, true);
  assert.equal(repo.get('orgs', 'o').settings.roles.viewer.field, undefined);
});
