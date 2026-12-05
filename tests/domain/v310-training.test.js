import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { EXERCISES, exerciseById, exerciseFor } from '../../js/training/exercises.js';
import { createSandbox, evaluate, traineeOf } from '../../js/training/runtime.js';
import { PERMIT_ITEMS } from '../../js/domain/workorders.js';
import * as H from '../../js/domain/hierarchy.js';
import { PATHS } from '../../js/content/academy.js';
import { lessonAccess, lessonDone, lessonContent } from '../../js/domain/academy.js';

const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);
const run = (sb, name, payload, actor = traineeOf(sb)) => { const r = sb.dispatcher.dispatch(name, payload, actor); assert.ok(r.ok, `${name}: ${r.error}`); return r; };
const inv = (repo) => repo.all('positions').find((p) => p.kind === 'inverter' && H.currentEquipment(repo, p.id));

// A scripted "trainee" for each exercise, using the same actions the screens use.
const SOLVE = {
  'tech-complete-wo': (sb) => {
    const woId = sb.training.data.woId;
    run(sb, 'wo.accept', { woId });
    for (const item of PERMIT_ITEMS) run(sb, 'wo.permit', { woId, item, done: true });
    run(sb, 'wo.transition', { woId, to: 'in_progress' });
    run(sb, 'wo.update', { woId, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn, replaced.' } });
    run(sb, 'wo.addLabour', { woId, userId: sb.traineeId, hours: 2 });
    run(sb, 'wo.transition', { woId, to: 'completed', completionNote: 'Replaced the worn fan and ran a 30 minute test; values normal.' });
  },
  'tech-fault': (sb) => run(sb, 'fault.report', { positionId: inv(sb.repo).id, title: 'Inverter error', description: 'The inverter shows error E12 on its display.', category: 'mechanical', severity: 'minor' }),
  'tech-create-wo': (sb) => run(sb, 'wo.create', { positionId: inv(sb.repo).id, title: 'Clean inverter filters', description: 'Filters are dusty and need cleaning soon.', type: 'corrective' }),
  'tech-inspection': (sb) => {
    const id = sb.training.data.insId;
    for (const it of sb.repo.get('inspections', id).items) run(sb, 'inspection.answer', { inspectionId: id, itemId: it.id, result: 'pass' });
    run(sb, 'inspection.submit', { inspectionId: id });
  },
  'viewer-find': (sb) => { sb.training.answers.serial = ` ${sb.training.data.serial.toLowerCase()} `; sb.training.answers.plant = sb.training.data.plant; },
  'owner-verify': (sb) => run(sb, 'wo.verify', { woId: sb.training.data.woId }),
  'owner-plant': (sb) => {
    const p = run(sb, 'plant.create', { code: 'TRN9', name: 'Training plant', city: 'Skopje', lat: 42, lng: 21.4, commissionedAt: '2026-01-01', status: 'operational' }).result.id;
    const b = run(sb, 'position.create', { parentId: p, kind: 'block', name: 'Block A' }).result.id;
    run(sb, 'position.create', { parentId: b, kind: 'inverter', name: 'Inverter 01', ratedKw: 100 });
  },
};

test('every exercise: starts unsolved, is solved by doing the real actions, and is judged from what was done', async () => {
  const { repo } = await fixture();
  for (const ex of EXERCISES) {
    const role = ex.roles[0];
    const user = asUser(repo, role);
    const sb = await createSandbox({ user, exerciseId: ex.id });
    const before = evaluate(sb);
    assert.equal(before.passed, false, `${ex.id}: not passed before doing anything`);
    assert.ok(before.checks.length >= 1 && before.checks.every((c) => c.label.mk && c.label.en));
    SOLVE[ex.id](sb);
    const after = evaluate(sb);
    assert.deepEqual(after.checks.filter((c) => !c.ok).map((c) => c.id), [], `${ex.id}: all checks pass after the scripted solution`);
    assert.equal(after.passed, true);
  }
  assert.deepEqual(Object.keys(SOLVE).sort(), EXERCISES.map((e) => e.id).sort(), 'a scripted solution exists for every exercise');
});

test('viewer exercise: wrong answers fail', async () => {
  const { repo } = await fixture();
  const sb = await createSandbox({ user: asUser(repo, 'viewer'), exerciseId: 'viewer-find' });
  sb.training.answers = { serial: 'WRONG', plant: sb.training.data.plant };
  assert.deepEqual(evaluate(sb).checks.map((c) => c.ok), [false, true]);
});

test('isolation: the sandbox is a separate in-memory copy; nothing crosses in either direction', async () => {
  const { repo: live, d } = await fixture();
  const tech = asUser(live, 'technician');
  const snap = () => JSON.stringify([live.count('workOrders'), live.count('audit'), live.count('faults'), live.count('users'), live.count('inspections'), live.count('positions'), live.count('lrnAttempts')]);
  const before = snap();
  const bus = { emit() {} };
  const sb = await createSandbox({ user: tech, exerciseId: 'tech-complete-wo', forwardBus: bus });
  assert.notEqual(sb.repo, live);
  SOLVE['tech-complete-wo'](sb);
  SOLVE['tech-fault'](sb) ;
  assert.equal(snap(), before, 'the live store is untouched by sandbox work');
  assert.ok(sb.repo.count('workOrders') > live.count('workOrders'));
  assert.equal(live.get('workOrders', sb.training.data.woId), null, 'the scenario order exists only in the sandbox');
  d.dispatch('wo.create', { positionId: inv(live).id, title: 'Live order', description: 'live only' }, live.all('users').find((u) => u.role === 'admin'));
  assert.equal(sb.repo.where('workOrders', (w) => w.title === 'Live order').length, 0, 'live changes do not appear in the sandbox');
  // the sandbox has no persistence: its repo object has no adapter hooks and loads nothing
  assert.equal(typeof sb.repo.load, 'function');
  // trainee permissions are the role defaults, not personal overrides
  const t2 = await createSandbox({ user: { ...tech, permOverrides: { editRecords: true } }, exerciseId: 'tech-fault' });
  assert.deepEqual(traineeOf(t2).permOverrides, {});
  assert.equal(t2.dispatcher.dispatch('plant.update', { plantId: inv(t2.repo).parentId, changes: { status: 'operational' } }, traineeOf(t2)).error, 'forbidden');
});

test('exercise access: own role only (the Owner may try any); unknown id refused', async () => {
  const { repo } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer'), owner = asUser(repo, 'admin');
  assert.ok(exerciseFor('tech-fault', tech) && !exerciseFor('owner-plant', tech) && !exerciseFor('tech-fault', viewer));
  assert.ok(exerciseFor('tech-fault', owner) && exerciseFor('viewer-find', owner));
  assert.equal(exerciseById('nope'), null);
  await assert.rejects(() => createSandbox({ user: viewer, exerciseId: 'tech-fault' }), { code: 'not_found' });
});

test('academy.exerciseResult: validated, self-service, passes only with every check; progress only on pass', async () => {
  const { repo, d } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const lessonKey = (pk, mk, lk) => repo.get('lrnLessons', `lrl_${pk}_${mk}_${lk}`);
  const ex = lessonKey('technician', 'practice', 'ex-fault');
  const ids = exerciseById('tech-fault').checks.map((c) => c.id);
  const ok = ids.map((id) => ({ id, ok: true }));
  // the practice module is locked until the earlier modules are done
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: ok }, tech).error, 'locked');
  for (const tid of ['app', 'workorders', 'equipment']) { d.dispatch('tour.progress', { tourId: tid, event: 'start' }, tech); d.dispatch('tour.progress', { tourId: tid, event: 'complete' }, tech); }
  for (let pass = 0; pass < 4; pass++) for (const l of repo.all('lrnLessons').filter((x) => x.pathId === ex.pathId && x.kind === 'read')) d.dispatch('academy.complete', { lessonId: l.id }, tech);
  assert.equal(lessonAccess(repo, tech, ex), null);
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: ok }, viewer).error, 'forbidden');
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: 'nope', checks: ok }, tech).error, 'not_found');
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: lessonKey('technician', 'start', 'signin').id, checks: ok }, tech).error, 'not_exercise');
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: ex.id }, tech).error, 'invalid_field');
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: [{ id: 'x', ok: true }] }, tech).error, 'invalid_field');
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: ok.slice(1) }, tech).error, 'invalid_field');
  assert.equal(d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: ok, seconds: -5 }, tech).error, 'invalid_number');
  const fail = d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: ids.map((id, i) => ({ id, ok: i === 0 })) }, tech);
  assert.deepEqual([fail.ok, fail.result.passed], [true, false]);
  assert.equal(lessonDone(repo, tech.id, ex), false, 'a failed attempt is recorded but does not complete the lesson');
  assert.equal(d.dispatch('academy.complete', { lessonId: ex.id }, tech).error, 'not_manual', 'exercises cannot be ticked off by hand');
  const pass = d.dispatch('academy.exerciseResult', { lessonId: ex.id, checks: ok, seconds: 90 }, tech);
  assert.equal(pass.result.passed, true);
  assert.equal(lessonDone(repo, tech.id, ex), true);
  assert.equal(repo.get('lrnProgress', `lrn_${tech.id}_${ex.id}`).source, 'exercise');
  assert.equal(repo.where('lrnAttempts', (a) => a.userId === tech.id && a.lessonId === ex.id).length, 2);
  assert.equal(repo.where('lrnAttempts', (a) => a.userId === viewer.id).length, 0, 'attempts are per person');
});

test('content: every exercise lesson points at a real exercise its roles can do; steps and text in both languages', () => {
  const used = new Set();
  for (const p of PATHS) for (const m of p.modules) for (const l of m.lessons) if (l.kind === 'exercise') {
    const ex = exerciseById(l.ref);
    assert.ok(ex, `${p.id}/${l.id}`);
    for (const role of p.roles) assert.ok(ex.roles.includes(role), `${p.id}/${l.id}: ${role} cannot do ${ex.id}`);
    used.add(ex.id);
  }
  assert.deepEqual([...used].sort(), EXERCISES.map((e) => e.id).sort(), 'every exercise is part of a path');
  for (const ex of EXERCISES) {
    assert.ok(ex.title.mk && ex.title.en && ex.intro.mk && ex.intro.en && ex.steps.length >= 3);
    for (const s of ex.steps) assert.ok(s.mk && s.en);
    assert.ok(ex.checks.length >= 1);
  }
  void lessonContent;
});
