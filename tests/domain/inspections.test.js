import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectionGaps, inspectionSummary } from '../../js/domain/inspections.js';
import { fixture } from './fixture.js';

const TPL = 'ist_inv_q';

async function newInspection(f) {
  const r = f.d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: f.emp.id, dueDate: '2026-12-10' }, f.admin);
  assert.equal(r.ok, true, r.error);
  return r.result.id;
}
// Answers every item: pass, except the first two which fail (with comments).
function fill(f, id) {
  const ins = f.repo.get('inspections', id);
  ins.items.forEach((it, i) => {
    const fail = i < 2;
    f.d.dispatch('inspection.answer', { inspectionId: id, itemId: it.id, result: fail ? 'fail' : 'pass', comment: fail ? 'Defect found during inspection.' : undefined }, f.emp);
  });
  return ins.items.slice(0, 2);
}

test('create: kind, permission and assignee checks; numbering; snapshot; notification', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const site = repo.all('positions').find((p) => p.kind === 'site');
  const base = repo.all('orgs')[0].counters.ins;
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: site.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: emp.id, dueDate: '2026-12-10' }, emp).error, 'forbidden');
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: 'usr_e4', dueDate: '2026-12-10' }, admin).error, 'invalid_assignee');
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: emp.id, dueDate: 'soon' }, admin).error, 'invalid_date');
  const ins = repo.get('inspections', await newInspection(f));
  assert.equal(ins.number, `INS-${String(base + 1).padStart(4, '0')}`);
  assert.equal(ins.items.length, repo.get('inspectionTemplates', TPL).items.length);
  assert.equal(ins.status, 'assigned');
  assert.ok(repo.all('notifications').some((n) => n.userId === emp.id && n.event === 'inspection.assigned'));
});

test('answers: assignee or admin only; first answer starts; submit needs answers and fail comments', async () => {
  const f = await fixture();
  const { d, emp, emp2, repo } = f;
  const id = await newInspection(f);
  const items = repo.get('inspections', id).items;
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'pass' }, emp2).error, 'not_assignee');
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'maybe' }, emp).error, 'invalid_result');
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'pass' }, emp).ok, true);
  assert.equal(repo.get('inspections', id).status, 'in_progress');
  assert.deepEqual(d.dispatch('inspection.submit', { inspectionId: id }, emp).details, ['unanswered']);
  for (const it of items) d.dispatch('inspection.answer', { inspectionId: id, itemId: it.id, result: 'pass' }, emp);
  d.dispatch('inspection.answer', { inspectionId: id, itemId: items[1].id, result: 'fail' }, emp);
  assert.deepEqual(inspectionGaps(repo.get('inspections', id)), ['fail_comment']);
  d.dispatch('inspection.answer', { inspectionId: id, itemId: items[1].id, comment: 'Seal cracked at the bottom gland.' }, emp);
  assert.deepEqual(inspectionSummary(repo.get('inspections', id)), { pass: items.length - 1, fail: 1, na: 0, answered: items.length, total: items.length });
  assert.equal(d.dispatch('inspection.submit', { inspectionId: id }, emp).ok, true);
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'na' }, emp).error, 'inspection_locked');
});

test('scenario 6 (propose_wo default): proposals become follow-up WOs; review dismisses the rest', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const id = await newInspection(f);
  const failed = fill(f, id);
  const s = d.dispatch('inspection.submit', { inspectionId: id }, emp);
  assert.deepEqual(s.result, { failed: 2, created: 0, proposed: 2 });
  assert.ok(repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'inspection.submitted'));
  assert.equal(d.dispatch('inspection.createWos', { inspectionId: id, itemIds: ['bogus'] }, admin).error, 'invalid_field');
  const r = d.dispatch('inspection.createWos', { inspectionId: id, itemIds: [failed[0].id] }, admin);
  const wo = repo.get('workOrders', r.result.ids[0]);
  assert.equal(wo.type, 'inspection_followup');
  assert.equal(wo.problemCode, failed[0].failProblemCode);
  assert.equal(wo.inspectionId, id);
  assert.equal(wo.title, failed[0].text);
  const ins = repo.get('inspections', id);
  assert.deepEqual(ins.proposals, [failed[1].id]);
  assert.deepEqual(ins.followUps, [{ itemId: failed[0].id, woId: wo.id }]);
  assert.equal(d.dispatch('inspection.review', { inspectionId: id }, emp).error, 'forbidden');
  assert.equal(d.dispatch('inspection.review', { inspectionId: id, note: 'Second item is cosmetic.' }, admin).ok, true);
  const done = repo.get('inspections', id);
  assert.equal(done.status, 'reviewed');
  assert.deepEqual(done.dismissed, [failed[1].id]);
  assert.deepEqual(done.proposals, []);
  assert.equal(d.dispatch('inspection.review', { inspectionId: id }, admin).error, 'invalid_transition');
});

test('failed rule auto_wo creates follow-ups on submit; none creates nothing', async () => {
  for (const [rule, expected] of [['auto_wo', 2], ['none', 0]]) {
    const f = await fixture({ settings: { failedInspectionRule: rule } });
    const id = await newInspection(f);
    fill(f, id);
    const before = f.repo.count('workOrders');
    const r = f.d.dispatch('inspection.submit', { inspectionId: id }, f.emp);
    assert.equal(r.result.created, expected, rule);
    assert.equal(f.repo.count('workOrders'), before + expected, rule);
    assert.equal(f.repo.get('inspections', id).proposals.length, 0, rule);
    assert.equal(f.repo.all('orgs')[0].counters.wo, f.repo.count('workOrders'), rule);
  }
});

test('templates: create, items with problem codes, remove; snapshot keeps old inspections intact', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  assert.equal(d.dispatch('insTemplate.create', { name: 'Tracker check', targetKind: 'mppt' }, admin).error, 'invalid_kind');
  assert.equal(d.dispatch('insTemplate.create', { name: 'Panel close-up', targetKind: 'module' }, admin).ok, true, 'panel-level inspections (decision 2)');
  assert.equal(d.dispatch('insTemplate.create', { name: 'Tracker check', targetKind: 'block' }, emp).error, 'forbidden');
  const t = d.dispatch('insTemplate.create', { name: 'Block thermography', targetKind: 'block' }, admin).result.id;
  const block = repo.all('positions').find((p) => p.kind === 'block');
  assert.equal(d.dispatch('inspection.create', { templateId: t, positionId: block.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).error, 'template_empty');
  assert.equal(d.dispatch('insTemplate.addItem', { templateId: t, text: 'No hot spots on thermal image', failProblemCode: 'C01' }, admin).error, 'invalid_code');
  const item = d.dispatch('insTemplate.addItem', { templateId: t, text: 'No hot spots on thermal image', ref: 'IEC TS 62446-3', failProblemCode: 'P10' }, admin).result.id;
  const insId = d.dispatch('inspection.create', { templateId: t, positionId: block.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).result.id;
  assert.equal(d.dispatch('insTemplate.removeItem', { templateId: t, itemId: item }, admin).ok, true);
  assert.equal(repo.get('inspectionTemplates', t).items.length, 0);
  assert.equal(repo.get('inspections', insId).items.length, 1);
});
