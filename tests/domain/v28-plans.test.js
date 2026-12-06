import test from 'node:test';
import assert from 'node:assert/strict';
import { dueAt, nextDueAfter, intervalOk, intervalText, projectDues, occOutcome, planCandidates, pmCompliance, SYSTEM_ACTOR, isOccOpen } from '../../js/domain/pm.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import { fixture } from './fixture.js';

const SYS = (f) => SYSTEM_ACTOR(f.admin.orgId);
const t = (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k);

test('custom intervals: day / year units, bounds, one-off', () => {
  assert.equal(dueAt('2026-01-31', { n: 10, unit: 'day' }, 2), '2026-02-20');
  assert.equal(dueAt('2024-02-29', { n: 1, unit: 'year' }, 1), '2025-02-28');
  assert.equal(dueAt('2024-02-29', { n: 1, unit: 'year' }, 4), '2028-02-29');
  assert.ok(intervalOk({ n: 5, unit: 'month' }) && intervalOk(null) && intervalOk({ n: 10, unit: 'year' }));
  for (const bad of [{ n: 0, unit: 'month' }, { n: 1.5, unit: 'week' }, { n: 11, unit: 'year' }, { n: 2, unit: 'hour' }, undefined]) assert.equal(intervalOk(bad), false, JSON.stringify(bad));
  assert.equal(nextDueAfter('2027-01-20', null, null), '2027-01-20');
  assert.equal(nextDueAfter('2027-01-20', null, '2027-01-20'), null);
  assert.equal(intervalText(t, { n: 3, unit: 'month' }), 'pm.intervals.quarterly');
  assert.equal(intervalText(t, { n: 1, unit: 'year' }), 'pm.intervals.annual');
  assert.equal(intervalText(t, { n: 2, unit: 'week' }), 'pm.every.week:{"n":2}');
  assert.equal(intervalText(t, null), 'pm.oneOff');
});

test('projections continue after the last stored due date and stop at the horizon', () => {
  const repo = createRepo();
  repo.put('pmOccurrences', { id: 'o1', scheduleId: 's1', dueDate: '2026-12-10', status: 'upcoming' });
  const s = { id: 's1', active: true, anchorDate: '2026-09-10' };
  const tpl = { active: true, interval: { n: 3, unit: 'month' } };
  assert.deepEqual(projectDues(repo, s, tpl, '2027-12-31'), ['2027-03-10', '2027-06-10', '2027-09-10', '2027-12-10']);
  assert.deepEqual(projectDues(repo, s, { ...tpl, interval: null }, '2027-12-31'), []);
  assert.deepEqual(projectDues(repo, { ...s, active: false }, tpl, '2027-12-31'), []);
});

test('outcome and per-plan compliance', () => {
  assert.deepEqual(occOutcome({ status: 'done', dueDate: '2026-10-01', doneAt: '2026-10-05T10:00:00Z' }, 7), { outcome: 'on_time', delay: 4 });
  assert.deepEqual(occOutcome({ status: 'done', dueDate: '2026-10-01', doneAt: '2026-10-20T10:00:00Z' }, 7), { outcome: 'late', delay: 19 });
  assert.equal(occOutcome({ status: 'skipped' }, 7).outcome, 'skipped');
  assert.equal(occOutcome({ status: 'due' }, 7).outcome, 'open');
  const repo = createRepo();
  repo.put('pmOccurrences', { id: 'a', templateId: 'x', dueDate: '2026-10-01', status: 'done', doneAt: '2026-10-02T00:00:00Z' });
  repo.put('pmOccurrences', { id: 'b', templateId: 'y', dueDate: '2026-10-01', status: 'skipped' });
  assert.deepEqual(pmCompliance(repo, '2026-01-01', '2026-12-03', 7, (o) => o.templateId === 'x'), { due: 1, onTime: 1, rate: 1 });
});

