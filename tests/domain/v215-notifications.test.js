import test from 'node:test';
import assert from 'node:assert/strict';
import { planNotifications, recipientsFor, normaliseNotification, categoryOf, mine, unreadCount } from '../../js/domain/notifications.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';
import { fixture } from './fixture.js';

const ev = (f, event, userId) => f.repo.where('notifications', (n) => n.event === event && n.userId === userId && n.id.startsWith('ntf_t'));
const mkWo = (f, actor = f.emp) => f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan noise', description: 'Loud fan' }, actor).result.id;

test('seed v18: categorised demo inbox, mixed read state', async () => {
  const { repo } = await fixture();
  const e1 = mine(repo, 'usr_e1');
  assert.ok(e1.length >= 2 && e1.some((n) => !n.readAt) && e1.some((n) => n.readAt));
  assert.ok(repo.all('notifications').every((n) => n.category && n.dedupeKey && n.count >= 1));
  assert.equal(categoryOf('wo.assigned'), 'assignments');
  assert.equal(unreadCount(repo, 'usr_e1'), e1.filter((n) => !n.readAt).length);
});

test('delivery: assignment reaches the assignee; recipients come from the role matrix', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const wo = mkWo(f);
  assert.ok(ev(f, 'wo.created', 'usr_admin').length === 1, 'dispatchers hear about new work');
  assert.equal(d.dispatch('wo.assign', { woId: wo, assigneeId: emp.id }, admin).ok, true);
  const a = ev(f, 'wo.assigned', emp.id)[0];
  assert.deepEqual([a.category, a.count, a.readAt], ['assignments', 1, null]);
  // Matrix: a technician the owner made a dispatcher stops receiving woStatus once the technician row is switched off (the owner cannot be switched off).
  const lead = repo.get('users', 'usr_e2');
  assert.equal(d.dispatch('employee.setOverrides', { userId: lead.id, overrides: { assignWO: true } }, admin).ok, true);
  const coord = lead;
  assert.ok(recipientsFor(repo, 'woStatus').some((u) => u.id === coord.id));
  assert.equal(d.dispatch('notif.rules', { roleId: 'technician', category: 'woStatus', enabled: false }, admin).ok, true);
  assert.ok(!recipientsFor(repo, 'woStatus').some((u) => u.id === coord.id));
  assert.equal(d.dispatch('notif.rules', { roleId: 'admin', category: 'woStatus', enabled: false }, admin).error, 'invalid_role');
  assert.equal(d.dispatch('notif.rules', { roleId: 'technician', category: 'nope', enabled: false }, admin).error, 'invalid_category');
  assert.equal(d.dispatch('notif.rules', { roleId: 'technician', category: 'woStatus', enabled: false }, emp).error, 'forbidden');
  assert.ok(repo.all('audit').some((x) => x.action === 'notif.rules'), 'rule changes are audited');
});

test('preferences: optional categories can be muted, assignments cannot; muted events are not stored', async () => {
  const f = await fixture({ settings: { requirePermit: false } });
  const { d, repo, admin, emp } = f;
  assert.equal(d.dispatch('notif.prefs', { category: 'assignments', enabled: false }, emp).error, 'mandatory_category');
  assert.equal(d.dispatch('notif.prefs', { category: 'faults', enabled: 'no' }, emp).error, 'invalid_value');
  assert.equal(d.dispatch('notif.prefs', { category: 'woStatus', enabled: false }, emp).ok, true);
  assert.deepEqual(repo.get('users', emp.id).notificationPrefs, { woStatus: false });
  const wo = mkWo(f, admin);
  d.dispatch('wo.assign', { woId: wo, assigneeId: emp.id }, admin);
  d.dispatch('wo.accept', { woId: wo }, emp);
  d.dispatch('wo.transition', { woId: wo, to: 'in_progress' }, emp);
  d.dispatch('wo.transition', { woId: wo, to: 'paused', reason: 'Waiting for weather' }, emp);
  assert.equal(ev(f, 'wo.status', admin.id).length, 1, 'others still hear about the pause');
  assert.equal(ev(f, 'wo.status', emp.id).length, 0, 'muted');
  assert.equal(ev(f, 'wo.assigned', emp.id).length, 1, 'assignments are always delivered');
  assert.equal(d.dispatch('notif.prefs', { category: 'woStatus', enabled: true }, emp).ok, true);
  assert.deepEqual(repo.get('users', emp.id).notificationPrefs, {});
});

