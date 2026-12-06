import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { PATHS } from '../../js/content/academy.js';
import { MANUALS } from '../../js/content/manuals.js';
import { tourById } from '../../js/domain/tours.js';
import { dicts } from '../../js/i18n/dict.js';
import { pathsFor, pathProgress, lessonsOf, modulesOf, lessonDone, moduleLocked, lessonAccess, progressId, pathAccess } from '../../js/domain/academy.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';

const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const pathOf = (repo, key) => repo.all('lrnPaths').find((p) => p.key === key);
const lessonOf = (repo, pk, mk, lk) => repo.get('lrnLessons', `lrl_${pk}_${mk}_${lk}`);

test('content: every lesson points at a real article or tour its roles can use; modules form a valid order; text in both languages', () => {
  const slugs = new Map(MANUALS.map((m) => [m.slug, m]));
  for (const p of PATHS) {
    assert.ok(p.title.mk && p.title.en && p.summary.mk && p.summary.en);
    const mods = new Set(p.modules.map((m) => m.id));
    const seen = new Set();
    for (const m of p.modules) {
      assert.ok(m.lessons.length > 0, `${p.id}/${m.id} has lessons`);
      for (const r of m.requires) { assert.ok(mods.has(r) && seen.has(r), `${p.id}/${m.id}: requires ${r} defined earlier`); }
      seen.add(m.id);
      for (const l of m.lessons) {
        assert.ok(l.goal.mk && l.goal.en && l.minutes >= 1 && l.minutes <= 30, `${p.id}/${l.id}`);
        if (l.kind === 'read') { const a = slugs.get(l.ref); assert.ok(a, `${p.id}/${l.id}: article ${l.ref}`); for (const role of p.roles) assert.ok(a.audience.includes(role), `${p.id}/${l.id}: ${role} cannot read ${l.ref}`); }
        else if (l.kind === 'tour') { const t = tourById(l.ref); assert.ok(t, `${p.id}/${l.id}: tour ${l.ref}`); for (const role of p.roles) assert.ok(t.roles.includes(role), `${p.id}/${l.id}: ${role} has no tour ${l.ref}`); }
      }
    }
  }
  assert.deepEqual(PATHS.flatMap((p) => p.roles).sort(), ['admin', 'technician', 'viewer']);
});

test('seed and migration v25: structure exists once, per organisation, idempotently', async () => {
  const { repo } = await fixture();
  assert.equal(repo.all('lrnPaths').length, 3);
  assert.equal(repo.all('lrnLessons').length, PATHS.flatMap((p) => p.modules.flatMap((m) => m.lessons)).length);
  const r = createRepo();
  r.put('meta', { id: 'schemaVersion', value: 24 });
  r.put('orgs', { id: 'o', settings: { roles: {} } });
  assert.deepEqual(migrate(r), [25, 26, 27, 28, 29, 30, 31]);
  assert.equal(r.all('lrnPaths').length, 3);
  assert.deepEqual(migrate(r), []);
});

test('paths by role; the Owner may open all; progress, locking and completion rules', async () => {
  const { repo, d } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer'), owner = asUser(repo, 'admin');
  assert.deepEqual(pathsFor(repo, tech).map((x) => [x.path.key, x.via]), [['technician', 'role']]);
  assert.deepEqual(pathsFor(repo, viewer).map((x) => x.path.key), ['viewer']);
  assert.deepEqual(pathsFor(repo, owner).map((x) => [x.path.key, x.via]), [['technician', 'owner'], ['viewer', 'owner'], ['owner', 'role']]);
  const sign = lessonOf(repo, 'technician', 'start', 'signin'), upd = lessonOf(repo, 'technician', 'workorders', 'update');
  assert.equal(pathProgress(repo, tech.id, pathOf(repo, 'technician')).state, 'not_started');
  assert.equal(lessonAccess(repo, tech, upd), 'locked', 'work orders module needs Getting started');
  assert.equal(d.dispatch('academy.complete', { lessonId: upd.id }, tech).error, 'locked');
  assert.equal(d.dispatch('academy.complete', { lessonId: sign.id }, viewer).error, 'forbidden', 'viewer is not on the technician path');
  const ownerPathLesson = lessonOf(repo, 'owner', 'setup', 'first');
  assert.equal(d.dispatch('academy.complete', { lessonId: ownerPathLesson.id }, tech).error, 'forbidden');
  assert.equal(d.dispatch('academy.complete', { lessonId: 'nope' }, tech).error, 'not_found');
  assert.equal(d.dispatch('academy.complete', {}, tech).error, 'not_found');
  assert.equal(d.dispatch('academy.complete', { lessonId: sign.id, done: 'yes' }, tech).error, 'invalid_field');
  assert.equal(d.dispatch('academy.complete', { lessonId: sign.id }, tech).ok, true);
  assert.equal(repo.get('lrnProgress', progressId(tech.id, sign.id)).userId, tech.id);
  assert.equal(d.dispatch('academy.complete', { lessonId: sign.id }, tech).noop, true, 'idempotent');
  assert.equal(lessonDone(repo, viewer.id, sign), false, 'progress is per person');
  // tour lessons complete by finishing the tour, not by clicking
  const tourL = lessonOf(repo, 'technician', 'start', 'tour-app');
  assert.equal(d.dispatch('academy.complete', { lessonId: tourL.id }, tech).error, 'not_manual');
  assert.equal(lessonDone(repo, tech.id, tourL), false);
  d.dispatch('tour.progress', { tourId: 'app', event: 'start' }, tech);
  assert.equal(lessonDone(repo, tech.id, tourL), false, 'started is not done');
  d.dispatch('tour.progress', { tourId: 'app', event: 'complete' }, tech);
  assert.equal(lessonDone(repo, tech.id, tourL), true);
  // finish module 1 → module 2 unlocks
  const start = modulesOf(repo, pathOf(repo, 'technician').id).find((m) => m.key === 'start');
  for (const l of lessonsOf(repo, start.id)) if (l.kind === 'read') d.dispatch('academy.complete', { lessonId: l.id }, tech);
  const wo = modulesOf(repo, pathOf(repo, 'technician').id).find((m) => m.key === 'workorders');
  assert.equal(moduleLocked(repo, tech.id, wo), false);
  assert.equal(d.dispatch('academy.complete', { lessonId: upd.id }, tech).ok, true);
  const pr = pathProgress(repo, tech.id, pathOf(repo, 'technician'));
  assert.equal(pr.state, 'in_progress');
  assert.ok(pr.done >= 6 && pr.minutesLeft < pr.minutes && pr.next);
  // reopening a lesson of module 1 re-locks module 2 for new lessons
  d.dispatch('academy.complete', { lessonId: sign.id, done: false }, tech);
  assert.equal(moduleLocked(repo, tech.id, wo), true);
  assert.equal(d.dispatch('academy.complete', { lessonId: sign.id, done: false }, tech).noop, true);
});

