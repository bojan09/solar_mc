import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { roles } from './fixture.js';
import { partQty } from '../../js/domain/inventory.js';
import { onOrderQty, reorderQty, poTotal, lineOpen } from '../../js/domain/purchasing.js';

const PART = 'part_hua_fan_01';
const newPart = { partNumber: 'TEST-NEW-1', name: 'Test relay', category: 'switchgear', manufacturer: 'ABB', unitCost: 1500, minQty: 2, supplierId: 'sup_elek', location: 'SK-Z1', leadTimeDays: 3, criticality: 'B' };

test('employees are read-only for inventory and purchasing by default', async () => {
  const f = await fixture();
  assert.equal(f.d.dispatch('stock.adjust', { partId: PART, delta: -1, reason: 'count' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('part.create', newPart, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('po.create', { supplierId: 'sup_sts' }, f.emp).error, 'forbidden');
  const g = await fixture({ settings: { roles: roles({ technician: { add: ['manageInventory', 'managePOs'] } }) } });
  assert.equal(g.d.dispatch('stock.adjust', { partId: PART, delta: -1, reason: 'count' }, g.emp).ok, true);
  assert.equal(g.d.dispatch('po.create', { supplierId: 'sup_sts' }, g.emp).ok, true);
});

test('part create/update validate and audit', async () => {
  const f = await fixture();
  const r = f.d.dispatch('part.create', newPart, f.admin);
  assert.equal(r.ok, true);
  assert.equal(partQty(f.repo, r.result.id), 0);
  assert.equal(f.d.dispatch('part.create', { ...newPart, partNumber: 'hua-fan-01' }, f.admin).error, 'part_number_taken');
  assert.equal(f.d.dispatch('part.create', { ...newPart, partNumber: 'X2', minQty: -1 }, f.admin).error, 'invalid_qty');
  assert.equal(f.d.dispatch('part.update', { partId: r.result.id, changes: { qty: 5 } }, f.admin).error, 'invalid_field');
  assert.equal(f.d.dispatch('part.update', { partId: r.result.id, changes: { minQty: 4, location: 'SK-Z2' } }, f.admin).ok, true);
  assert.equal(f.repo.get('parts', r.result.id).minQty, 4);
  assert.ok(f.repo.all('audit').some((a) => a.action === 'part.update' && a.entityId === r.result.id));
});

test('manual receive and adjust keep the ledger consistent; low stock notifies', async () => {
  const f = await fixture();
  const q0 = partQty(f.repo, PART);
  assert.equal(f.d.dispatch('stock.receive', { partId: PART, qty: 2, reason: 'Returned from site' }, f.admin).ok, true);
  assert.equal(partQty(f.repo, PART), q0 + 2);
  assert.equal(f.d.dispatch('stock.adjust', { partId: PART, delta: -(q0 + 3), reason: 'count' }, f.admin).error, 'insufficient_stock');
  assert.equal(f.d.dispatch('stock.adjust', { partId: PART, delta: 0, reason: 'x' }, f.admin).error, 'invalid_qty');
  assert.equal(f.d.dispatch('stock.adjust', { partId: PART, delta: -1, reason: ' ' }, f.admin).error, 'reason_required');
  // Two fans sit in the SK01 store (seed transfer); the count corrects central and the store.
  assert.ok(f.d.dispatch('stock.adjust', { partId: PART, delta: -partQty(f.repo, PART, 'wh_main'), reason: 'Annual count' }, f.admin).ok);
  const r = f.d.dispatch('stock.adjust', { partId: PART, delta: -1, warehouseId: 'wh_sk01', reason: 'Annual count' }, f.admin);
  assert.equal(r.ok, true);
  assert.equal(partQty(f.repo, PART), 1);
  assert.equal(r.result.lowStock, true);
  assert.ok(f.repo.where('stockMovements', (m) => m.partId === PART && m.kind === 'adjust').length === 2);
  assert.equal(f.repo.where('costLines', (c) => c.partId === PART && c.kind === 'purchase' && !c.purchaseOrderId).length, 0, 'manual receipt books no spend');
});

test('PO lifecycle: draft → lines → ordered → partial → received; stock and spend follow', async () => {
  const f = await fixture();
  const c = f.d.dispatch('po.create', { supplierId: 'sup_sts', expectedDate: '2026-12-20' }, f.admin);
  const id = c.result.id;
  assert.match(c.result.number, /^PO-\d{4}$/);
  assert.equal(f.d.dispatch('po.order', { poId: id }, f.admin).error, 'po_empty');
  assert.equal(f.d.dispatch('po.update', { poId: id, changes: { lines: [{ partId: PART, qty: 2, unitPrice: 4800 }, { partId: PART, qty: 1, unitPrice: 1 }] } }, f.admin).error, 'duplicate_line');
  assert.equal(f.d.dispatch('po.update', { poId: id, changes: { lines: [{ partId: PART, qty: 4, unitPrice: 4800 }, { partId: 'part_mod_ja550', qty: 10, unitPrice: 6800 }] } }, f.admin).ok, true);
  assert.equal(poTotal(f.repo.get('purchaseOrders', id)), 4 * 4800 + 10 * 6800);
  assert.equal(f.d.dispatch('po.receive', { poId: id, lines: [{ partId: PART, qty: 1 }] }, f.admin).error, 'invalid_transition');
  assert.equal(f.d.dispatch('po.order', { poId: id }, f.admin).ok, true);
  assert.equal(f.repo.get('purchaseOrders', id).orderDate, '2026-12-03');
  assert.equal(f.d.dispatch('po.update', { poId: id, changes: { notes: 'x' } }, f.admin).error, 'po_locked');
  assert.equal(onOrderQty(f.repo, PART), 4);
  const q0 = partQty(f.repo, PART);
  assert.equal(f.d.dispatch('po.receive', { poId: id, lines: [{ partId: PART, qty: 5 }] }, f.admin).error, 'over_receipt');
  assert.equal(f.d.dispatch('po.receive', { poId: id, lines: [{ partId: PART, qty: 0 }] }, f.admin).error, 'nothing_to_receive');
  assert.equal(f.d.dispatch('po.receive', { poId: id, lines: [{ partId: PART, qty: 3 }] }, f.admin).result.status, 'partially_received');
  assert.equal(partQty(f.repo, PART), q0 + 3);
  assert.equal(onOrderQty(f.repo, PART), 1);
  const r = f.d.dispatch('po.receive', { poId: id, lines: [{ partId: PART, qty: 1 }, { partId: 'part_mod_ja550', qty: 10 }] }, f.admin);
  assert.equal(r.result.status, 'received');
  const po = f.repo.get('purchaseOrders', id);
  assert.ok(po.lines.every((l) => lineOpen(l) === 0));
  assert.equal(po.receipts.length, 2);
  const spend = f.repo.where('costLines', (l) => l.purchaseOrderId === id).reduce((s, l) => s + l.amount, 0);
  assert.equal(spend, poTotal(po));
  assert.equal(f.d.dispatch('po.cancel', { poId: id, reason: 'x' }, f.admin).error, 'invalid_transition');
});

test('cancel needs a reason; a cancelled PO cannot be received', async () => {
  const f = await fixture();
  const id = f.d.dispatch('po.create', { supplierId: 'sup_elek', lines: [{ partId: 'part_cbl_dc_4', qty: 100, unitPrice: 70 }] }, f.admin).result.id;
  f.d.dispatch('po.order', { poId: id }, f.admin);
  assert.equal(f.d.dispatch('po.cancel', { poId: id }, f.admin).error, 'reason_required');
  assert.equal(f.d.dispatch('po.cancel', { poId: id, reason: 'Supplier out of stock' }, f.admin).ok, true);
  assert.equal(f.d.dispatch('po.receive', { poId: id, lines: [{ partId: 'part_cbl_dc_4', qty: 1 }] }, f.admin).error, 'invalid_transition');
});

test('draft POs from low stock: grouped by supplier, suggested quantities, no duplicates', async () => {
  const f = await fixture();
  const low = f.repo.all('parts').filter((p) => p.supplierId && partQty(f.repo, p.id) <= p.minQty);
  assert.ok(low.length >= 3);
  const expected = Object.fromEntries(low.map((p) => [p.id, reorderQty(f.repo, p)]));
  const r = f.d.dispatch('po.fromLowStock', {}, f.admin);
  assert.equal(r.ok, true);
  const drafts = r.result.ids.map((id) => f.repo.get('purchaseOrders', id));
  assert.equal(new Set(drafts.map((p) => p.supplierId)).size, drafts.length);
  for (const po of drafts) {
    assert.equal(po.status, 'draft');
    for (const l of po.lines) {
      assert.equal(l.qty, expected[l.partId]);
      assert.equal(f.repo.get('parts', l.partId).supplierId, po.supplierId);
    }
  }
  assert.equal(f.d.dispatch('po.fromLowStock', {}, f.admin).error, 'nothing_to_order');
});

test('supplier create/update validates email', async () => {
  const f = await fixture();
  assert.equal(f.d.dispatch('supplier.create', { name: 'X', email: 'nope' }, f.admin).error, 'invalid_email');
  const r = f.d.dispatch('supplier.create', { name: 'Kabel Plus DOO', email: 'info@kabelplus.example', phone: '+389 2 111' }, f.admin);
  assert.equal(r.ok, true);
  assert.equal(f.d.dispatch('supplier.update', { supplierId: r.result.id, changes: { name: '' } }, f.admin).error, 'name_required');
  assert.equal(f.d.dispatch('supplier.update', { supplierId: r.result.id, changes: { contact: 'Ana' } }, f.admin).ok, true);
});
