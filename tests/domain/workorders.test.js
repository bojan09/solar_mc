import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import { roles } from './fixture.js';
import { woCost, completionGaps } from '../../js/domain/workorders.js';
import { partQty } from '../../js/domain/inventory.js';
import * as H from '../../js/domain/hierarchy.js';

const NOTE = 'Replaced worn inverter fan; ran 30 min test, temperatures normal.';
const create = (f, actor, extra = {}) => f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan noise', description: 'Loud fan', ...extra }, actor);

test('create: numbering, suggested priority, due date, equipment link, audit, notifications', async () => {
  const f = await fixture();
  const base = f.repo.all('orgs')[0].counters?.wo || 0;
  const num = (k) => `WO-${String(base + k).padStart(6, '0')}`;
  const r = create(f, f.emp);
  assert.equal(r.ok, true);
  const wo = f.repo.get('workOrders', r.result.id);
  assert.equal(wo.number, num(1));
  assert.equal(wo.status, 'open');
  assert.equal(wo.priority, 'medium');
  assert.equal(wo.suggestedPriority, 'medium');
  assert.equal(wo.dueDate, '2026-12-10');
  assert.equal(wo.equipmentId, H.currentEquipment(f.repo, f.inv.id).id);
  assert.equal(wo.siteId, H.siteOf(f.repo, f.inv.id).id);
  assert.equal(wo.reportedBy, 'usr_e1');
  assert.ok(f.repo.all('audit').some((a) => a.action === 'wo.create' && a.entityId === wo.id));
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'wo.created'));
  assert.equal(create(f, f.emp).result.number, num(2));
});

test('create: priority override needs a reason; bad code rejected', async () => {
  const f = await fixture();
  assert.equal(create(f, f.emp, { priority: 'critical' }).error, 'priority_reason_required');
  const r = create(f, f.emp, { priority: 'critical', priorityOverrideReason: 'Whole block down' });
  assert.equal(f.repo.get('workOrders', r.result.id).priorityOverrideReason, 'Whole block down');
  assert.equal(create(f, f.emp, { problemCode: 'C01' }).error, 'invalid_code');
  assert.equal(create(f, f.emp, { title: 'x' }).error, 'title_required');
});

test('create: markNotWorking sets equipment status with its own audit', async () => {
  const f = await fixture();
  const r = create(f, f.emp, { markNotWorking: true });
  const eq = H.currentEquipment(f.repo, f.inv.id);
  assert.equal(eq.status, 'not_working');
  assert.ok(f.repo.all('audit').some((a) => a.action === 'equipment.setStatus' && a.entityId === eq.id && a.reason === r.result.number));
});

test('assign: employee forbidden by default, admin assigns and assignee is notified', async () => {
  const f = await fixture();
  assert.equal(create(f, f.emp, { assigneeId: f.emp2.id }).error, 'forbidden');
  const id = create(f, f.emp).result.id;
  assert.equal(f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp2.id }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp2.id }, f.admin).ok, true);
  const wo = f.repo.get('workOrders', id);
  assert.equal(wo.status, 'assigned');
  assert.equal(wo.assigneeId, 'usr_e2');
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_e2' && n.event === 'wo.assigned'));
});

test('start requires assignee and complete permit (when required)', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).error, 'invalid_transition');
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp.id }, f.admin);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).error, 'needs_accept');
  assert.equal(f.d.dispatch('wo.accept', { woId: id }, f.emp2).error, 'not_assignee');
  assert.equal(f.d.dispatch('wo.accept', { woId: id }, f.emp).ok, true);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).error, 'permit_incomplete');
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) f.d.dispatch('wo.permit', { woId: id, item, done: true }, f.emp);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).ok, true);
  assert.ok(f.repo.get('workOrders', id).startedAt);

  const g = await fixture({ settings: { requirePermit: false } });
  const id2 = create(g, g.emp).result.id;
  g.d.dispatch('wo.assign', { woId: id2, assigneeId: g.emp.id }, g.admin);
  g.d.dispatch('wo.accept', { woId: id2 }, g.emp);
  assert.equal(g.d.dispatch('wo.transition', { woId: id2, to: 'in_progress' }, g.emp).ok, true);
});

