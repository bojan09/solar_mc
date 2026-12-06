import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import { reservedQty, reservationsOf, faultCategory, DONE } from '../../js/domain/workorders.js';
import { partQty } from '../../js/domain/inventory.js';
import { can } from '../../js/domain/permissions.js';

const NOTE = 'Replaced worn inverter fan; ran 30 min test, temperatures normal.';
const create = (f, actor = f.emp, extra = {}) => f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan noise', description: 'Loud fan', ...extra }, actor);
const U = (f, id) => f.repo.get('users', id);

test('accept / decline: assignee only; decline needs a reason, unassigns and alerts dispatchers', async () => {
  const f = await fixture();
  const id = create(f).result.id;
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp.id }, f.admin);
  assert.equal(f.d.dispatch('wo.decline', { woId: id }, f.emp).error, 'reason_required');
  assert.equal(f.d.dispatch('wo.decline', { woId: id, reason: 'x' }, f.emp2).error, 'not_assignee');
  assert.ok(f.d.dispatch('wo.decline', { woId: id, reason: 'On leave this week' }, f.emp).ok);
  const wo = f.repo.get('workOrders', id);
  assert.deepEqual([wo.status, wo.assigneeId, wo.declineReason], ['open', null, 'On leave this week']);
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'wo.declined' && n.userId === 'usr_admin'));
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp2.id }, f.admin);
  assert.ok(f.d.dispatch('wo.accept', { woId: id }, f.emp2).ok);
  assert.equal(f.repo.get('workOrders', id).status, 'accepted');
  // Reassigning before start asks the new assignee to accept again.
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp.id }, f.admin);
  assert.equal(f.repo.get('workOrders', id).status, 'assigned');
});

test('verification: completed → closed by a verifier other than the assignee; rework goes back with a reason', async () => {
  const f = await fixture();
  const mc = f.admin, mm = { ...f.admin, id: 'usr_admin_b' };
  const settings = f.repo.all('orgs')[0].settings;
  assert.ok(can(mc, 'verifyWO', settings) && !can(f.emp, 'verifyWO', settings));
  const id = create(f).result.id;
  readyToComplete(f, id);
  assert.ok(f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE }, f.emp).ok);
  assert.equal(f.d.dispatch('wo.verify', { woId: id }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('wo.reject', { woId: id }, mc).error, 'reason_required');
  assert.ok(f.d.dispatch('wo.reject', { woId: id, reason: 'Fan cover not refitted' }, mc).ok);
  let wo = f.repo.get('workOrders', id);
  assert.deepEqual([wo.status, wo.reworkCount, wo.completedAt], ['in_progress', 1, null]);
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'wo.rework' && n.userId === f.emp.id));
  assert.ok(f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE }, f.emp).ok);
  assert.ok(f.d.dispatch('wo.verify', { woId: id, note: 'Checked on site' }, mc).ok);
  wo = f.repo.get('workOrders', id);
  assert.deepEqual([wo.status, wo.verifiedBy, wo.verificationNote], ['closed', 'usr_admin', 'Checked on site']);
  assert.ok(wo.closedAt && DONE.includes(wo.status));
  assert.equal(f.d.dispatch('wo.comment', { woId: id, text: 'ok' }, f.emp).ok, true);
  assert.equal(f.d.dispatch('wo.update', { woId: id, changes: { findings: 'x' } }, f.emp).error, 'wo_locked');
  // A verifier who did the work cannot verify it.
  const id2 = create(f).result.id;
  f.d.dispatch('wo.assign', { woId: id2, assigneeId: mc.id }, f.admin);
  f.d.dispatch('wo.accept', { woId: id2 }, mc);
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) f.d.dispatch('wo.permit', { woId: id2, item, done: true }, mc);
  f.d.dispatch('wo.transition', { woId: id2, to: 'in_progress' }, mc);
  f.d.dispatch('wo.update', { woId: id2, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Worn.' } }, mc);
  f.d.dispatch('wo.addLabour', { woId: id2, userId: mc.id, hours: 1 }, mc);
  assert.ok(f.d.dispatch('wo.transition', { woId: id2, to: 'completed', completionNote: NOTE }, mc).ok);
  assert.equal(f.d.dispatch('wo.verify', { woId: id2 }, mc).error, 'own_work');
  assert.ok(f.d.dispatch('wo.verify', { woId: id2 }, mm).ok);
});

test('required parts reserve stock: others cannot take it; issuing consumes the reservation; cancel frees it', async () => {
  const f = await fixture();
  const P = 'part_test_fan';
  const a = create(f).result.id, b = create(f).result.id;
  assert.equal(partQty(f.repo, P), 3);
  assert.equal(f.d.dispatch('wo.requireParts', { woId: a, parts: [{ partId: P, qty: 2 }, { partId: P, qty: 1 }] }, f.emp).error, 'duplicate');
  assert.equal(f.d.dispatch('wo.requireParts', { woId: a, parts: [{ partId: P, qty: 0 }] }, f.emp).error, 'invalid_qty');
  assert.ok(f.d.dispatch('wo.requireParts', { woId: a, parts: [{ partId: P, qty: 2 }] }, f.emp).ok);
  assert.equal(reservedQty(f.repo, P), 2);
  assert.equal(f.d.dispatch('wo.issuePart', { woId: b, partId: P, qty: 2 }, f.emp).error, 'stock_reserved');
  assert.ok(f.d.dispatch('wo.issuePart', { woId: b, partId: P, qty: 1 }, f.emp).ok);
  assert.ok(f.d.dispatch('wo.issuePart', { woId: a, partId: P, qty: 1 }, f.emp).ok);
  assert.equal(reservedQty(f.repo, P), 1);
  assert.deepEqual(reservationsOf(f.repo, P).map((r) => [r.wo.id, r.qty]), [[a, 1]]);
  assert.ok(f.d.dispatch('wo.transition', { woId: a, to: 'cancelled', reason: 'Duplicate' }, f.admin).ok);
  assert.equal(reservedQty(f.repo, P), 0);
});

