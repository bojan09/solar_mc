import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { SYSTEM_ACTOR } from '../../js/domain/pm.js';
import { inQuiet, deliveries, alertSettings, localParts } from '../../js/domain/ownerAlerts.js';
import { demoRows } from '../../js/domain/alarms.js';

test('quiet hours across midnight in Skopje time; critical alerts come through; email/viber previews need an address', () => {
  const cfg = alertSettings({ ownerAlerts: { email: 'owner@example.com' } });
  assert.equal(localParts('2026-12-07T21:30:00Z').minutes, 22 * 60 + 30); // CET
  assert.equal(localParts('2026-07-07T21:30:00Z').minutes, 23 * 60 + 30); // CEST
  assert.equal(inQuiet(cfg, '2026-12-07T21:30:00Z'), true);
  assert.equal(inQuiet(cfg, '2026-12-08T05:59:00Z'), true); // 06:59 local
  assert.equal(inQuiet(cfg, '2026-12-08T06:00:00Z'), false); // 07:00 local
  const st = (kind, quiet) => Object.fromEntries(deliveries(cfg, kind, quiet).map((x) => [x.channel, x.status]));
  assert.deepEqual(st('alarmMajor', false), { inapp: 'shown', push: 'sent', email: 'preview', viber: 'off' });
  assert.deepEqual(st('alarmMajor', true), { inapp: 'shown', push: 'held', email: 'held', viber: 'off' });
  assert.deepEqual(st('alarmCritical', true), { inapp: 'shown', push: 'sent', email: 'preview', viber: 'off' });
});

test('alerts.evaluate: first run is a silent baseline; new critical/major alarms alert the owner once; daily summary once a day', async () => {
  const { d, repo, admin } = await fixture();
  const sys = SYSTEM_ACTOR(repo.all('orgs')[0].id);
  assert.equal(d.dispatch('alerts.evaluate', {}, admin).error, 'forbidden');
  const b = d.dispatch('alerts.evaluate', {}, sys);
  assert.equal(b.result.sent, 0);
  const baselineN = repo.all('ownerAlerts').length;
  assert.ok(baselineN > 0, 'already-true conditions recorded as known');
  const bellBefore = repo.where('notifications', (n) => n.userId === 'usr_admin').length;
  d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows: demoRows(repo, '2026-12-07T12:00:00.000Z') }, admin);
  const r = d.dispatch('alerts.evaluate', {}, sys);
  const fresh = repo.all('ownerAlerts').filter((a) => !a.baseline);
  const kinds = fresh.map((a) => a.kind).sort();
  // Two open critical/major alarms on known devices + one unmatched major + the daily summary (13:00 local is after 07:30).
  assert.deepEqual(kinds, ['alarmCritical', 'alarmMajor', 'alarmMajor', 'digest']);
  assert.equal(r.result.sent, 4);
  assert.ok(repo.where('notifications', (n) => n.userId === 'usr_admin').length > bellBefore, 'owner gets bell entries');
  assert.equal(d.dispatch('alerts.evaluate', {}, sys).noop, true, 'nothing twice');
});

test('alerts.setRules validates; switched-off kinds do not alert; test alert reaches the owner\'s bell', async () => {
  const { d, repo, admin, emp } = await fixture();
  assert.equal(d.dispatch('alerts.setRules', { rules: { downMinutes: 10 } }, emp).error, 'forbidden');
  assert.equal(d.dispatch('alerts.setRules', { rules: { downMinutes: 2 } }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('alerts.setRules', { rules: { quiet: { from: '25:00' } } }, admin).error, 'invalid_time');
  assert.equal(d.dispatch('alerts.setRules', { rules: { email: 'nope' } }, admin).error, 'invalid_email');
  assert.equal(d.dispatch('alerts.setRules', { rules: { viberPhone: 'abc' } }, admin).error, 'invalid_phone');
  assert.equal(d.dispatch('alerts.setRules', { rules: { '"channels': { 'viber"': true } } }, admin).error, 'invalid_field', 'unknown keys refused');
  assert.equal(d.dispatch('alerts.setRules', { rules: { channels: { viber: 'yes' } } }, admin).error, 'invalid_field', 'booleans only');
  assert.equal(d.dispatch('alerts.setRules', { rules: { kinds: { alarmMajor: false }, email: 'owner@example.com', viberPhone: '+389 70 123 456', channels: { viber: true } } }, admin).ok, true);
  const cfg = alertSettings(repo.all('orgs')[0].settings);
  assert.equal(cfg.kinds.alarmMajor, false); assert.equal(cfg.kinds.alarmCritical, true); assert.equal(cfg.channels.viber, true);
  const sys = { id: 'system', name: 'System', role: 'admin', active: true, orgId: repo.all('orgs')[0].id };
  d.dispatch('alerts.evaluate', {}, sys);
  d.dispatch('alarm.import', { source: 'demo', fileName: 'demo', rows: demoRows(repo, '2026-12-07T12:00:00.000Z') }, admin);
  d.dispatch('alerts.evaluate', {}, sys);
  assert.ok(!repo.all('ownerAlerts').some((a) => !a.baseline && a.kind === 'alarmMajor'));
  const t = d.dispatch('alerts.test', {}, admin);
  const rec = repo.get('ownerAlerts', t.result.id);
  assert.deepEqual(Object.fromEntries(rec.deliveries.map((x) => [x.channel, x.status])), { inapp: 'shown', push: 'sent', email: 'preview', viber: 'preview' });
  assert.ok(repo.where('notifications', (n) => n.userId === 'usr_admin' && n.event === 'owner.test').length === 1);
});
