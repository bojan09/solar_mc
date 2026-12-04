import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, addDays, isoDate } from '../../js/core/dates.js';
import { dueAt, nextDueAfter, dateStatus, pmCompliance, INTERVALS, isOccOpen, SYSTEM_ACTOR } from '../../js/domain/pm.js';
import { completionGaps, needsPermit, PERMIT_ITEMS, ACTIVE } from '../../js/domain/workorders.js';
import { createRepo } from '../../js/store/repo.js';
import * as H from '../../js/domain/hierarchy.js';
import { fixture } from './fixture.js';

const SYS = (f) => SYSTEM_ACTOR(f.admin.orgId);
const earliestUpcoming = (f) => f.repo.all('pmOccurrences').filter((o) => o.status === 'upcoming').sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

test('addMonths clamps to month end; dueAt never drifts', () => {
  assert.equal(isoDate(addMonths(new Date('2026-01-31T00:00:00Z'), 1)), '2026-02-28');
  assert.equal(dueAt('2026-01-31', INTERVALS.monthly, 1), '2026-02-28');
  assert.equal(dueAt('2026-01-31', INTERVALS.monthly, 2), '2026-03-31');
  assert.equal(dueAt('2026-01-05', INTERVALS.weekly, 2), '2026-01-19');
});

test('nextDueAfter: anchor first, then strictly after the last due date', () => {
  const q = INTERVALS.quarterly;
  assert.equal(nextDueAfter('2026-01-10', q, null), '2026-01-10');
  assert.equal(nextDueAfter('2026-01-10', q, '2026-01-10'), '2026-04-10');
  assert.equal(nextDueAfter('2026-01-10', q, '2026-05-01'), '2026-07-10');
});

test('dateStatus uses lead days', () => {
  assert.equal(dateStatus('2026-12-20', '2026-12-03', 7), 'upcoming');
  assert.equal(dateStatus('2026-12-10', '2026-12-03', 7), 'due');
  assert.equal(dateStatus('2026-12-03', '2026-12-03', 7), 'due');
  assert.equal(dateStatus('2026-12-02', '2026-12-03', 7), 'overdue');
});

test('pmCompliance counts settled occurrences and on-time completions', () => {
  const repo = createRepo();
  const o = (id, dueDate, status, doneAt = null) => repo.put('pmOccurrences', { id, dueDate, status, doneAt });
  o('a', '2026-10-01', 'done', '2026-10-05T10:00:00Z');
  o('b', '2026-10-01', 'done', '2026-10-20T10:00:00Z');
  o('c', '2026-10-01', 'skipped');
  o('d', '2026-11-30', 'wo_created');
  o('e', '2026-11-01', 'wo_created');
  assert.deepEqual(pmCompliance(repo, '2026-01-01', '2026-12-03', 7), { due: 4, onTime: 1, rate: 0.25 });
});

test('preventive completion needs ticked tasks instead of codes; permit follows the template flag', () => {
  const wo = { id: 'x', type: 'preventive', tasks: [{ id: 't1', text: 'a', done: true }, { id: 't2', text: 'b', done: false }], completionNote: 'x'.repeat(40) };
  const repo = { where: () => [{ kind: 'labour' }] };
  assert.deepEqual(completionGaps(repo, wo), ['tasks']);
  const s = { requirePermit: true };
  assert.equal(needsPermit({ type: 'preventive', permitRequired: false }, s), false);
  assert.equal(needsPermit({ type: 'preventive', permitRequired: null }, s), true);
  assert.equal(needsPermit({ type: 'inspection_followup' }, s), true);
  assert.equal(needsPermit({ type: 'warranty' }, s), false);
  assert.equal(needsPermit({ type: 'corrective' }, { requirePermit: false }), false);
});

test('evaluator is a no-op on the seed', async () => {
  const f = await fixture();
  const r = f.d.dispatch('pm.evaluate', {}, SYS(f));
  assert.equal(r.ok, true);
  assert.equal(r.noop, true);
});