test('plan validation: type, interval, category, inspection link', async () => {
  const f = await fixture();
  const { d, admin } = f;
  const base = { name: 'Transformer oil test', planType: 'preventive', targetKind: 'device', typeId: 'type_transformer', interval: { n: 2, unit: 'year' }, tasks: ['Oil sample'], estHours: 2 };
  assert.equal(d.dispatch('pmTemplate.create', { ...base, interval: null }, admin).error, 'invalid_interval');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, planType: 'corrective' }, admin).error, 'invalid_interval');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, planType: 'x' }, admin).error, 'invalid_type');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, targetKind: 'inverter' }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, typeId: 'type_nope' }, admin).error, 'invalid_type_ref');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, modelId: 'mdl_mtr_e650' }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, planType: 'inspection', targetKind: 'inverter', typeId: null, inspectionTemplateId: 'ist_site_annual', tasks: [] }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, planType: 'inspection', targetKind: 'inverter', typeId: null, inspectionTemplateId: 'nope', tasks: [] }, admin).error, 'invalid_inspection_template');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, planType: 'inspection', targetKind: 'inverter', typeId: null, inspectionTemplateId: 'ist_inv_q', tasks: [] }, admin).ok, true, 'inspection plans need no tasks');
  const r = d.dispatch('pmTemplate.create', base, admin);
  assert.equal(r.ok, true);
  const tpl = f.repo.get('pmTemplates', r.result.id);
  assert.equal(tpl.planType, 'preventive');
  assert.deepEqual(tpl.interval, { n: 2, unit: 'year' });
  // Category: only transformer slots are candidates; applying elsewhere is refused.
  const cands = planCandidates(f.repo, tpl);
  assert.equal(cands.length, 5);
  assert.ok(cands.every((p) => p.typeId === 'type_transformer'));
  const meter = f.repo.all('positions').find((p) => p.typeId === 'type_meter');
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: [meter.id], anchorDate: '2027-02-01' }, admin).error, 'kind_mismatch');
  assert.deepEqual(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: cands.map((p) => p.id), anchorDate: '2027-02-01' }, admin).result, { created: 5, skipped: 0 });
  // Category cannot change once schedules exist.
  assert.equal(d.dispatch('pmTemplate.update', { templateId: tpl.id, changes: { typeId: 'type_meter' } }, admin).error, 'template_in_use');
});

test('corrective plan: one WO with the plan priority and checklist, then nothing more', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const site = repo.all('positions').find((p) => p.kind === 'site' && p.code === 'BT01');
  const id = d.dispatch('pmTemplate.create', { name: 'Replace SPD cartridges', planType: 'corrective', targetKind: 'site', interval: null, priority: 'high', tasks: ['Replace', 'Test'], estHours: 3 }, admin).result.id;
  d.dispatch('pm.apply', { templateId: id, positionIds: [site.id], anchorDate: '2026-12-20' }, admin);
  d.dispatch('pm.evaluate', {}, SYS(f));
  const occ = repo.where('pmOccurrences', (o) => o.templateId === id);
  assert.equal(occ.length, 1);
  d.dispatch('sim.setDate', { date: '2026-12-15' }, admin);
  d.dispatch('pm.evaluate', {}, SYS(f));
  const o = repo.get('pmOccurrences', occ[0].id);
  assert.equal(o.status, 'wo_created');
  const wo = repo.get('workOrders', o.workOrderId);
  assert.equal(wo.type, 'corrective');
  assert.equal(wo.priority, 'high');
  assert.equal(wo.tasks.length, 2);
  // Settle it: no follow-up occurrence for a one-off plan.
  repo.put('pmOccurrences', { ...o, status: 'done', doneAt: '2026-12-16T10:00:00Z' });
  d.dispatch('sim.setDate', { date: '2027-06-01' }, admin);
  d.dispatch('pm.evaluate', {}, SYS(f));
  assert.equal(repo.where('pmOccurrences', (x) => x.templateId === id).length, 1);
});

test('inspection plan issues an inspection to the technician; submitting it settles the occurrence', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const occ = repo.where('pmOccurrences', (o) => o.templateId === 'pmt_ins_inv_q' && isOccOpen(o)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  assert.ok(occ, 'seeded inspection plan occurrence');
  d.dispatch('sim.setDate', { date: occ.dueDate }, admin);
  const r = d.dispatch('pm.evaluate', {}, SYS(f));
  assert.ok(r.result.inspections >= 1);
  const o = repo.get('pmOccurrences', occ.id);
  assert.equal(o.status, 'wo_created');
  const ins = repo.get('inspections', o.inspectionId);
  assert.equal(ins.pmOccurrenceId, o.id);
  assert.equal(ins.assigneeId, emp.id);
  assert.equal(ins.dueDate, occ.dueDate);
  assert.ok(repo.all('notifications').some((n) => n.userId === emp.id && n.event === 'inspection.assigned'));
  assert.equal(repo.all('orgs')[0].counters.ins, repo.count('inspections'));
  assert.equal(d.dispatch('pm.skip', { occurrenceId: o.id, reason: 'x' }, admin).error, 'occurrence_has_wo');
  for (const item of ins.items) d.dispatch('inspection.answer', { inspectionId: ins.id, itemId: item.id, result: 'pass' }, emp);
  assert.equal(d.dispatch('inspection.submit', { inspectionId: ins.id }, emp).ok, true);
  const done = repo.get('pmOccurrences', o.id);
  assert.equal(done.status, 'done');
  assert.ok(done.doneAt);
});