test('de-duplication: repeats of an unread alert bump it; one row per user and target in one action', async () => {
  const f = await fixture();
  const { repo, admin } = f;
  const ctx = { repo, actor: { id: 'usr_other', orgId: admin.orgId }, settings: repo.all('orgs')[0].settings, now: '2026-12-03T10:00:00Z', newId: (() => { let i = 0; return (p) => `${p}_x${++i}`; })() };
  const n = { userId: 'usr_e1', event: 'pm.due', title: { key: 'notify.pmDue', params: { count: 2 } }, link: '#/maintenance' };
  const first = planNotifications(ctx, [n, n]);
  assert.equal(first.length, 1, 'same target twice in one action → one row');
  repo.put('notifications', first[0]);
  const again = planNotifications({ ...ctx, now: '2026-12-03T11:00:00Z' }, [{ ...n, title: { key: 'notify.pmDue', params: { count: 5 } } }]);
  assert.deepEqual([again[0].id, again[0].count, again[0].title.params.count, again[0].at], [first[0].id, 2, 5, '2026-12-03T11:00:00Z']);
  repo.put('notifications', { ...first[0], readAt: '2026-12-03T10:30:00Z' });
  assert.notEqual(planNotifications(ctx, [n])[0].id, first[0].id, 'a read alert is not reused');
  assert.equal(planNotifications({ ...ctx, actor: { id: 'usr_e1', orgId: admin.orgId } }, [n]).length, 0, 'never notify yourself');
});

test('read / readAll are own-only and leave no audit entries', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const mineUnread = mine(repo, emp.id).filter((n) => !n.readAt);
  assert.ok(mineUnread.length >= 2);
  const audits = repo.count('audit');
  assert.equal(d.dispatch('notif.read', { id: mineUnread[0].id }, admin).error, 'not_found', 'not someone else’s');
  assert.equal(d.dispatch('notif.read', { id: mineUnread[0].id }, emp).ok, true);
  assert.ok(repo.get('notifications', mineUnread[0].id).readAt);
  assert.equal(d.dispatch('notif.read', { id: mineUnread[0].id }, emp).noop, true);
  assert.equal(d.dispatch('notif.readAll', { category: 'nope' }, emp).error, 'invalid_category');
  assert.equal(d.dispatch('notif.readAll', {}, emp).ok, true);
  assert.equal(unreadCount(repo, emp.id), 0);
  assert.equal(repo.count('audit'), audits, 'reading is not audited');
  assert.ok(unreadCount(repo, 'usr_admin') > 0, 'others untouched');
});

test('fault reports reach dispatchers (critical and ordinary)', async () => {
  const f = await fixture();
  const { d } = f;
  const pos = f.inv;
  assert.equal(d.dispatch('fault.report', { positionId: pos.id, title: 'Hum', description: 'x', severity: 'minor', category: 'mechanical' }, f.emp).ok, true);
  assert.ok(ev(f, 'fault.reported', 'usr_admin').length === 1);
  assert.equal(d.dispatch('fault.report', { positionId: pos.id, title: 'Fire', description: 'x', severity: 'critical', category: 'safety' }, f.emp).ok, true);
  assert.ok(ev(f, 'fault.critical', 'usr_admin').length === 1);
});

test('sweep: warranty-expiring alerts once, pruning of old read rows, idempotent', async () => {
  const f = await fixture();
  const { d, repo } = f;
  const eq = repo.all('equipment').find((e) => e.lifecycle === 'installed' || !e.lifecycle);
  repo.put('equipment', { ...eq, warrantyEnd: '2026-12-30' });
  const sys = { id: 'system', role: 'admin', active: true, orgId: eq.orgId };
  repo.put('notifications', normaliseNotification({ id: 'ntf_old', orgId: eq.orgId, userId: 'usr_e1', event: 'pm.due', title: { key: 'notify.pmDue', params: { count: 1 } }, link: '#/maintenance', at: '2026-08-01T00:00:00Z', readAt: '2026-08-02T00:00:00Z' }));
  const r = d.dispatch('notif.sweep', {}, sys);
  assert.ok(r.ok && r.result.alerts >= 1 && r.result.pruned === 1);
  assert.ok(!repo.get('notifications', 'ntf_old'));
  const rows = repo.where('notifications', (n) => n.event === 'warranty.expiring' && n.link === `#/units/${eq.id}`);
  assert.ok(rows.length >= 1 && rows.every((n) => n.category === 'warranty'));
  assert.ok(rows.some((n) => n.userId === 'usr_admin'));
  assert.equal(d.dispatch('notif.sweep', {}, sys).noop, true, 'second run does nothing');
  for (const n of rows) repo.put('notifications', { ...n, readAt: '2026-12-03T00:00:00Z' });
  assert.equal(d.dispatch('notif.sweep', {}, sys).noop, true, 'read alerts are not recreated');
});

test('migration v15 adds category, dedupe key and count', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 14 });
  repo.put('notifications', { id: 'n1', userId: 'u', event: 'stock.low', title: { key: 'notify.lowStock', params: {} }, link: '#/parts/p', at: '2026-01-01T00:00:00Z', readAt: null });
  assert.deepEqual(migrate(repo), [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const n = repo.get('notifications', 'n1');
  assert.deepEqual([n.category, n.dedupeKey, n.count], ['inventory', 'stock.low|#/parts/p|u', 1]);
  assert.deepEqual(normaliseNotification(n), n);
});
