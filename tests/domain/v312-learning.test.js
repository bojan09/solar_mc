import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { learningRows, summary, pathBreakdown, lessonStats, exportRows, EXPORT_COLUMNS } from '../../js/domain/learning.js';
import { dicts } from '../../js/i18n/dict.js';

const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);
const pathOf = (repo, key) => repo.all('lrnPaths').find((p) => p.key === key);
const lesson = (repo, key) => repo.get('lrnLessons', key);
const X = { yes: 'Yes', no: 'No', role: (r) => r, state: (s) => s, via: (v) => v, path: (p) => p?.title.en || '' };

test('rows: one per person and path they are on; Owner previews are not learning; ordered by name', async () => {
  const { repo, d, admin } = await fixture();
  const today = '2026-12-05';
  const rows = learningRows(repo, { today });
  const users = repo.where('users', (u) => u.active);
  assert.equal(rows.length, users.length, 'each active person has exactly their role path');
  assert.ok(rows.every((r) => r.via === 'role'));
  assert.deepEqual(rows.map((r) => r.name), [...rows.map((r) => r.name)].sort((a, b) => a.localeCompare(b, 'mk')));
  assert.ok(rows.every((r) => r.state === 'not_started' && r.done === 0 && r.pct === 0 && r.total > 0 && !r.certificate));
  // progress changes the row
  const tech = asUser(repo, 'technician');
  d.dispatch('academy.complete', { lessonId: lesson(repo, 'lrl_technician_start_signin').id }, tech);
  const r = learningRows(repo, { today }).find((x) => x.userId === tech.id);
  assert.deepEqual([r.state, r.done, r.lastActivity !== null, r.onboarding], ['in_progress', 1, true, 'not_started']);
  // an extra assigned path appears as its own row and can be overdue
  const vp = pathOf(repo, 'viewer');
  d.dispatch('academy.assign', { userId: tech.id, pathId: vp.id, dueDate: '2026-12-10' }, admin);
  let two = learningRows(repo, { today }).filter((x) => x.userId === tech.id);
  assert.deepEqual(two.map((x) => [x.pathKey, x.via, x.overdue]), [['technician', 'role', false], ['viewer', 'assigned', false]]);
  two = learningRows(repo, { today: '2026-12-20' }).filter((x) => x.userId === tech.id);
  assert.deepEqual(two.map((x) => x.overdue), [false, true], 'only the assigned path with a due date can be overdue');
});

test('filters: role, path, status, department, overdue', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician');
  d.dispatch('academy.complete', { lessonId: lesson(repo, 'lrl_technician_start_signin').id }, tech);
  d.dispatch('academy.assign', { userId: tech.id, pathId: pathOf(repo, 'viewer').id, dueDate: '2026-12-06' }, admin);
  const f = (o) => learningRows(repo, { today: '2026-12-20', ...o });
  assert.ok(f({ role: 'technician' }).every((r) => r.role === 'technician'));
  assert.ok(f({ pathKey: 'viewer' }).every((r) => r.pathKey === 'viewer'));
  assert.deepEqual(f({ status: 'in_progress' }).map((r) => [r.userId, r.pathKey]), [[tech.id, 'technician']]);
  assert.deepEqual(f({ status: 'overdue' }).map((r) => [r.userId, r.pathKey]), [[tech.id, 'viewer']]);
  const dep = repo.get('users', 'usr_e1').departmentId;
  assert.ok(f({ departmentId: dep }).every((r) => r.departmentId === dep) && f({ departmentId: dep }).length >= 1);
  assert.deepEqual(f({ departmentId: 'nope' }), []);
  assert.equal(f({ status: 'completed' }).length, 0);
});

test('summary, breakdown and content statistics add up; the pass rate is company-wide only', async () => {
  const { repo, d } = await fixture();
  const rows = learningRows(repo, { today: '2026-12-05' });
  let s = summary(repo, rows);
  assert.deepEqual([s.rows, s.not_started, s.in_progress, s.completed, s.overdue, s.certificates, s.quizPassRate], [rows.length, rows.length, 0, 0, 0, 0, null]);
  assert.equal(s.people, new Set(rows.map((r) => r.userId)).size);
  const tech = asUser(repo, 'technician');
  d.dispatch('academy.complete', { lessonId: lesson(repo, 'lrl_technician_start_signin').id }, tech);
  const rows2 = learningRows(repo, { today: '2026-12-05' });
  s = summary(repo, rows2);
  assert.equal(s.in_progress, 1);
  assert.ok(s.avgProgress >= 0 && s.avgProgress <= 100);
  const bd = pathBreakdown(repo, rows2);
  assert.equal(bd.reduce((n, b) => n + b.total, 0), rows2.length);
  for (const b of bd) assert.equal(b.not_started + b.in_progress + b.completed, b.total);
  const st = lessonStats(repo, rows2).find((x) => x.lesson.id === 'lrl_technician_start_signin');
  assert.deepEqual([st.done, st.eligible], [1, rows2.filter((r) => r.pathKey === 'technician').length]);
});

test('no performance scoring: rows and exports hold status, progress and dates only', async () => {
  const { repo, d } = await fixture();
  const tech = asUser(repo, 'technician');
  d.dispatch('academy.complete', { lessonId: lesson(repo, 'lrl_technician_start_signin').id }, tech);
  const rows = learningRows(repo, { today: '2026-12-05' });
  const banned = /score|rank|grade|speed|seconds|duration|minutes|attempts?|pass(ed)?$|quiz/i;
  for (const r of rows) for (const k of Object.keys(r)) assert.ok(!banned.test(k), `row key ${k}`);
  assert.ok(!EXPORT_COLUMNS.some((c) => banned.test(c)), 'export columns');
  const out = exportRows(repo, rows, X);
  assert.deepEqual(Object.keys(out[0]), EXPORT_COLUMNS);
  assert.equal(out.length, rows.length);
  const mine = out.find((o) => o.person === tech.name);
  assert.deepEqual([mine.lessonsDone, mine.state, mine.overdue, mine.source], [1, 'in_progress', 'No', 'role']);
  // default order is by name, never by progress
  assert.deepEqual(rows.map((r) => r.name), [...rows.map((r) => r.name)].sort((a, b) => a.localeCompare(b, 'mk')));
});

test('i18n for the dashboard, its columns and the export category', () => {
  for (const l of ['en', 'mk']) {
    for (const c of EXPORT_COLUMNS) assert.ok(get(dicts[l], `learn.col.${c}`), `${l} col ${c}`);
    for (const s of ['not_started', 'in_progress', 'completed', 'overdue']) assert.ok(get(dicts[l], `learn.state.${s}`));
    for (const k of ['cat.learning', 'ds.learning']) assert.ok(get(dicts[l], `exp.${k}`), `${l} exp.${k}`);
    for (const k of ['people', 'completed', 'inProgress', 'notStarted', 'overdue', 'certificates', 'passRate']) assert.ok(get(dicts[l], `learn.kpi.${k}`));
  }
});