test('manual inspection issue needs a technician when the schedule has none', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const s = repo.where('pmSchedules', (x) => x.templateId === 'pmt_ins_site_annual')[0];
  repo.put('pmSchedules', { ...s, assigneeId: null });
  const occ = repo.where('pmOccurrences', (o) => o.scheduleId === s.id && isOccOpen(o))[0];
  assert.equal(d.dispatch('pm.createWo', { occurrenceId: occ.id }, admin).error, 'invalid_assignee');
  const r = d.dispatch('pm.createWo', { occurrenceId: occ.id, assigneeId: 'usr_e2' }, admin);
  assert.equal(r.result.kind, 'inspection');
  assert.equal(repo.get('inspections', r.result.id).assigneeId, 'usr_e2');
});

test('overdue alert is sent once to dispatchers and the responsible technician', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const occ = repo.where('pmOccurrences', (o) => o.templateId === 'pmt_wst_quarterly' && isOccOpen(o)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const sched = repo.get('pmSchedules', occ.scheduleId);
  repo.put('pmSchedules', { ...sched, assigneeId: 'usr_e3' });
  const after = new Date(Date.parse(`${occ.dueDate}T00:00:00Z`) + 2 * 86400000).toISOString().slice(0, 10);
  d.dispatch('sim.setDate', { date: after }, admin);
  const r = d.dispatch('pm.evaluate', {}, SYS(f));
  assert.ok(r.result.overdue >= 1);
  const o = repo.get('pmOccurrences', occ.id);
  assert.ok(o.overdueNotifiedAt);
  const wo = repo.get('workOrders', o.workOrderId);
  const owner = wo.assigneeId || 'usr_e3';
  const count = () => repo.all('notifications').filter((n) => n.event === 'pm.overdue').length;
  assert.ok(repo.all('notifications').some((n) => n.event === 'pm.overdue' && n.userId === 'usr_admin'));
  assert.ok(repo.all('notifications').some((n) => n.event === 'pm.overdue' && n.userId === owner));
  const before = count();
  d.dispatch('pm.evaluate', {}, SYS(f));
  assert.equal(count(), before, 'not repeated');
});

test('seed v15 plans and migration v12', async () => {
  const { collections: C } = generateSeed();
  const types = Object.fromEntries(C.pmTemplates.map((x) => [x.id, x.planType]));
  assert.equal(types.pmt_spd_replace, 'corrective');
  assert.equal(types.pmt_ins_inv_q, 'inspection');
  assert.equal(types.pmt_inv_annual, 'preventive');
  assert.equal(C.pmTemplates.find((x) => x.id === 'pmt_spd_replace').interval, null);
  assert.ok(C.pmOccurrences.every((o) => 'overdueNotifiedAt' in o && 'inspectionId' in o));
  const f = await fixture();
  assert.equal(f.d.dispatch('pm.evaluate', {}, SYS(f)).noop, true, 'seed is settled');
  // Migration: an older store without plan fields.
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 11 });
  repo.put('pmTemplates', { id: 'p1', name: 'Old', targetKind: 'inverter', interval: { n: 12, unit: 'month' }, tasks: ['a'], estHours: 1, active: true });
  repo.put('pmOccurrences', { id: 'o1', scheduleId: 's', dueDate: '2020-01-01', status: 'wo_created' });
  repo.put('pmOccurrences', { id: 'o2', scheduleId: 's', dueDate: '2019-01-01', status: 'done' });
  assert.deepEqual(migrate(repo), [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.get('pmTemplates', 'p1').planType, 'preventive');
  assert.ok(repo.get('pmOccurrences', 'o1').overdueNotifiedAt);
  assert.equal(repo.get('pmOccurrences', 'o2').overdueNotifiedAt, null);
  assert.deepEqual(migrate(repo), []);
});
