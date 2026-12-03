import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed } from '../../js/seed/generate.js';
import { createRepo } from '../../js/store/repo.js';
import { lineOpen, poReceivedValue, PO_STATUSES } from '../../js/domain/purchasing.js';

const { collections: C } = generateSeed();
const repo = createRepo();
for (const [c, rows] of Object.entries(C)) await repo.bulkPut(c, rows);

test('eight POs covering every status; counter matches', () => {
  assert.equal(C.purchaseOrders.length, 8);
  assert.deepEqual([...new Set(C.purchaseOrders.map((p) => p.status))].sort(), [...PO_STATUSES].sort());
  assert.equal(repo.all('orgs')[0].counters.po, 8);
});

test('receipts never exceed ordered; received POs complete; drafts have no order date', () => {
  for (const po of C.purchaseOrders) {
    for (const l of po.lines) assert.ok(l.receivedQty <= l.qty, po.number);
    if (po.status === 'received') assert.ok(po.lines.every((l) => lineOpen(l) === 0), po.number);
    if (po.status === 'partially_received') assert.ok(po.lines.some((l) => l.receivedQty > 0) && po.lines.some((l) => lineOpen(l) > 0), po.number);
    if (po.status === 'draft') assert.equal(po.orderDate, null);
    assert.ok(repo.get('suppliers', po.supplierId), po.number);
  }
});

test('stock movements and purchase spend match received quantities', () => {
  for (const po of C.purchaseOrders) {
    for (const l of po.lines) {
      const moved = C.stockMovements.filter((m) => m.purchaseOrderId === po.id && m.partId === l.partId).reduce((s, m) => s + m.qty, 0);
      assert.equal(moved, l.receivedQty, `${po.number} ${l.partId}`);
    }
    const spend = C.costLines.filter((c) => c.purchaseOrderId === po.id).reduce((s, c) => s + c.amount, 0);
    assert.equal(spend, poReceivedValue(po), po.number);
    assert.ok(C.costLines.filter((c) => c.purchaseOrderId === po.id).every((c) => c.kind === 'purchase' && c.workOrderId === null));
  }
});