test('complete: reports gaps, then completes and restores equipment status', async () => {
  const f = await fixture();
  const id = create(f, f.emp, { markNotWorking: true }).result.id;
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp.id }, f.admin);
  f.d.dispatch('wo.accept', { woId: id }, f.emp);
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) f.d.dispatch('wo.permit', { woId: id, item, done: true }, f.emp);
  f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp);
  const bad = f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: 'short' }, f.emp);
  assert.equal(bad.error, 'wo_incomplete');
  assert.deepEqual(bad.details, ['codes', 'findings', 'labour', 'note']);
  f.d.dispatch('wo.update', { woId: id, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn.' } }, f.emp);
  f.d.dispatch('wo.addLabour', { woId: id, userId: f.emp.id, hours: 2 }, f.emp);
  assert.deepEqual(completionGaps(f.repo, f.repo.get('workOrders', id), NOTE), []);
  const ok = f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE, restoreOperational: true }, f.emp);
  assert.equal(ok.ok, true);
  const wo = f.repo.get('workOrders', id);
  assert.equal(wo.status, 'completed');
  assert.equal(wo.completionNote, NOTE);
  assert.ok(wo.completedAt);
  assert.equal(H.currentEquipment(f.repo, f.inv.id).status, 'operational');
});

test('completed WO is locked except for comments', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  readyToComplete(f, id);
  f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE }, f.emp);
  assert.equal(f.d.dispatch('wo.update', { woId: id, changes: { findings: 'x' } }, f.emp).error, 'wo_locked');
  assert.equal(f.d.dispatch('wo.addLabour', { woId: id, userId: f.emp.id, hours: 1 }, f.emp).error, 'wo_locked');
  assert.equal(f.d.dispatch('wo.comment', { woId: id, text: 'Follow-up photo next visit' }, f.emp).ok, true);
  assert.equal(f.repo.get('workOrders', id).comments.length, 1);
});

test('paused / waiting for parts need a reason; resume; cancel is admin-only with reason', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  readyToComplete(f, id);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'paused' }, f.emp).error, 'reason_required');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'paused', reason: 'Storm' }, f.emp).ok, true);
  assert.equal(f.repo.get('workOrders', id).waitReason, 'Storm');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).ok, true);
  assert.equal(f.repo.get('workOrders', id).waitReason, null);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'waiting_parts', reason: 'Fan', partId: 'part_test_fan' }, f.emp).ok, true);
  assert.equal(f.repo.get('workOrders', id).waitPartId, 'part_test_fan');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'waiting_approval' }, f.admin).error, 'invalid_transition');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).ok, true);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'cancelled', reason: 'dup' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'cancelled', reason: 'Duplicate' }, f.admin).ok, true);
  assert.equal(f.repo.get('workOrders', id).cancelReason, 'Duplicate');
});

test('issuing parts decreases stock, adds cost, flags low stock, blocks overdraw', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  const r = f.d.dispatch('wo.issuePart', { woId: id, partId: 'part_test_fan', qty: 1 }, f.emp);
  assert.equal(r.ok, true);
  assert.equal(partQty(f.repo, 'part_test_fan'), 2);
  assert.equal(r.result.lowStock, true);
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'stock.low' && n.userId === 'usr_admin'));
  assert.equal(f.d.dispatch('wo.issuePart', { woId: id, partId: 'part_test_fan', qty: 5 }, f.emp).error, 'insufficient_stock');
  assert.equal(f.d.dispatch('wo.issuePart', { woId: id, partId: 'part_test_fan', qty: 0 }, f.emp).error, 'invalid_qty');
  f.d.dispatch('wo.addLabour', { woId: id, userId: f.emp.id, hours: 1.5 }, f.emp);
  f.d.dispatch('wo.addExternal', { woId: id, description: 'Crane rental', vendor: 'Kran DOO', amount: 9000 }, f.emp);
  assert.deepEqual(woCost(f.repo, id), { labour: 1800, part: 4500, external: 9000, replacement: 0, warranty_credit: 0, total: 15300 });
});

test('attachments: image data only, permission respected', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  assert.equal(f.d.dispatch('wo.attach', { woId: id, name: 'x.txt', dataUrl: 'data:text/plain;base64,AA==' }, f.emp).error, 'invalid_file');
  assert.equal(f.d.dispatch('wo.attach', { woId: id, name: 'p.jpg', dataUrl: 'data:image/jpeg;base64,AA==' }, f.emp).ok, true);
  const g = await fixture({ settings: { roles: roles({ technician: { remove: ['woAttachments'] } }) } });
  const id2 = create(g, g.emp).result.id;
  assert.equal(g.d.dispatch('wo.attach', { woId: id2, name: 'p.jpg', dataUrl: 'data:image/jpeg;base64,AA==' }, g.emp).error, 'forbidden');
});
