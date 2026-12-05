import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import { historyOf, isEscalated, rulesOf } from '../../js/domain/reviews.js';
import { SYSTEM_ACTOR } from '../../js/domain/pm.js';

const NOTE = 'Replaced worn inverter fan; 30 min test run passed.';
async function doneWo(f, title = 'Fan') {
  const woId = f.d.dispatch('wo.create', { positionId: f.inv.id, title }, f.emp).result.id;
  readyToComplete(f, woId);
  const r = f.d.dispatch('wo.transition', { woId, to: 'completed', completionNote: NOTE }, f.emp);
  assert.ok(r.ok, r.error);
  return woId;
}
const reviews = (f, type) => f.repo.all('approvals').filter((a) => a.kind === 'review' && (!type || a.type === type));

test('rules decide which completed work orders get a review; completion is never blocked', async () => {
  const f = await fixture();
  const w1 = await doneWo(f, 'Small job');
  assert.equal(f.repo.get('workOrders', w1).status, 'completed');
  assert.equal(reviews(f).length, 0, 'default: only major expenses are reviewed and this one is below the threshold');
  assert.equal(f.d.dispatch('approval.setRules', { rules: { major_expense: { enabled: true, threshold: 1 }, wo_review: { enabled: true } } }, f.admin).ok, true);
  const w2 = await doneWo(f, 'Second job');
  assert.deepEqual(reviews(f).map((a) => a.type).sort(), ['major_expense', 'wo_review']);
  assert.equal(f.repo.get('workOrders', w2).status, 'completed');
  const exp = reviews(f, 'major_expense')[0];
  assert.ok(exp.payload.amount >= 1 && exp.payload.woId === w2 && exp.status === 'pending');
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'approval.requested'));
  assert.equal(reviews(f, 'wo_review').length, 1, 'one review per work order and type');
});

test('request, decide, comment: roles, reasons and history are kept', async () => {
  const f = await fixture();
  const viewer = f.repo.get('users', 'usr_v1');
  const w = await doneWo(f);
  assert.equal(f.d.dispatch('approval.requestReview', { type: 'wo_review', woId: w }, viewer).error, 'forbidden');
  assert.equal(f.d.dispatch('approval.requestReview', { type: 'wo_review', woId: w }, f.emp2).error, 'forbidden', 'another technician cannot ask about work that is not theirs');
  assert.equal(f.d.dispatch('approval.requestReview', { type: 'nope', woId: w }, f.emp).error, 'invalid_type');
  const r = f.d.dispatch('approval.requestReview', { type: 'wo_review', woId: w, note: 'Please check the labour hours' }, f.emp);
  assert.equal(r.ok, true);
  assert.equal(f.d.dispatch('approval.requestReview', { type: 'wo_review', woId: w }, f.emp).error, 'approval_pending');
  const id = r.result.id;
  assert.equal(f.d.dispatch('approval.decide', { approvalId: id, decision: 'approved' }, f.emp).error, 'forbidden', 'technicians never decide');
  assert.equal(f.d.dispatch('approval.comment', { approvalId: id, text: 'x' }, f.admin).error, 'message_required');
  assert.equal(f.d.dispatch('approval.comment', { approvalId: id, text: 'Hours look high' }, f.admin).ok, true);
  assert.equal(f.d.dispatch('approval.comment', { approvalId: id, text: 'Peek' }, f.emp2).error, 'not_found');
  assert.equal(f.d.dispatch('approval.decide', { approvalId: id, decision: 'rejected' }, f.admin).error, 'reason_required');
  assert.equal(f.d.dispatch('approval.decide', { approvalId: id, decision: 'rejected', note: 'Hours not justified' }, f.admin).ok, true);
  const a = f.repo.get('approvals', id);
  assert.deepEqual(historyOf(a).map((h) => h.action), ['requested', 'comment', 'rejected']);
  assert.equal(a.decisionNote, 'Hours not justified');
  assert.equal(f.repo.get('workOrders', w).status, 'completed', 'the original record is untouched by a review');
  assert.equal(f.d.dispatch('approval.decide', { approvalId: id, decision: 'approved' }, f.admin).error, 'approval_decided');
});

test('escalation: system only, once, after the configured days; rules validated and Owner only', async () => {
  const f = await fixture();
  const w = await doneWo(f);
  const id = f.d.dispatch('approval.requestReview', { type: 'wo_review', woId: w }, f.emp).result.id;
  const sys = SYSTEM_ACTOR(f.admin.orgId);
  assert.equal(f.d.dispatch('approval.escalate', {}, f.admin).error, 'forbidden');
  const base = f.d.dispatch('approval.escalate', {}, sys).result.escalated; // seed approvals that were already old
  assert.ok(!f.repo.get('approvals', id).escalatedAt, 'the new review is not late yet');
  const a = f.repo.get('approvals', id);
  f.repo.put('approvals', { ...a, requestedAt: '2026-11-20T08:00:00Z' });
  assert.equal(isEscalated(f.repo.get('approvals', id), '2026-12-03', rulesOf({})), true);
  assert.equal(f.d.dispatch('approval.escalate', {}, sys).result.escalated, 1);
  void base;
  assert.equal(f.d.dispatch('approval.escalate', {}, sys).result.escalated, 0, 'only once');
  assert.ok(historyOf(f.repo.get('approvals', id)).some((h) => h.action === 'escalated'));
  for (const bad of [undefined, { major_expense: { enabled: 'x', threshold: 1 } }, { major_expense: { enabled: true, threshold: -5 } }, { escalationDays: 0 }]) assert.ok(f.d.dispatch('approval.setRules', { rules: bad }, f.admin).error, JSON.stringify(bad));
  assert.equal(f.d.dispatch('approval.setRules', { rules: { escalationDays: 5 } }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('approval.setRules', { rules: { escalationDays: 5 } }, f.admin).ok, true);
  assert.equal(rulesOf(f.repo.all('orgs')[0].settings).escalationDays, 5);
});

test('equipment approvals still work and now keep a history', async () => {
  const f = await fixture();
  const p = { positionId: f.inv.id, modelId: 'mdl_hua100', serial: 'V45-0001', disposition: 'rma', reason: 'IGBT failure' };
  const req = f.d.dispatch('approval.request', { type: 'replace_equipment', payload: p, note: 'dead' }, f.emp);
  assert.ok(req.ok);
  assert.ok(f.d.dispatch('approval.decide', { approvalId: req.result.id, decision: 'approved', note: 'OK' }, f.admin).ok);
  assert.deepEqual(historyOf(f.repo.get('approvals', req.result.id)).map((h) => h.action), ['requested', 'approved']);
});