test('waiting for parts → PO receipt notifies the assignee; resume', async () => {
  const f = await fixture();
  const P = 'part_hua_fan_01';
  const id = create(f).result.id;
  readyToComplete(f, id);
  f.d.dispatch('wo.requireParts', { woId: id, parts: [{ partId: P, qty: 1 }] }, f.emp);
  assert.ok(f.d.dispatch('wo.transition', { woId: id, to: 'waiting_parts', reason: 'Fan on order', partId: P }, f.emp).ok);
  const po = f.d.dispatch('po.create', { supplierId: 'sup_sts' }, f.admin).result.id;
  f.d.dispatch('po.update', { poId: po, changes: { lines: [{ partId: P, qty: 2, unitPrice: 4800 }] } }, f.admin);
  f.d.dispatch('po.order', { poId: po }, f.admin);
  assert.ok(f.d.dispatch('po.receive', { poId: po, lines: [{ partId: P, qty: 2 }] }, f.admin).ok);
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'parts.arrived' && n.userId === f.emp.id));
  assert.ok(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).ok);
});

test('approval from a running WO parks it in waiting_approval; the decision resumes it', async () => {
  const f = await fixture();
  const id = create(f).result.id;
  readyToComplete(f, id);
  const payload = { positionId: f.inv.id, modelId: 'mdl_hua100', serial: 'HV21WOAPR01', disposition: 'rma', reason: 'IGBT failure', woId: id };
  const req = f.d.dispatch('approval.request', { type: 'replace_equipment', payload }, f.emp);
  assert.ok(req.ok, req.error);
  assert.equal(f.repo.get('workOrders', id).status, 'waiting_approval');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE }, f.emp).error, 'invalid_transition');
  assert.ok(f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'approved' }, f.admin).ok);
  assert.equal(f.repo.get('workOrders', id).status, 'in_progress');
  assert.ok(f.repo.all('audit').some((a) => a.entityId === id && a.summary.key === 'audit.wo.approvalDone'));
});

test('schedule: planned start ≤ due; due change needs a reason; dispatchers only', async () => {
  const f = await fixture();
  const id = create(f).result.id;
  const wo = f.repo.get('workOrders', id);
  assert.equal(f.d.dispatch('wo.schedule', { woId: id, plannedStart: '2026-12-05', dueDate: wo.dueDate }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('wo.schedule', { woId: id, plannedStart: '2026-12-30', dueDate: wo.dueDate }, f.admin).error, 'start_after_due');
  assert.ok(f.d.dispatch('wo.schedule', { woId: id, plannedStart: '2026-12-05', dueDate: wo.dueDate }, f.admin).ok);
  assert.equal(f.d.dispatch('wo.schedule', { woId: id, plannedStart: '2026-12-05', dueDate: '2026-12-20' }, f.admin).error, 'reason_required');
  assert.ok(f.d.dispatch('wo.schedule', { woId: id, plannedStart: '2026-12-05', dueDate: '2026-12-20', reason: 'Crane only next week' }, f.admin).ok);
  assert.deepEqual([f.repo.get('workOrders', id).plannedStart, f.repo.get('workOrders', id).dueDate], ['2026-12-05', '2026-12-20']);
});

test('fault category comes from the problem code', async () => {
  const f = await fixture();
  const id = create(f, f.emp, { problemCode: 'P08' }).result.id;
  assert.equal(faultCategory(f.repo, f.repo.get('workOrders', id)), 'communication');
  assert.equal(faultCategory(f.repo, f.repo.get('workOrders', create(f).result.id)), null);
});

test('migration v9: on_hold → waiting_parts, categories, verifyWO for manager and coordinator', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const f = await fixture();
  const { repo } = f;
  const id = create(f).result.id;
  const w = repo.get('workOrders', id);
  const { requiredParts: _r, waitReason: _w, ...legacy } = w;
  repo.put('workOrders', { ...legacy, status: 'on_hold', holdReason: 'Fan on order' });
  for (const c of repo.where('failureCodes', (x) => x.kind === 'problem')) { const { category: _c, ...rest } = c; repo.put('failureCodes', rest); }
  const org = repo.all('orgs')[0];
  const roles = structuredClone(org.settings.roles);
  for (const r of Object.values(roles)) r.caps = r.caps.filter((c) => c !== 'verifyWO');
  repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  repo.put('meta', { id: 'schemaVersion', value: 8 });
  assert.deepEqual(migrate(repo), [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const m = repo.get('workOrders', id);
  assert.deepEqual([m.status, m.waitReason, m.requiredParts, 'holdReason' in m], ['waiting_parts', 'Fan on order', [], false]);
  assert.equal(repo.get('failureCodes', 'P08').category, 'communication');
  assert.ok(repo.all('orgs')[0].settings.roles.admin.caps.includes('verifyWO') && !('maintenance_coordinator' in repo.all('orgs')[0].settings.roles));
  assert.deepEqual(migrate(repo), []);
});