test('scenario 9: advancing the simulated date makes PM due and creates preventive WOs', async () => {
  const f = await fixture();
  const next = earliestUpcoming(f);
  const target = isoDate(addDays(new Date(`${next.dueDate}T00:00:00Z`), -7));
  const before = f.repo.count('workOrders');
  assert.equal(f.d.dispatch('sim.setDate', { date: target }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('sim.setDate', { date: target }, f.admin).ok, true);
  assert.equal(f.d.dispatch('sim.setDate', { date: '2026-12-01' }, f.admin).error, 'date_in_past');
  const r = f.d.dispatch('pm.evaluate', {}, SYS(f));
  assert.ok(r.result.created >= 1);
  const occ = f.repo.get('pmOccurrences', next.id);
  assert.equal(occ.status, 'wo_created');
  const wo = f.repo.get('workOrders', occ.workOrderId);
  assert.equal(wo.type, 'preventive');
  assert.equal(wo.dueDate, next.dueDate);
  assert.equal(wo.pmOccurrenceId, occ.id);
  assert.equal(wo.reportedAt.slice(0, 10), target);
  assert.ok(wo.tasks.length > 0 && wo.tasks.every((x) => x.done === false));
  assert.equal(f.repo.count('workOrders'), before + r.result.created);
  assert.equal(f.repo.all('orgs')[0].counters.wo, f.repo.count('workOrders'));
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'pm.woCreated'));
  assert.equal(f.d.dispatch('pm.evaluate', {}, SYS(f)).noop, true, 'idempotent');
  assert.equal(f.d.dispatch('sim.setDate', { date: null }, f.admin).ok, true);
});

test('pmRule remind notifies instead of creating WOs; none only moves the status', async () => {
  for (const rule of ['remind', 'none']) {
    const f = await fixture({ settings: { pmRule: rule } });
    const next = earliestUpcoming(f);
    f.d.dispatch('sim.setDate', { date: next.dueDate }, f.admin);
    const r = f.d.dispatch('pm.evaluate', {}, SYS(f));
    assert.equal(r.result.created, 0, rule);
    assert.equal(f.repo.get('pmOccurrences', next.id).status, 'due', rule);
    assert.equal(f.repo.all('notifications').some((n) => n.event === 'pm.due'), rule === 'remind', rule);
  }
});

test('completing a preventive WO closes the occurrence; the next check schedules the next one', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  // An active PM WO assigned to Marija (her schedules default to her).
  const occ = repo.all('pmOccurrences').find((o) => o.status === 'wo_created' && repo.get('workOrders', o.workOrderId).assigneeId === emp.id);
  const wo = repo.get('workOrders', occ.workOrderId);
  assert.equal(wo.status, 'assigned');
  assert.equal(d.dispatch('wo.assign', { woId: wo.id, assigneeId: emp.id }, admin).error, 'same_assignee');
  if (needsPermit(wo, repo.all('orgs')[0].settings)) for (const item of PERMIT_ITEMS) d.dispatch('wo.permit', { woId: wo.id, item, done: true }, emp);
  assert.equal(d.dispatch('wo.accept', { woId: wo.id }, emp).ok, true);
  assert.equal(d.dispatch('wo.transition', { woId: wo.id, to: 'in_progress' }, emp).ok, true);
  d.dispatch('wo.addLabour', { woId: wo.id, userId: emp.id, hours: 2 }, emp);
  const note = 'Service done as per checklist; no defects found and site left clean.';
  const r1 = d.dispatch('wo.transition', { woId: wo.id, to: 'completed', completionNote: note }, emp);
  assert.equal(r1.error, 'wo_incomplete');
  assert.deepEqual(r1.details, ['tasks']);
  assert.equal(d.dispatch('wo.task', { woId: wo.id, taskId: 'nope', done: true }, emp).error, 'invalid_field');
  for (const tk of wo.tasks) assert.equal(d.dispatch('wo.task', { woId: wo.id, taskId: tk.id, done: true }, emp).ok, true);
  assert.equal(d.dispatch('wo.transition', { woId: wo.id, to: 'completed', completionNote: note }, emp).ok, true);
  assert.equal(repo.get('pmOccurrences', occ.id).status, 'done');
  assert.ok(repo.get('pmOccurrences', occ.id).doneAt);
  d.dispatch('pm.evaluate', {}, SYS(f));
  const nextOcc = repo.all('pmOccurrences').find((o) => o.scheduleId === occ.scheduleId && isOccOpen(o));
  assert.ok(nextOcc && nextOcc.dueDate > occ.dueDate);
});

