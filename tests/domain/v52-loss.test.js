import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';
import { fixture } from './fixture.js';
import { yieldBetween, stoppages, lossBetween, lossAt, stoppedNow, incidentLoss } from '../../js/domain/energyLoss.js';

const S = { tariff: 5000 }; // 5 ден./kWh
const T = (iso) => Date.parse(iso);

function plant() {
  const r = createRepo();
  r.put('positions', { id: 'S', code: 'S', kind: 'site', parentId: null });
  r.put('positions', { id: 'B', code: 'S-A', kind: 'block', parentId: 'S' });
  r.put('positions', { id: 'I1', code: 'S-A-INV01', kind: 'inverter', parentId: 'B', dcKWp: 100 });
  r.put('positions', { id: 'I2', code: 'S-A-INV02', kind: 'inverter', parentId: 'B', dcKWp: 50 });
  for (const [eq, pos] of [['E1', 'I1'], ['E2', 'I2']]) {
    r.put('equipment', { id: eq, status: 'operational' });
    r.put('installations', { id: `in_${eq}`, equipmentId: eq, positionId: pos, from: '2024-01-01', to: null });
  }
  return r;
}

test('expected yield: a whole day gives the monthly figure, night gives nothing, midday most', () => {
  assert.equal(Math.round(yieldBetween(T('2026-06-15T00:00Z'), T('2026-06-16T00:00Z'), S) * 100) / 100, 5.8);
  assert.equal(yieldBetween(T('2026-06-15T21:00Z'), T('2026-06-16T02:00Z'), S), 0);
  const noon = yieldBetween(T('2026-06-15T10:05Z'), T('2026-06-15T11:05Z'), S), morning = yieldBetween(T('2026-06-15T04:00Z'), T('2026-06-15T05:00Z'), S);
  assert.ok(noon > 0.55 && noon < 0.65, `noon ${noon}`);
  assert.ok(morning < noon / 3, `morning ${morning}`);
  // Owner's own yield table is used.
  assert.equal(Math.round(yieldBetween(T('2026-06-15T00:00Z'), T('2026-06-16T00:00Z'), { yieldTable: Array(12).fill(4) }) * 100) / 100, 4);
});

test('stops come from status history and downtime records; a unit inside a stopped plant is not counted twice', () => {
  const r = plant();
  // E1 not working 15 June 00:00 → 17 June 00:00 (two full days, 100 kWp).
  r.put('audit', { id: 'a1', action: 'equipment.setStatus', entityId: 'E1', at: '2026-06-15T00:00:00Z', before: { status: 'operational' }, after: { status: 'not_working' } });
  r.put('audit', { id: 'a2', action: 'equipment.setStatus', entityId: 'E1', at: '2026-06-17T00:00:00Z', before: { status: 'not_working' }, after: { status: 'operational' } });
  const now = '2026-06-30T00:00:00Z';
  const l = lossBetween(r, S, { from: '2026-06-01', nowIso: now });
  assert.equal(l.kwh, Math.round(100 * 5.8 * 2));
  assert.equal(l.value, Math.round((l.kwh / 1000) * 5000));
  // A plant-wide downtime on 16 June covers E1's second day: E1 counts only the 15th, the plant (150 kWp) the 16th.
  r.put('downtimes', { id: 'd1', scope: 'plant', siteId: 'S', positionId: 'S', startAt: '2026-06-16T00:00:00Z', endAt: '2026-06-17T00:00:00Z', incidentId: 'inc1' });
  const l2 = lossBetween(r, S, { from: '2026-06-01', nowIso: now });
  assert.equal(l2.kwh, Math.round(100 * 5.8 + 150 * 5.8));
  assert.equal(incidentLoss(r, S, 'inc1', now).kwh, Math.round(150 * 5.8));
  // Loss at I1 over the fault window includes the plant stop (parent) once.
  assert.equal(lossAt(r, S, 'I1', { from: '2026-06-15T00:00:00Z', to: '2026-06-18T00:00:00Z', nowIso: now }).kwh, Math.round(100 * 5.8 * 2));
  assert.equal(lossAt(r, S, 'I2', { from: '2026-06-01', nowIso: now }).kwh, Math.round(50 * 5.8));
  assert.equal(stoppages(r, now).length, 2);
});

test('a unit stopped with no history: counted from its earliest open fault, or not at all; still shown as stopped now', () => {
  const r = plant();
  r.put('equipment', { id: 'E2', status: 'not_working', updatedAt: '2022-01-01T00:00:00Z' });
  const now = '2026-06-20T00:00:00Z';
  assert.equal(lossBetween(r, S, { from: '2026-01-01', nowIso: now }).kwh, 0, 'unknown start: no invented past loss');
  const sn = stoppedNow(r, S, { nowIso: now });
  assert.equal(sn.kwp, 50);
  assert.equal(sn.kwhPerDay, Math.round(50 * 5.8));
  r.put('faults', { id: 'f1', positionId: 'I2', status: 'new', createdAt: '2026-06-18T00:00:00Z', resolvedAt: null });
  assert.equal(lossBetween(r, S, { from: '2026-01-01', nowIso: now }).kwh, Math.round(50 * 5.8 * 2));
});

test('org.setEnergy: owner only, validated, audited', async () => {
  const { d, repo } = await fixture();
  const admin = repo.all('users').find((u) => u.role === 'admin' && u.active);
  const tech = repo.all('users').find((u) => u.role === 'technician' && u.active);
  assert.equal(d.dispatch('org.setEnergy', { tariff: 6000 }, tech).error, 'forbidden');
  assert.equal(d.dispatch('org.setEnergy', { tariff: -1 }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('org.setEnergy', { yieldTable: [1, 2] }, admin).error, 'invalid_field');
  const r = d.dispatch('org.setEnergy', { tariff: 6000, yieldTable: Array(12).fill(3.333) }, admin);
  assert.equal(r.ok, true);
  const s = repo.all('orgs')[0].settings;
  assert.equal(s.tariff, 6000);
  assert.deepEqual(s.yieldTable, Array(12).fill(3.33));
  assert.equal(r.audit.summary.key, 'audit.energy.set');
});
