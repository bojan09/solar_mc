import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { clean, summarize, stats, MAX_EVENTS, backupAge } from '../../js/domain/monitoring.js';

test('events: validated, trimmed, never carry secrets, capped at the latest 500, silent (no audit row)', async () => {
  const f = await fixture();
  const log = (p, who = f.emp) => f.d.dispatch('monitor.log', p, who);
  assert.equal(log({ kind: 'nope', message: 'x' }).error, 'invalid_field');
  assert.equal(log({ kind: 'error', message: '' }).error, 'message_required');
  const before = f.repo.count('audit');
  assert.equal(log({ kind: 'error', message: 'Boom pin=1234 and token: abc123', route: '#/my', ms: 12.6 }).ok, true);
  assert.equal(f.repo.count('audit'), before, 'monitoring leaves no audit noise');
  const e = f.repo.all('monitoringEvents')[0];
  assert.ok(!/1234|abc123/.test(e.message) && e.message.includes('[hidden]'));
  assert.deepEqual([e.userId, e.route, e.ms], [f.emp.id, '#/my', 13]);
  assert.equal(clean('a'.repeat(900)).length, 300);
  for (let i = 0; i < MAX_EVENTS + 20; i++) log({ kind: 'slow', message: `slow ${i}` });
  assert.equal(f.repo.count('monitoringEvents'), MAX_EVENTS);
  assert.equal(f.d.dispatch('monitor.clear', {}, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('monitor.clear', {}, f.admin).ok, true);
  assert.equal(f.repo.count('monitoringEvents'), 0);
  assert.equal(log({ kind: 'error', message: 'x' }, { ...f.emp, active: false }).error, 'forbidden', 'a deactivated person cannot write');
});

test('summaries and timing statistics are computed from what was recorded', () => {
  const ev = [{ at: '2026-12-05T10:00:00Z', kind: 'error' }, { at: '2026-12-05T09:00:00Z', kind: 'auth_fail' }, { at: '2026-12-01T09:00:00Z', kind: 'error' }];
  const s = summarize(ev, '2026-12-05T12:00:00Z');
  assert.deepEqual([s.total, s.by.error, s.by.auth_fail], [2, 1, 1]);
  assert.deepEqual(stats([]), { n: 0, avg: null, p95: null, max: null });
  assert.deepEqual(stats([10, 20, 30, 40, 100]), { n: 5, avg: 40, p95: 100, max: 100 });
});

test('backup age comes from real backup records', async () => {
  const f = await fixture();
  assert.equal(backupAge(f.repo, '2026-12-05').last, null);
  f.repo.put('backups', { id: 'b1', type: 'backup', at: '2026-12-01T08:00:00Z' });
  assert.deepEqual(backupAge(f.repo, '2026-12-05'), { last: '2026-12-01T08:00:00Z', days: 4 });
});