test('cancel skips the occurrence; skip and createWo guards', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const occ = repo.all('pmOccurrences').find((o) => o.status === 'wo_created');
  assert.equal(d.dispatch('wo.transition', { woId: occ.workOrderId, to: 'cancelled', reason: 'Plant shut down by the DSO' }, admin).ok, true);
  assert.equal(repo.get('pmOccurrences', occ.id).status, 'skipped');
  assert.equal(repo.get('pmOccurrences', occ.id).skipReason, 'Plant shut down by the DSO');
  const up = earliestUpcoming(f);
  assert.equal(d.dispatch('pm.skip', { occurrenceId: up.id }, admin).error, 'reason_required');
  assert.equal(d.dispatch('pm.skip', { occurrenceId: up.id, reason: 'x' }, repo.get('users', 'usr_v1')).error, 'forbidden');
  const r = d.dispatch('pm.createWo', { occurrenceId: up.id }, emp);
  assert.equal(r.ok, true);
  assert.equal(repo.get('pmOccurrences', up.id).status, 'wo_created');
  assert.equal(repo.get('workOrders', r.result.id).dueDate, up.dueDate);
  assert.equal(d.dispatch('pm.skip', { occurrenceId: up.id, reason: 'x' }, admin).error, 'occurrence_has_wo');
  assert.equal(d.dispatch('pm.createWo', { occurrenceId: occ.id }, admin).error, 'occurrence_closed');
});

test('templates validate; apply schedules matching positions once; deactivating skips open occurrences', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const base = { name: 'Thermography', targetKind: 'inverter', interval: INTERVALS.semiannual, tasks: ['Thermal image of AC terminals', ' '], estHours: 1.5 };
  assert.equal(d.dispatch('pmTemplate.create', { ...base, name: 'X' }, admin).error, 'name_required');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, interval: { n: 0, unit: 'month' } }, admin).error, 'invalid_interval');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, tasks: [' ', ''] }, admin).error, 'tasks_required');
  assert.equal(d.dispatch('pmTemplate.create', base, repo.get('users', 'usr_v1')).error, 'forbidden');
  const tpl = repo.get('pmTemplates', d.dispatch('pmTemplate.create', base, admin).result.id);
  assert.deepEqual(tpl.tasks, ['Thermal image of AC terminals']);
  const invs = repo.all('positions').filter((p) => p.kind === 'inverter').slice(0, 3).map((p) => p.id);
  const site = repo.all('positions').find((p) => p.kind === 'site');
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: [site.id], anchorDate: '2026-12-20' }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: invs, anchorDate: '20-12-2026' }, admin).error, 'invalid_date');
  assert.deepEqual(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: invs, anchorDate: '2026-12-20' }, admin).result, { created: 3, skipped: 0 });
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: invs, anchorDate: '2026-12-20' }, admin).error, 'already_scheduled');
  d.dispatch('pm.evaluate', {}, SYS(f));
  const occs = repo.where('pmOccurrences', (o) => o.templateId === tpl.id);
  assert.equal(occs.length, 3);
  assert.ok(occs.every((o) => o.dueDate === '2026-12-20' && o.status === 'upcoming'));
  const sched = repo.where('pmSchedules', (s) => s.templateId === tpl.id)[0];
  assert.equal(d.dispatch('pm.scheduleSet', { scheduleId: sched.id, active: true }, admin).error, 'no_change');
  assert.equal(d.dispatch('pm.scheduleSet', { scheduleId: sched.id, active: false }, admin).ok, true);
  assert.equal(repo.where('pmOccurrences', (o) => o.scheduleId === sched.id)[0].status, 'skipped');
  assert.equal(d.dispatch('pmTemplate.update', { templateId: tpl.id, changes: { targetKind: 'site' } }, admin).error, 'template_in_use');
  assert.equal(d.dispatch('pmTemplate.update', { templateId: tpl.id, changes: { active: false } }, admin).ok, true);
  assert.ok(repo.where('pmOccurrences', (o) => o.templateId === tpl.id).every((o) => o.status === 'skipped'));
});

test('the fault rule ignores open preventive WOs on the position', async () => {
  const f = await fixture({ settings: { faultRule: 'auto' } });
  const { repo } = f;
  const active = repo.all('workOrders').filter((w) => ACTIVE.includes(w.status));
  const pmWo = active.find((w) => w.type === 'preventive' && repo.get('positions', w.positionId).kind === 'inverter'
    && !active.some((x) => x.positionId === w.positionId && x.type !== 'preventive') && H.currentEquipment(repo, w.positionId)?.status === 'operational');
  const eq = H.currentEquipment(repo, pmWo.positionId);
  const r = f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Inverter offline' }, f.admin);
  assert.equal(r.result.followUp, 'auto');
  assert.equal(repo.get('workOrders', r.result.woId).type, 'corrective');
});
