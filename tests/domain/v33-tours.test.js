import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { dicts } from '../../js/i18n/dict.js';
import { TOURS, ROLES, tourById, toursForRole, tourForRoute, tourStatus, tourRecordId } from '../../js/domain/tours.js';
import { TARGETS } from '../../js/ui/tourTargets.js';
import { ROUTES } from '../../js/ui/routes.js';
import { DEFAULT_ROLES, ALL_CAPS } from '../../js/domain/permissions.js';

const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const capsOf = (role) => (role === 'admin' ? ALL_CAPS : DEFAULT_ROLES[role].caps);

test('tour data: unique ids, valid roles, targets exist in the registry, every tour screen is open to its roles, text in both languages', () => {
  assert.equal(new Set(TOURS.map((t) => t.id)).size, TOURS.length);
  for (const tour of TOURS) {
    assert.ok(tour.roles.length && tour.roles.every((r) => ROLES.includes(r)), tour.id);
    for (const k of ['name', 'sum']) for (const l of ['en', 'mk']) assert.ok(get(dicts[l], `tour.${tour.id}.${k}`), `${l} tour.${tour.id}.${k}`);
    assert.equal(new Set(tour.steps.map((s) => s.id)).size, tour.steps.length);
    for (const s of tour.steps) {
      assert.ok(TARGETS[s.target], `${tour.id}.${s.id}: target ${s.target}`);
      for (const l of ['en', 'mk']) for (const f of ['t', 'b']) assert.ok(get(dicts[l], `tour.${tour.id}.${s.id}.${f}`), `${l} tour.${tour.id}.${s.id}.${f}`);
    }
    if (tour.route) {
      const route = ROUTES.find((r) => r.path === tour.route.replace(/^#/, ''));
      assert.ok(route, `${tour.id}: route exists`);
      for (const role of tour.roles) if (route.cap) assert.ok([].concat(route.cap).some((c) => capsOf(role).includes(c)), `${role} cannot open ${tour.route} for tour ${tour.id}`);
    }
  }
});

test('role filtering and the "this page" lookup', () => {
  assert.deepEqual(toursForRole('technician').map((t) => t.id), ['app', 'mywork', 'workorders', 'equipment']);
  assert.ok(toursForRole('admin').some((t) => t.id === 'access'));
  assert.ok(!toursForRole('viewer').some((t) => t.id === 'access' || t.id === 'mywork'));
  assert.equal(tourForRoute('viewer', '#/work-orders?chip=open').id, 'workorders');
  assert.equal(tourForRoute('technician', '#/'), null);
  assert.equal(tourById('nope'), null);
});

test('tour.progress: self-service, per person, validated, re-runnable; only the actor record changes', async () => {
  const { d, repo, emp, admin } = await fixture();
  const viewer = repo.get('users', 'usr_v1');
  assert.equal(tourStatus(repo, emp.id, 'workorders').status, 'not_started');
  assert.equal(d.dispatch('tour.progress', { tourId: 'workorders', event: 'start' }, emp).ok, true);
  assert.equal(tourStatus(repo, emp.id, 'workorders').status, 'in_progress');
  assert.equal(d.dispatch('tour.progress', { tourId: 'workorders', event: 'complete' }, emp).ok, true);
  const s = tourStatus(repo, emp.id, 'workorders');
  assert.deepEqual([s.status, s.completions], ['completed', 1]);
  d.dispatch('tour.progress', { tourId: 'workorders', event: 'start' }, emp);
  d.dispatch('tour.progress', { tourId: 'workorders', event: 'skip', step: 1 }, emp);
  assert.equal(tourStatus(repo, emp.id, 'workorders').status, 'completed', 'a skipped repeat does not erase an earlier completion');
  assert.equal(repo.get('tourProgress', tourRecordId(emp.id, 'workorders')).completions, 1);
  assert.equal(d.dispatch('tour.progress', { tourId: 'access', event: 'start' }, emp).error, 'not_found', 'role-restricted tour');
  assert.equal(d.dispatch('tour.progress', { tourId: 'access', event: 'start' }, viewer).error, 'not_found');
  assert.equal(d.dispatch('tour.progress', { tourId: 'access', event: 'start' }, admin).ok, true);
  assert.equal(d.dispatch('tour.progress', { tourId: 'workorders', event: 'x' }, emp).error, 'invalid_event');
  assert.equal(d.dispatch('tour.progress', { tourId: 'workorders', event: 'skip', step: 99 }, emp).error, 'invalid_step');
  assert.equal(d.dispatch('tour.progress', {}, emp).error, 'not_found');
  assert.deepEqual(repo.all('tourProgress').map((r) => r.userId).sort(), [admin.id, emp.id]);
  assert.ok(repo.all('audit').some((a) => a.summary.key === 'audit.tour.complete'));
});
