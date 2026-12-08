import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { findHeader, guessAlarmMapping, detectSource, parseSeverity, parseDateTime, readAlarmRows, demoRows } from '../../js/domain/alarms.js';
import * as H from '../../js/domain/hierarchy.js';

test('alarm exports: header row found under a title line; columns mapped from English, Spanish and German headers; source guessed', () => {
  const fs = [['Alarm list – exported 2026-12-07'], [], ['Plant Name', 'Device Name', 'ESN', 'Alarm ID', 'Alarm Name', 'Severity', 'Occurrence Time', 'Clearance Time'], ['SK01', 'SK01-A-INV01', 'HV1', '2032', 'Grid loss', 'Critical', '2026-12-07 13:45:10', '']];
  assert.equal(findHeader(fs), 2);
  const m = guessAlarmMapping(fs[2]);
  assert.deepEqual(m, { occurredAt: 6, clearedAt: 7, serial: 2, device: 1, code: 3, name: 4, severity: 5, plant: 0 });
  assert.equal(detectSource(fs[2]), 'fusionsolar');
  const es = ['Planta', 'Número de serie', 'Nombre de alarma', 'Severidad', 'Fecha y hora en que ha ocurrido', 'Fecha y hora de eliminación'];
  const me = guessAlarmMapping(es);
  assert.equal(me.occurredAt, 4); assert.equal(me.clearedAt, 5); assert.equal(me.serial, 1); assert.equal(me.name, 2);
  const de = ['Zeitpunkt', 'Gerät', 'Seriennummer', 'Ereignisnummer', 'Meldung', 'Typ'];
  assert.equal(detectSource(de), 'sma');
  assert.deepEqual(guessAlarmMapping(de), { occurredAt: 0, clearedAt: null, serial: 2, device: 1, code: 3, name: 4, severity: 5, plant: null });
});

test('alarm values: severities in several languages; local Skopje time to UTC across summer time; bad values flagged', () => {
  assert.deepEqual(['Critical', 'Major', 'Error', 'Minor', 'Warning', 'Information', 'Störung', '??'].map(parseSeverity), ['critical', 'major', 'major', 'minor', 'warning', 'warning', 'major', 'warning']);
  assert.equal(parseDateTime('2026-12-07 13:45:10'), '2026-12-07T12:45:10.000Z'); // CET
  assert.equal(parseDateTime('07.07.2026 13:45'), '2026-07-07T11:45:00.000Z'); // CEST
  assert.equal(parseDateTime('2026-07-07T11:45:00Z'), '2026-07-07T11:45:00.000Z');
  assert.equal(parseDateTime('31.13.2026 10:00'), null);
  const items = readAlarmRows([['Occurrence Time', 'Alarm Name', 'Clearance Time'], ['bad', 'X', ''], ['2026-12-07 10:00', '', ''], ['2026-12-07 10:00', 'Y', 'nope']], 0, { occurredAt: 0, name: 1, clearedAt: 2, serial: null, device: null, code: null, severity: null, plant: null });
  assert.deepEqual(items.map((i) => i.issues), [['time'], ['name'], ['clearedTime']]);
});

test('alarm.import: critical/major on known devices become faults, others wait; repeats skipped; clearing noted on the fault', async () => {
  const { d, repo } = await fixture();
  const admin = repo.all('users').find((u) => u.role === 'admin' && u.active);
  const tech = repo.all('users').find((u) => u.role === 'technician' && u.active);
  const now = '2026-12-07T12:00:00.000Z';
  const rows = demoRows(repo, now);
  assert.equal(d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows }, tech).error, 'forbidden');
  const faultsBefore = repo.all('faults').length;
  const r = d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows }, admin);
  assert.equal(r.ok, true);
  assert.deepEqual(r.result, { created: 5, faults: 2, linked: 0, review: 3, duplicates: 0, cleared: 0, unmatched: 1, invalid: 0 });
  assert.equal(repo.all('faults').length, faultsBefore + 2);
  const crit = repo.all('alarms').find((a) => a.severity === 'critical');
  const f = repo.get('faults', crit.faultId);
  assert.equal(f.source, 'alarm'); assert.equal(f.severity, 'critical'); assert.equal(f.createdAt, crit.occurredAt);
  assert.equal(f.positionId, H.currentPosition(repo, crit.equipmentId).id);
  // Same file again: all duplicates. Then the critical alarm clears: alarm updated, fault history notes it, fault stays open.
  assert.equal(d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows }, admin).result.duplicates, 5);
  const cleared = rows.map((x) => (x.severity === 'critical' ? { ...x, clearedAt: '2026-12-07T11:50:00.000Z' } : x));
  assert.equal(d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows: cleared }, admin).result.cleared, 1);
  assert.equal(repo.get('alarms', crit.id).clearedAt, '2026-12-07T11:50:00.000Z');
  assert.ok(repo.all('audit').some((a) => a.entityId === f.id && a.summary.key === 'audit.alarm.cleared'));
  assert.equal(repo.get('faults', f.id).resolvedAt, null);
  // A second critical alarm with the same code on the same unit joins the open fault.
  const again = { ...rows[0], occurredAt: '2026-12-07T11:55:00.000Z' };
  assert.equal(d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows: [again] }, admin).result.linked, 1);
});

test('alarm.review / alarm.assign: unknown device assigned then made a fault; dismiss needs a reason and edit rights', async () => {
  const { d, repo } = await fixture();
  const admin = repo.all('users').find((u) => u.role === 'admin' && u.active);
  const tech = repo.all('users').find((u) => u.role === 'technician' && u.active);
  d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows: demoRows(repo, '2026-12-07T12:00:00.000Z') }, admin);
  const unknown = repo.all('alarms').find((a) => !a.positionId);
  assert.equal(d.dispatch('alarm.review', { id: unknown.id, decision: 'fault' }, admin).error, 'alarm_unmatched');
  const inv = repo.all('positions').find((p) => p.kind === 'inverter');
  assert.equal(d.dispatch('alarm.assign', { id: unknown.id, positionId: inv.id }, tech).error, 'forbidden');
  assert.equal(d.dispatch('alarm.assign', { id: unknown.id, positionId: inv.id }, admin).ok, true);
  const r = d.dispatch('alarm.review', { id: unknown.id, decision: 'fault' }, tech);
  assert.equal(r.ok, true);
  assert.equal(repo.get('faults', r.result.faultId).positionId, inv.id);
  const minor = repo.all('alarms').find((a) => a.status === 'review');
  assert.equal(d.dispatch('alarm.review', { id: minor.id, decision: 'dismiss', reason: 'x' }, tech).error, 'forbidden');
  assert.equal(d.dispatch('alarm.review', { id: minor.id, decision: 'dismiss', reason: '' }, admin).error, 'reason_required');
  assert.equal(d.dispatch('alarm.review', { id: minor.id, decision: 'dismiss', reason: 'Known, fan replaced' }, admin).ok, true);
  assert.equal(repo.get('alarms', minor.id).status, 'dismissed');
});
