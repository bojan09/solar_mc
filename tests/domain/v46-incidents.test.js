import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { downtimeReport, clippedMinutes, mergeIntervals, minutesBetween, downtimesOf } from '../../js/domain/incidents.js';
import { historyOf } from '../../js/domain/reviews.js';
import * as H from '../../js/domain/hierarchy.js';

const mk = (f, over = {}) => f.d.dispatch('incident.create', { title: 'Inverter trip', classification: 'equipment_failure', severity: 'major', positionId: f.inv.id, startedAt: '2026-12-01T08:00:00Z', ...over }, f.admin);

test('incident lifecycle: create, update, link work order, resolve needs root cause for major, close; history kept', async () => {
  const f = await fixture();
  for (const bad of [{ title: 'x' }, { classification: 'x' }, { severity: 'x' }, { startedAt: 'yesterday' }, { startedAt: '2099-01-01T00:00:00Z' }, { positionId: 'nope' }]) assert.ok(mk(f, bad).error, JSON.stringify(bad));
  const r = mk(f);
  assert.deepEqual([r.ok, r.result.number], [true, 'INC-000001']);
  const id = r.result.id;
  const inc = () => f.repo.get('incidents', id);
  assert.equal(inc().siteId, H.siteOf(f.repo, f.inv.id).id);
  assert.ok(inc().equipmentId);
  const wo = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fix inverter' }, f.emp).result.id;
  assert.equal(f.d.dispatch('incident.linkWo', { incidentId: id, woId: wo }, f.admin).ok, true);
  assert.equal(f.d.dispatch('incident.linkWo', { incidentId: id, woId: wo }, f.admin).error, 'no_change');
  assert.equal(f.d.dispatch('incident.resolve', { incidentId: id, resolvedAt: '2026-12-01T12:00:00Z' }, f.admin).error, 'root_cause_required');
  assert.equal(f.d.dispatch('incident.resolve', { incidentId: id, resolvedAt: '2026-11-01T12:00:00Z', rootCause: 'Fan failed', correctiveActions: 'Replaced fan' }, f.admin).error, 'invalid_date', 'cannot resolve before it started');
  assert.equal(f.d.dispatch('incident.close', { incidentId: id }, f.admin).error, 'invalid_transition');
  assert.equal(f.d.dispatch('incident.resolve', { incidentId: id, resolvedAt: '2026-12-01T12:00:00Z', rootCause: 'Fan failed', correctiveActions: 'Replaced fan' }, f.admin).ok, true);
  assert.ok(f.repo.all('approvals').some((a) => a.type === 'incident_review' && a.payload.incidentId === id), 'a major incident raises a review');
  assert.equal(f.d.dispatch('incident.update', { incidentId: id, changes: { title: 'x2' } }, f.admin).ok, true, 'resolved incidents can still be annotated');
  assert.equal(f.d.dispatch('incident.close', { incidentId: id }, f.admin).ok, true);
  assert.equal(f.d.dispatch('incident.update', { incidentId: id, changes: { title: 'late' } }, f.admin).error, 'incident_closed');
  assert.deepEqual(inc().history.map((h) => h.action), ['created', 'wo_linked', 'resolved', 'updated', 'closed']);
  const minor = mk(f, { severity: 'minor' }).result.id;
  assert.equal(f.d.dispatch('incident.resolve', { incidentId: minor, resolvedAt: '2026-12-01T09:00:00Z' }, f.admin).ok, true, 'minor needs no root cause');
});

test('roles: only the Owner administers incidents and downtime; everyone else reads', async () => {
  const f = await fixture();
  const viewer = f.repo.get('users', 'usr_v1');
  const id = mk(f).result.id;
  const calls = [['incident.create', { title: 'abc', classification: 'grid', severity: 'minor', positionId: f.inv.id, startedAt: '2026-12-01T08:00:00Z' }], ['incident.update', { incidentId: id, changes: { title: 'q' } }], ['incident.linkWo', { incidentId: id, woId: 'x' }], ['incident.resolve', { incidentId: id }], ['incident.close', { incidentId: id }], ['downtime.record', { scope: 'equipment', positionId: f.inv.id, startAt: '2026-12-01T08:00:00Z', cause: 'trip' }], ['downtime.end', { downtimeId: 'x' }]];
  for (const u of [f.emp, viewer]) for (const [n, p] of calls) assert.equal(f.d.dispatch(n, p, u).error, 'forbidden', `${u.role} ${n}`);
});

