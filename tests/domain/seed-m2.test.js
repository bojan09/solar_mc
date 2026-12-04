import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed } from '../../js/seed/generate.js';
import { createRepo } from '../../js/store/repo.js';
import { completionGaps, ACTIVE, woCost } from '../../js/domain/workorders.js';
import { partQty } from '../../js/domain/inventory.js';
import { PARTS, partId } from '../../js/seed/catalog.js';
import { APPROVAL_TYPES } from '../../js/domain/actions/approvals.js';
import * as H from '../../js/domain/hierarchy.js';

const { collections: C } = generateSeed();
const repo = createRepo();
for (const [c, rows] of Object.entries(C)) await repo.bulkPut(c, rows);

test('history volume and numbering', () => {
  const done = C.workOrders.filter((w) => ['completed', 'closed'].includes(w.status) && w.type === 'corrective');
  assert.ok(done.length >= 70 && done.length <= 160, String(done.length));
  const nums = C.workOrders.map((w) => w.number);
  assert.equal(new Set(nums).size, nums.length);
  assert.equal(repo.all('orgs')[0].counters.wo, C.workOrders.length);
  for (const w of C.workOrders) assert.ok(repo.get('positions', w.positionId), w.number);
});

test('every completed WO satisfies completion guards and has costs', () => {
  for (const w of C.workOrders.filter((x) => ['completed', 'closed'].includes(x.status))) {
    assert.deepEqual(completionGaps(repo, w), [], w.number);
    assert.ok(woCost(repo, w.id).labour > 0, w.number);
    assert.ok(w.completedAt > w.reportedAt, w.number);
  }
});

test('stock ledger never negative and ends at catalog targets; some parts low', () => {
  for (const [pn, , , , , , target] of PARTS) {
    const moves = C.stockMovements.filter((m) => m.partId === partId(pn)).sort((a, b) => a.at.localeCompare(b.at));
    let q = 0;
    for (const m of moves) { q += m.qty; assert.ok(q >= 0, pn); }
    assert.equal(partQty(repo, partId(pn)), target, pn);
  }
  assert.ok(C.parts.filter((p) => partQty(repo, p.id) <= p.minQty).length >= 3);
});

test('each non-operational inverter has exactly one active corrective WO; none elsewhere', () => {
  // Corrective work only; planned (preventive) WOs are covered by seed-m3.
  const active = C.workOrders.filter((w) => ACTIVE.includes(w.status) && w.type !== 'preventive');
  for (const p of C.positions.filter((x) => x.kind === 'inverter')) {
    const st = H.currentEquipment(repo, p.id).status;
    const n = active.filter((w) => w.positionId === p.id).length;
    assert.equal(n, ['not_working', 'in_maintenance'].includes(st) ? 1 : 0, p.code);
  }
  const statuses = new Set(active.map((w) => w.status));
  for (const s of ['open', 'assigned', 'accepted', 'in_progress', 'waiting_parts']) assert.ok(statuses.has(s), s);
});

test('three replacements with linked units and claims; one credited', () => {
  const replaced = C.equipment.filter((e) => e.replacedById);
  assert.equal(replaced.length, 3);
  for (const old of replaced) {
    const unit = repo.get('equipment', old.replacedById);
    assert.equal(unit.replacesId, old.id);
    assert.equal(H.currentPosition(repo, old.id), null);
    assert.ok(H.currentPosition(repo, unit.id));
  }
  assert.equal(C.warrantyClaims.length, 3);
  const credited = C.warrantyClaims.filter((c) => c.status === 'credited');
  assert.equal(credited.length, 1);
  assert.ok(C.costLines.some((l) => l.kind === 'warranty_credit' && l.amount < 0 && l.warrantyClaimId === credited[0].id));
});

test('exactly one empty module position and two valid pending approvals', () => {
  const empty = C.positions.filter((p) => (p.kind === 'module' || p.kind === 'inverter') && !H.currentEquipment(repo, p.id));
  assert.equal(empty.length, 1);
  const pending = C.approvals.filter((a) => a.status === 'pending');
  assert.equal(pending.length, 2);
  const ctx = { repo, settings: repo.all('orgs')[0].settings, today: '2026-12-03' };
  for (const a of pending) assert.equal(APPROVAL_TYPES[a.type].validate(ctx, a.payload), null, a.type);
});