test('unpublished or unreadable article makes the lesson unavailable instead of broken', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician');
  const l = lessonOf(repo, 'technician', 'start', 'signin');
  d.dispatch('kb.unpublish', { articleId: l.ref }, admin);
  assert.equal(lessonAccess(repo, tech, l), 'content_unavailable');
  assert.equal(d.dispatch('academy.complete', { lessonId: l.id }, tech).error, 'content_unavailable');
});

test('Owner assigns extra paths; only the Owner assigns or edits; validation; assigned path opens for the person', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const vp = pathOf(repo, 'viewer'), tp = pathOf(repo, 'technician');
  assert.equal(pathAccess(repo, tech, vp), null);
  for (const u of [tech, viewer]) for (const [n, p] of [['academy.assign', { userId: u.id, pathId: vp.id }], ['academy.unassign', { assignmentId: 'x' }], ['academy.lessonSave', { lessonId: 'x', minutes: 5 }]]) assert.equal(d.dispatch(n, p, u).error, 'forbidden', `${u.role} ${n}`);
  assert.equal(d.dispatch('academy.assign', { userId: tech.id, pathId: tp.id }, admin).error, 'already_recommended');
  assert.equal(d.dispatch('academy.assign', { userId: 'nope', pathId: vp.id }, admin).error, 'not_found');
  assert.equal(d.dispatch('academy.assign', { userId: tech.id, pathId: vp.id, dueDate: '2020-01-01' }, admin).error, 'date_in_past');
  assert.equal(d.dispatch('academy.assign', { userId: tech.id, pathId: vp.id, dueDate: '2026-13-40' }, admin).error, 'invalid_date');
  const a = d.dispatch('academy.assign', { userId: tech.id, pathId: vp.id, dueDate: '2027-01-31' }, admin);
  assert.equal(a.ok, true);
  assert.equal(d.dispatch('academy.assign', { userId: tech.id, pathId: vp.id }, admin).error, 'already_assigned');
  assert.equal(pathAccess(repo, tech, vp), 'assigned');
  assert.equal(d.dispatch('academy.complete', { lessonId: lessonOf(repo, 'viewer', 'start', 'signin').id }, tech).ok, true, 'assigned path lessons can be completed');
  assert.equal(d.dispatch('academy.unassign', { assignmentId: a.result.id }, admin).ok, true);
  assert.equal(pathAccess(repo, tech, vp), null);
  const l = lessonOf(repo, 'technician', 'workorders', 'update');
  assert.equal(d.dispatch('academy.lessonSave', { lessonId: l.id, minutes: 0 }, admin).error, 'invalid_number');
  assert.equal(d.dispatch('academy.lessonSave', { lessonId: l.id, goal: { mk: '', en: 'x' } }, admin).error, 'title_required');
  assert.equal(d.dispatch('academy.lessonSave', { lessonId: l.id, minutes: 12, active: false }, admin).ok, true);
  const before = pathProgress(repo, tech.id, tp).total;
  assert.equal(repo.get('lrnLessons', l.id).minutes, 12);
  assert.ok(!lessonsOf(repo, l.moduleId).some((x) => x.id === l.id), 'hidden lesson leaves the path');
  d.dispatch('academy.lessonSave', { lessonId: l.id, active: true }, admin);
  assert.equal(pathProgress(repo, tech.id, tp).total, before + 1);
});

test('i18n: academy and audit keys exist in both languages', () => {
  for (const l of ['en', 'mk']) {
    for (const k of ['not_manual', 'content_unavailable', 'already_recommended', 'already_assigned']) assert.ok(get(dicts[l], `err.${k}`), `${l} err.${k}`);
    for (const k of ['complete', 'reopen', 'assign', 'unassign', 'lessonSave']) assert.ok(get(dicts[l], `audit.academy.${k}`), `${l} audit.${k}`);
    for (const p of PATHS) for (const m of p.modules) for (const x of m.lessons) if (x.kind === 'tour') assert.ok(get(dicts[l], `tour.${x.ref}.name`));
  }
});
