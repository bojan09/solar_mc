import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { dicts } from '../../js/i18n/dict.js';
import { STEPS, ROLES, stepsFor, progress, statusOf, showBanner, recordId } from '../../js/domain/onboarding.js';
import { DEFAULT_ROLES, ALL_CAPS } from '../../js/domain/permissions.js';
import { ROUTES } from '../../js/ui/routes.js';

const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const capsOf = (role) => (role === 'admin' ? ALL_CAPS : DEFAULT_ROLES[role].caps);

test('onboarding never teaches what the role cannot do: every step capability and screen is available to that role', () => {
  assert.deepEqual(ROLES, ['admin', 'technician', 'viewer']);
  for (const role of ROLES) {
    const has = new Set(capsOf(role));
    for (const s of stepsFor(role)) {
      for (const c of s.caps) assert.ok(has.has(c), `${role}: step ${s.id} needs ${c}`);
      const path = s.route.replace(/^#/, '').split('?')[0];
      const route = ROUTES.find((r) => r.path === path);
      assert.ok(route, `${s.id}: route ${path} exists`);
      if (route.cap) assert.ok([].concat(route.cap).some((c) => has.has(c)), `${role}: step ${s.id} opens ${path} which needs ${route.cap}`);
    }
  }
  // The technician list matches the V3 text: no equipment, topology, plan, library or administration steps.
  const tech = stepsFor('technician').flatMap((s) => s.caps);
  for (const c of ['editRecords', 'managePlans', 'uploadDocs', 'directEquipment', 'importData', 'configure', 'manageEmployees']) assert.ok(!tech.includes(c), `technician onboarding mentions ${c}`);
  assert.ok(!stepsFor('viewer').flatMap((s) => s.caps).length, 'viewer steps need no capability');
});

test('every step has a title, text and tips in both languages; no step id is shared between roles', () => {
  const ids = ROLES.flatMap((r) => stepsFor(r).map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const lang of ['en', 'mk']) for (const id of ids) {
    const n = get(dicts[lang], `onb.steps.${id}`);
    assert.ok(n?.t?.length > 5 && n.b?.length > 60 && Array.isArray(n.tips) && n.tips.length >= 1, `${lang} ${id}`);
  }
  assert.ok(Object.keys(STEPS.admin).length >= 8 && STEPS.technician.length >= 7 && STEPS.viewer.length >= 6);
});

test('progress is saved per person: start, tick, untick, finish, restart keeps the earlier completion, dismiss hides the banner', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  assert.equal(statusOf(repo, emp).state, 'not_started');
  assert.equal(showBanner(repo, emp), true);
  assert.equal(d.dispatch('onboarding.step', { stepId: 'admin.tour' }, emp).error, 'not_found', 'a technician cannot tick an Owner step');
  assert.equal(d.dispatch('onboarding.step', { stepId: 'nope' }, emp).error, 'not_found');
  const first = d.dispatch('onboarding.step', { stepId: 'tech.navigation' }, emp);
  assert.equal(first.ok, true);
  let p = statusOf(repo, repo.get('users', emp.id));
  assert.deepEqual([p.state, p.done, p.total, p.next.id], ['in_progress', 1, 8, 'tech.equipment'], 'continue where you stopped = the next open step');
  assert.equal(d.dispatch('onboarding.step', { stepId: 'tech.navigation', done: false }, emp).ok, true);
  assert.equal(statusOf(repo, emp).done, 0);
  for (const s of stepsFor('technician')) d.dispatch('onboarding.step', { stepId: s.id }, emp);
  p = statusOf(repo, emp);
  assert.deepEqual([p.state, p.pct], ['completed', 100]);
  assert.ok(p.completedAt);
  assert.equal(showBanner(repo, emp), false, 'completed onboarding is not repeated');
  const done1 = repo.get('onboarding', recordId(emp.id)).completedAt;
  assert.equal(d.dispatch('onboarding.restart', {}, emp).ok, true);
  const rec = repo.get('onboarding', recordId(emp.id));
  assert.deepEqual([rec.restarts, rec.history.length, rec.history[0].completedAt, Object.keys(rec.steps).length], [1, 1, done1, 0], 'earlier completion kept in the history');
  assert.equal(showBanner(repo, emp), true);
  assert.equal(d.dispatch('onboarding.dismiss', {}, emp).ok, true);
  assert.equal(showBanner(repo, emp), false);
  assert.equal(d.dispatch('onboarding.start', {}, emp).error, 'no_change', 'already started');
  assert.equal(d.dispatch('onboarding.start', {}, repo.get('users', 'usr_v1')).ok, true, 'a new person starts');
  const keys = repo.all('audit').filter((a) => a.entityId === recordId(emp.id)).map((a) => a.summary.key);
  for (const k of ['audit.onboarding.step', 'audit.onboarding.unstep', 'audit.onboarding.restart', 'audit.onboarding.dismiss']) assert.ok(keys.includes(k), k);
});

test('a person can only change their own onboarding, whatever the payload says; viewers and the Owner use it too', async () => {
  const f = await fixture();
  const { repo, d, emp, admin } = f;
  const v = repo.get('users', 'usr_v1');
  assert.equal(d.dispatch('onboarding.step', { stepId: 'tech.navigation', userId: 'usr_admin', id: recordId('usr_admin') }, emp).ok, true);
  assert.equal(repo.get('onboarding', recordId('usr_admin')), null, 'the Owner record was not touched');
  assert.ok(repo.get('onboarding', recordId(emp.id)));
  assert.equal(d.dispatch('onboarding.step', { stepId: 'view.navigation' }, v).ok, true);
  assert.equal(d.dispatch('onboarding.step', { stepId: 'admin.tour' }, admin).ok, true);
  assert.equal(d.dispatch('onboarding.step', { stepId: 'view.navigation' }, admin).error, 'not_found');
  assert.deepEqual(repo.all('onboarding').map((r) => r.userId).sort(), ['usr_admin', 'usr_e1', 'usr_v1']);
});

test('progress follows the current role: a changed role is measured against its own steps', () => {
  const rec = { steps: { 'tech.navigation': { doneAt: 'x' }, 'view.navigation': { doneAt: 'x' } }, startedAt: 'x' };
  assert.equal(progress(rec, 'technician').done, 1);
  assert.equal(progress(rec, 'viewer').done, 1);
  assert.equal(progress(null, 'viewer').state, 'not_started');
  assert.equal(progress({ steps: {}, startedAt: 'x' }, 'viewer').state, 'in_progress');
});