test('downtime is calculated from timestamps: clipping, open records, merged overlaps, plant vs equipment kept apart', async () => {
  const f = await fixture();
  const D = (scope, start, end, extra = {}) => f.d.dispatch('downtime.record', { scope, positionId: scope === 'plant' ? H.siteOf(f.repo, f.inv.id).id : f.inv.id, startAt: start, endAt: end, cause: 'Trip', ...extra }, f.admin);
  assert.equal(D('equipment', '2026-12-01T10:00:00Z', '2026-12-01T09:00:00Z').error, 'invalid_date', 'end before start');
  assert.equal(D('equipment', '2026-12-01T10:00:00Z', undefined, { cause: 'x' }).error, 'reason_required');
  assert.equal(D('plant', '2026-12-01T10:00:00Z', undefined, { positionId: f.inv.id }).error, 'not_found', 'a plant record must point at a plant');
  assert.ok(D('equipment', '2026-12-01T10:00:00Z', '2026-12-01T12:00:00Z').ok);
  assert.ok(D('equipment', '2026-12-01T11:00:00Z', '2026-12-01T13:00:00Z').ok);   // overlaps by 1 h
  assert.ok(D('plant', '2026-12-02T00:00:00Z', '2026-12-02T06:00:00Z').ok);
  const rep = downtimeReport(f.repo, { nowIso: '2026-12-05T00:00:00Z' });
  const eqRow = rep.rows.find((r) => r.scope === 'equipment'), plRow = rep.rows.find((r) => r.scope === 'plant');
  assert.equal(eqRow.minutes, 180, '10:00-13:00 merged, not 4 h');
  assert.equal(eqRow.events, 2);
  assert.equal(plRow.minutes, 360);
  assert.deepEqual([rep.plantMinutes, rep.equipmentMinutes], [360, 180]);
  assert.equal(downtimeReport(f.repo, { from: '2026-12-02', to: '2026-12-02', nowIso: '2026-12-05T00:00:00Z' }).rows.length, 1, 'date filter');
  assert.equal(downtimeReport(f.repo, { from: '2026-12-01T12:00:00Z', to: '2026-12-01T13:00:00Z', nowIso: '2026-12-05T00:00:00Z' }).rows[0].minutes, 60, 'clipped to the range');
  // open record runs until now and can be ended
  const open = D('equipment', '2026-12-03T00:00:00Z', undefined, { positionId: f.inv.id });
  assert.equal(downtimeReport(f.repo, { from: '2026-12-03', nowIso: '2026-12-03T06:00:00Z' }).rows[0].minutes, 360);
  assert.equal(downtimeReport(f.repo, { siteId: 'none', nowIso: '2026-12-05T00:00:00Z' }).rows.length, 0);
  assert.equal(f.d.dispatch('downtime.end', { downtimeId: open.result.id, endAt: '2026-12-02T00:00:00Z' }, f.admin).error, 'invalid_date');
  assert.equal(f.d.dispatch('downtime.end', { downtimeId: open.result.id, endAt: '2026-12-03T02:00:00Z' }, f.admin).ok, true);
  assert.equal(f.d.dispatch('downtime.end', { downtimeId: open.result.id, endAt: '2026-12-03T03:00:00Z' }, f.admin).error, 'already_ended');
  assert.equal(minutesBetween('2026-12-04T00:00:00Z', '2026-12-04T02:00:00Z'), 120);
  assert.deepEqual(mergeIntervals([[0, 5], [3, 8], [10, 12]]), [[0, 8], [10, 12]]);
  assert.equal(clippedMinutes([], '', '', ''), 0);
});

test('resolving an incident ends its open downtime at the resolution time', async () => {
  const f = await fixture();
  const id = mk(f, { severity: 'minor' }).result.id;
  f.d.dispatch('downtime.record', { scope: 'equipment', positionId: f.inv.id, startAt: '2026-12-01T08:00:00Z', cause: 'Trip', incidentId: id }, f.admin);
  assert.ok(downtimesOf(f.repo, id)[0].endAt === null);
  f.d.dispatch('incident.resolve', { incidentId: id, resolvedAt: '2026-12-01T10:30:00Z' }, f.admin);
  assert.equal(downtimesOf(f.repo, id)[0].endAt, '2026-12-01T10:30:00Z');
  assert.equal(minutesBetween(downtimesOf(f.repo, id)[0].startAt, downtimesOf(f.repo, id)[0].endAt), 150);
  void historyOf;
});
