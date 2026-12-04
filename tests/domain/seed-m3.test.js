import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed } from '../../js/seed/generate.js';
import { createRepo } from '../../js/store/repo.js';
import { OCC_OPEN, isOccOverdue, isOccDueSoon, pmCompliance, SYSTEM_ACTOR } from '../../js/domain/pm.js';
import { inspectionGaps, failedItems } from '../../js/domain/inspections.js';
import { completionGaps } from '../../js/domain/workorders.js';
import { fixture } from './fixture.js';

const TODAY = '2026-12-03';
const { collections: C } = generateSeed();
const repo = createRepo();
for (const [c, rows] of Object.entries(C)) await repo.bulkPut(c, rows);

test('PM programme: 3 historic + 8 V2.8 plans; one open occurrence per schedule; occurrences and WOs linked both ways', () => {
  assert.equal(C.pmTemplates.length, 11);
  assert.equal(C.pmSchedules.filter((s) => ['pmt_site_walk', 'pmt_clean', 'pmt_inv_annual'].includes(s.templateId)).length, 94 + 10);
  for (const s of C.pmSchedules) assert.equal(C.pmOccurrences.filter((o) => o.scheduleId === s.id && OCC_OPEN.includes(o.status)).length, 1, s.id);
  for (const o of C.pmOccurrences.filter((x) => x.workOrderId)) {
    const w = repo.get('workOrders', o.workOrderId);
    assert.equal(w.pmOccurrenceId, o.id);
    assert.equal(w.type, 'preventive');
    assert.equal(w.dueDate, o.dueDate);
    if (o.status === 'done') assert.ok(['completed', 'closed'].includes(w.status));
    if (o.status === 'skipped') assert.equal(w.status, 'cancelled');
  }
  const st = new Set(C.pmOccurrences.map((o) => o.status));
  for (const s of ['done', 'skipped', 'upcoming', 'wo_created']) assert.ok(st.has(s), s);
  assert.ok(C.pmOccurrences.some((o) => isOccOverdue(o, TODAY)), 'some PM overdue');
  assert.ok(C.pmOccurrences.some((o) => isOccDueSoon(o, TODAY, 7)), 'some PM due soon');
  assert.ok(C.pmSchedules.some((s) => s.assigneeId) && C.pmSchedules.some((s) => !s.assigneeId), 'both assigned and unassigned schedules');
});

test('WO numbers unique, chronological and gapless; audit params and stock references follow', () => {
  const sorted = [...C.workOrders].sort((a, b) => a.reportedAt.localeCompare(b.reportedAt) || a.id.localeCompare(b.id));
  sorted.forEach((w, i) => assert.equal(w.number, `WO-${String(i + 1).padStart(6, '0')}`));
  assert.equal(repo.all('orgs')[0].counters.wo, C.workOrders.length);
  for (const a of C.audit.filter((x) => x.entityType === 'workOrder' && x.summary?.params?.number)) assert.equal(a.summary.params.number, repo.get('workOrders', a.entityId).number);
  for (const m of C.stockMovements.filter((x) => x.workOrderId)) assert.equal(m.reason, repo.get('workOrders', m.workOrderId).number);
});

test('volume close to spec (~250 WOs) with a realistic preventive share; completed WOs satisfy their guards', () => {
  assert.ok(C.workOrders.length >= 220 && C.workOrders.length <= 300, String(C.workOrders.length));
  assert.ok(C.workOrders.filter((w) => w.type === 'preventive').length >= 100);
  for (const w of C.workOrders.filter((x) => ['completed', 'closed'].includes(x.status))) assert.deepEqual(completionGaps(repo, w), [], w.number);
});

test('inspections: 3 templates, 30 reviewed, open states present, every historic failure has a completed follow-up', () => {
  assert.equal(C.inspectionTemplates.length, 3);
  assert.equal(C.inspections.filter((i) => i.status === 'reviewed').length, 30);
  for (const s of ['assigned', 'in_progress', 'submitted']) assert.ok(C.inspections.some((i) => i.status === s), s);
  assert.equal(repo.all('orgs')[0].counters.ins, C.inspections.length);
  let failures = 0;
  for (const ins of C.inspections) {
    if (['submitted', 'reviewed'].includes(ins.status)) assert.deepEqual(inspectionGaps(ins), [], ins.number);
    if (ins.status !== 'reviewed') continue;
    for (const it of failedItems(ins)) {
      failures++;
      const link = ins.followUps.find((f) => f.itemId === it.id);
      const wo = repo.get('workOrders', link.woId);
      assert.equal(wo.type, 'inspection_followup');
      assert.equal(wo.problemCode, it.failProblemCode);
      assert.ok(['completed', 'closed'].includes(wo.status));
      assert.equal(wo.inspectionId, ins.id);
    }
  }
  assert.ok(failures >= 4, String(failures));
  assert.equal(C.inspections.find((i) => i.status === 'submitted').proposals.length, 2);
  const nums = C.inspections.map((i) => i.number);
  assert.equal(new Set(nums).size, nums.length);
});

test('seed is consistent with the evaluator; PM compliance over 12 months is realistic', async () => {
  const f = await fixture();
  assert.equal(f.d.dispatch('pm.evaluate', {}, SYSTEM_ACTOR(f.admin.orgId)).noop, true);
  const r = pmCompliance(f.repo, '2025-12-03', TODAY, 7);
  assert.ok(r.due >= 50 && r.rate >= 0.8 && r.rate <= 0.98, JSON.stringify(r));
});
