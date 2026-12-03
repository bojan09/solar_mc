# M4 Part 1 — Domain and seed (Tasks 1–3)

### Task 1: Purchasing domain helpers

**File:** `js/domain/purchasing.js`

```js
import { partQty } from './inventory.js';

export const PO_STATUSES = ['draft', 'ordered', 'partially_received', 'received', 'cancelled'];
export const OPEN_PO = ['draft', 'ordered', 'partially_received'];
export const INBOUND_PO = ['ordered', 'partially_received'];

export const lineOpen = (l) => Math.max(0, l.qty - (l.receivedQty || 0));
export const poTotal = (po) => po.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
export const poReceivedValue = (po) => po.lines.reduce((s, l) => s + (l.receivedQty || 0) * l.unitPrice, 0);
export const isPoOverdue = (po, today) => INBOUND_PO.includes(po.status) && !!po.expectedDate && po.expectedDate < today;

export function onOrderQty(repo, partId) {
  let q = 0;
  for (const po of repo.where('purchaseOrders', (p) => INBOUND_PO.includes(p.status))) {
    for (const l of po.lines) if (l.partId === partId) q += lineOpen(l);
  }
  return q;
}

export const onOpenPo = (repo, partId) => repo.where('purchaseOrders', (p) => OPEN_PO.includes(p.status)).some((po) => po.lines.some((l) => l.partId === partId && lineOpen(l) > 0));

export const reorderQty = (repo, part) => Math.max(1, part.minQty * 2 - partQty(repo, part.id) - onOrderQty(repo, part.id));

export const stockValue = (repo, part) => partQty(repo, part.id) * part.unitCost;
```

### Task 2: Inventory, supplier and purchase-order actions

**File:** `tests/domain/purchasing.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { partQty } from '../../js/domain/inventory.js';
import { onOrderQty, reorderQty, poTotal, lineOpen } from '../../js/domain/purchasing.js';

const PART = 'part_hua_fan_01';
const newPart = { partNumber: 'TEST-NEW-1', name: 'Test relay', category: 'switchgear', manufacturer: 'ABB', unitCost: 1500, minQty: 2, supplierId: 'sup_elek', location: 'SK-Z1', leadTimeDays: 3, criticality: 'B' };

test('employees are read-only for inventory and purchasing by default', async () => {
  const f = await fixture();
  assert.equal(f.d.dispatch('stock.adjust', { partId: PART, delta: -1, reason: 'count' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('part.create', newPart, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('po.create', { supplierId: 'sup_sts' }, f.emp).error, 'forbidden');
  const g = await fixture({ settings: { employeePerms: { manageInventory: true, managePOs: true, woAttachments: true } } });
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
  const r = f.d.dispatch('stock.adjust', { partId: PART, delta: -(q0 + 1), reason: 'Annual count' }, f.admin);
  assert.equal(r.ok, true);
  assert.equal(partQty(f.repo, PART), 1);
  assert.equal(r.result.lowStock, true);
  assert.ok(f.repo.where('stockMovements', (m) => m.partId === PART && m.kind === 'adjust').length === 1);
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
```

**File:** `js/domain/actions/inventory.js`

```js
import { partQty } from '../inventory.js';
import { admins } from './workorders.js';
import { OPEN_PO, INBOUND_PO, lineOpen, onOpenPo, reorderQty, poTotal } from '../purchasing.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const isInt = (v, min = 0) => Number.isInteger(Number(v)) && Number(v) >= min && String(v).trim() !== '';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Parts ----------
const PART_FIELDS = ['partNumber', 'name', 'category', 'manufacturer', 'description', 'unitCost', 'minQty', 'supplierId', 'location', 'leadTimeDays', 'criticality'];
const NUMERIC = ['unitCost', 'minQty', 'leadTimeDays'];

function validatePart(ctx, f, selfId) {
  if ('partNumber' in f) {
    const pn = String(f.partNumber || '').trim();
    if (!pn) return 'part_number_required';
    if (ctx.repo.all('parts').some((p) => p.id !== selfId && p.partNumber.toLowerCase() === pn.toLowerCase())) return 'part_number_taken';
  }
  if ('name' in f && !String(f.name || '').trim()) return 'name_required';
  if ('unitCost' in f && !(String(f.unitCost).trim() !== '' && Number(f.unitCost) >= 0)) return 'invalid_amount';
  for (const k of ['minQty', 'leadTimeDays']) if (k in f && !isInt(f[k])) return 'invalid_qty';
  if ('criticality' in f && !['A', 'B', 'C'].includes(f.criticality)) return 'invalid_field';
  if (f.supplierId && !ctx.repo.get('suppliers', f.supplierId)) return 'not_found';
  return null;
}
const normPart = (f) => Object.fromEntries(Object.entries(f).filter(([k]) => PART_FIELDS.includes(k))
  .map(([k, v]) => [k, NUMERIC.includes(k) ? Number(v) : typeof v === 'string' ? v.trim() : v])
  .map(([k, v]) => [k, k === 'supplierId' && !v ? null : v]));
const partAudit = (part, key, params = {}) => ({ entityType: 'part', entityId: part.id, summary: { key, params: { part: part.name, ...params } } });
const lowNotify = (ctx, part, after) => (after <= part.minQty
  ? admins(ctx.repo).map((u) => ({ userId: u.id, event: 'stock.low', title: { key: 'notify.lowStock', params: { part: part.name, qty: after } }, link: `#/parts/${part.id}` }))
  : []);

export const partCreate = {
  cap: 'manageInventory',
  validate(ctx, p) {
    if (!('partNumber' in p)) return 'part_number_required';
    if (!('name' in p)) return 'name_required';
    if (!('unitCost' in p)) return 'invalid_amount';
    if (!('minQty' in p)) return 'invalid_qty';
    return validatePart(ctx, p, null);
  },
  apply(ctx, p) {
    const f = normPart(p);
    const part = { id: ctx.newId('part'), category: 'other', manufacturer: '', description: '', supplierId: null, location: '', leadTimeDays: 7, criticality: 'C', ...f, ...meta(ctx) };
    return { writes: [{ collection: 'parts', record: part }], ...partAudit(part, 'audit.part.create', { pn: part.partNumber }), after: f, result: { id: part.id } };
  },
};

export const partUpdate = {
  cap: 'manageInventory',
  validate(ctx, { partId, changes = {} }) {
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    for (const k of Object.keys(changes)) if (!PART_FIELDS.includes(k)) return 'invalid_field';
    return validatePart(ctx, changes, partId);
  },
  apply(ctx, { partId, changes }) {
    const part = ctx.repo.get('parts', partId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(normPart(changes))) if ((part[k] ?? '') !== (v ?? '')) { before[k] = part[k] ?? null; after[k] = v; }
    return {
      noop: !Object.keys(after).length, writes: [{ collection: 'parts', record: stamp(ctx, { ...part, ...after }) }],
      ...partAudit(part, 'audit.part.update', { fields: Object.keys(after).join(', ') }), before, after,
    };
  },
};

const movement = (ctx, part, f) => ({ id: ctx.newId('mv'), partId: part.id, unitCost: part.unitCost, workOrderId: null, purchaseOrderId: null, at: ctx.now, ...f, ...meta(ctx) });

export const stockReceive = {
  cap: 'manageInventory',
  validate(ctx, { partId, qty, unitCost, reason }) {
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    if (!isInt(qty, 1)) return 'invalid_qty';
    if (unitCost !== undefined && unitCost !== '' && !(Number(unitCost) >= 0)) return 'invalid_amount';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { partId, qty, unitCost, reason }) {
    const part = ctx.repo.get('parts', partId);
    const q = Number(qty);
    const mv = movement(ctx, part, { kind: 'receive', qty: q, unitCost: unitCost !== undefined && unitCost !== '' ? Number(unitCost) : part.unitCost, reason: String(reason).trim() });
    return { writes: [{ collection: 'stockMovements', record: mv }], ...partAudit(part, 'audit.stock.receive', { qty: q }), after: { qty: partQty(ctx.repo, partId) + q }, reason: mv.reason };
  },
};

export const stockAdjust = {
  cap: 'manageInventory',
  validate(ctx, { partId, delta, reason }) {
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    const d = Number(delta);
    if (!Number.isInteger(d) || d === 0) return 'invalid_qty';
    if (partQty(ctx.repo, partId) + d < 0) return 'insufficient_stock';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { partId, delta, reason }) {
    const part = ctx.repo.get('parts', partId);
    const d = Number(delta);
    const after = partQty(ctx.repo, partId) + d;
    return {
      writes: [{ collection: 'stockMovements', record: movement(ctx, part, { kind: 'adjust', qty: d, reason: String(reason).trim() }) }],
      ...partAudit(part, 'audit.stock.adjust', { delta: d > 0 ? `+${d}` : String(d) }), before: { qty: after - d }, after: { qty: after },
      reason: String(reason).trim(), notify: d < 0 ? lowNotify(ctx, part, after) : [], result: { qtyAfter: after, lowStock: after <= part.minQty },
    };
  },
};

// ---------- Suppliers ----------
const SUP_FIELDS = ['name', 'contact', 'email', 'phone', 'address', 'notes'];
function validateSupplier(f) {
  for (const k of Object.keys(f)) if (!SUP_FIELDS.includes(k)) return 'invalid_field';
  if ('name' in f && !String(f.name || '').trim()) return 'name_required';
  if (f.email && !EMAIL.test(String(f.email).trim())) return 'invalid_email';
  return null;
}
const trimAll = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v ?? '').trim()]));

export const supplierCreate = {
  cap: 'managePOs',
  validate(ctx, p) { return 'name' in p ? validateSupplier(p) : 'name_required'; },
  apply(ctx, p) {
    const s = { id: ctx.newId('sup'), contact: '', email: '', phone: '', address: '', notes: '', ...trimAll(p), ...meta(ctx) };
    return { writes: [{ collection: 'suppliers', record: s }], entityType: 'supplier', entityId: s.id, summary: { key: 'audit.supplier.create', params: { name: s.name } }, result: { id: s.id } };
  },
};

export const supplierUpdate = {
  cap: 'managePOs',
  validate(ctx, { supplierId, changes = {} }) { return ctx.repo.get('suppliers', supplierId) ? validateSupplier(changes) : 'not_found'; },
  apply(ctx, { supplierId, changes }) {
    const s = ctx.repo.get('suppliers', supplierId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(trimAll(changes))) if ((s[k] ?? '') !== v) { before[k] = s[k] ?? ''; after[k] = v; }
    return {
      noop: !Object.keys(after).length, writes: [{ collection: 'suppliers', record: stamp(ctx, { ...s, ...after }) }],
      entityType: 'supplier', entityId: s.id, before, after, summary: { key: 'audit.supplier.update', params: { name: s.name, fields: Object.keys(after).join(', ') } },
    };
  },
};

// ---------- Purchase orders ----------
function validateLines(ctx, lines) {
  if (!Array.isArray(lines)) return 'invalid_field';
  const seen = new Set();
  for (const l of lines) {
    if (!ctx.repo.get('parts', l.partId)) return 'not_found';
    if (seen.has(l.partId)) return 'duplicate_line';
    seen.add(l.partId);
    if (!isInt(l.qty, 1)) return 'invalid_qty';
    if (!(String(l.unitPrice).trim() !== '' && Number(l.unitPrice) >= 0)) return 'invalid_amount';
  }
  return null;
}
const normLines = (lines, existing = []) => lines.map((l) => ({ partId: l.partId, qty: Number(l.qty), unitPrice: Number(l.unitPrice), receivedQty: existing.find((e) => e.partId === l.partId)?.receivedQty || 0 }));
const poAudit = (po, key, params = {}) => ({ entityType: 'purchaseOrder', entityId: po.id, summary: { key, params: { number: po.number, ...params } } });

function buildPo(ctx, { supplierId, expectedDate, lines = [], notes }) {
  const n = (ctx.org.counters?.po || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), po: n } };
  const po = {
    id: ctx.newId('po'), number: `PO-${String(n).padStart(4, '0')}`, supplierId, status: 'draft', orderDate: null,
    expectedDate: expectedDate || null, lines: normLines(lines), notes: String(notes || '').trim(), receipts: [], cancelReason: null, ...meta(ctx),
  };
  return po;
}

export const poCreate = {
  cap: 'managePOs',
  validate(ctx, { supplierId, expectedDate, lines = [] }) {
    if (!ctx.repo.get('suppliers', supplierId)) return 'not_found';
    if (expectedDate && !DATE.test(expectedDate)) return 'invalid_date';
    return validateLines(ctx, lines);
  },
  apply(ctx, p) {
    const po = buildPo(ctx, p);
    return {
      writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'purchaseOrders', record: po }],
      ...poAudit(po, 'audit.po.create', { supplier: ctx.repo.get('suppliers', po.supplierId).name }), result: { id: po.id, number: po.number },
    };
  },
};

const PO_EDITABLE = ['supplierId', 'expectedDate', 'notes', 'lines'];
export const poUpdate = {
  cap: 'managePOs',
  validate(ctx, { poId, changes = {} }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    if (!po) return 'not_found';
    if (po.status !== 'draft') return 'po_locked';
    for (const k of Object.keys(changes)) if (!PO_EDITABLE.includes(k)) return 'invalid_field';
    if ('supplierId' in changes && !ctx.repo.get('suppliers', changes.supplierId)) return 'not_found';
    if (changes.expectedDate && !DATE.test(changes.expectedDate)) return 'invalid_date';
    return 'lines' in changes ? validateLines(ctx, changes.lines) : null;
  },
  apply(ctx, { poId, changes }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    const next = { ...po, ...changes };
    if ('lines' in changes) next.lines = normLines(changes.lines, po.lines);
    if ('notes' in changes) next.notes = String(changes.notes || '').trim();
    if ('expectedDate' in changes) next.expectedDate = changes.expectedDate || null;
    return { writes: [{ collection: 'purchaseOrders', record: stamp(ctx, next) }], ...poAudit(po, 'audit.po.update', { fields: Object.keys(changes).join(', ') }) };
  },
};

export const poOrder = {
  cap: 'managePOs',
  validate(ctx, { poId }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    if (!po) return 'not_found';
    if (po.status !== 'draft') return 'invalid_transition';
    return po.lines.length ? null : 'po_empty';
  },
  apply(ctx, { poId }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    const next = stamp(ctx, { ...po, status: 'ordered', orderDate: ctx.today });
    return { writes: [{ collection: 'purchaseOrders', record: next }], ...poAudit(po, 'audit.po.order', { total: poTotal(po) }), before: { status: 'draft' }, after: { status: 'ordered' } };
  },
};

export const poReceive = {
  cap: 'managePOs',
  validate(ctx, { poId, lines }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    if (!po) return 'not_found';
    if (!INBOUND_PO.includes(po.status)) return 'invalid_transition';
    if (!Array.isArray(lines) || !lines.some((l) => Number(l.qty) > 0)) return 'nothing_to_receive';
    for (const r of lines) {
      const l = po.lines.find((x) => x.partId === r.partId);
      if (!l) return 'not_found';
      if (!isInt(r.qty, 0)) return 'invalid_qty';
      if (Number(r.qty) > lineOpen(l)) return 'over_receipt';
    }
    return null;
  },
  apply(ctx, { poId, lines, note }) {
    const { repo } = ctx;
    const po = repo.get('purchaseOrders', poId);
    const writes = [];
    const newLines = po.lines.map((l) => {
      const q = Number(lines.find((x) => x.partId === l.partId)?.qty || 0);
      if (q > 0) {
        const part = repo.get('parts', l.partId);
        writes.push({ collection: 'stockMovements', record: { id: ctx.newId('mv'), partId: l.partId, kind: 'receive', qty: q, unitCost: l.unitPrice, workOrderId: null, purchaseOrderId: po.id, reason: po.number, at: ctx.now, ...meta(ctx) } });
        writes.push({ collection: 'costLines', record: { id: ctx.newId('cost'), workOrderId: null, purchaseOrderId: po.id, warrantyClaimId: null, kind: 'purchase', partId: l.partId, quantity: q, unitCost: l.unitPrice, amount: q * l.unitPrice, date: ctx.today, note: part.name, ...meta(ctx) } });
      }
      return { ...l, receivedQty: (l.receivedQty || 0) + q };
    });
    const status = newLines.every((l) => lineOpen(l) === 0) ? 'received' : 'partially_received';
    const receipt = { at: ctx.now, by: ctx.actor.id, lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ partId: l.partId, qty: Number(l.qty) })), note: String(note || '').trim() };
    writes.unshift({ collection: 'purchaseOrders', record: stamp(ctx, { ...po, lines: newLines, status, receipts: [...(po.receipts || []), receipt] }) });
    return { writes, ...poAudit(po, 'audit.po.receive', { status: { t: `po.status.${status}` } }), before: { status: po.status }, after: { status }, result: { status } };
  },
};

export const poCancel = {
  cap: 'managePOs',
  validate(ctx, { poId, reason }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    if (!po) return 'not_found';
    if (!OPEN_PO.includes(po.status)) return 'invalid_transition';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { poId, reason }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    return {
      writes: [{ collection: 'purchaseOrders', record: stamp(ctx, { ...po, status: 'cancelled', cancelReason: String(reason).trim() }) }],
      ...poAudit(po, 'audit.po.cancel'), before: { status: po.status }, after: { status: 'cancelled' }, reason: String(reason).trim(),
    };
  },
};

function lowStockToOrder(repo) {
  return repo.all('parts').filter((p) => p.supplierId && partQty(repo, p.id) <= p.minQty && !onOpenPo(repo, p.id));
}

export const poFromLowStock = {
  cap: 'managePOs',
  validate(ctx) { return lowStockToOrder(ctx.repo).length ? null : 'nothing_to_order'; },
  apply(ctx) {
    const parts = lowStockToOrder(ctx.repo);
    const bySupplier = new Map();
    for (const p of parts) {
      if (!bySupplier.has(p.supplierId)) bySupplier.set(p.supplierId, []);
      bySupplier.get(p.supplierId).push(p);
    }
    const writes = [], extraAudits = [], ids = [];
    for (const [supplierId, list] of bySupplier) {
      const po = buildPo(ctx, { supplierId, lines: list.map((p) => ({ partId: p.id, qty: reorderQty(ctx.repo, p), unitPrice: p.unitCost })), notes: 'Created from low-stock list' });
      writes.push({ collection: 'purchaseOrders', record: po });
      extraAudits.push({ action: 'po.create', ...poAudit(po, 'audit.po.create', { supplier: ctx.repo.get('suppliers', supplierId).name }) });
      ids.push(po.id);
    }
    writes.unshift({ collection: 'orgs', record: ctx.org });
    return { writes, extraAudits, entityType: 'org', entityId: ctx.org.id, summary: { key: 'audit.po.fromLowStock', params: { count: ids.length, parts: parts.length } }, result: { ids } };
  },
};
```

Register the actions. In `js/domain/actions/index.js`, add the import and registrations:

**File:** `js/domain/actions/index.js`

```js
import * as equipment from './equipment.js';
import * as position from './position.js';
import * as wo from './workorders.js';
import * as approvals from './approvals.js';
import * as warranty from './warranty.js';
import * as inv from './inventory.js';

export function registerCoreActions(d) {
  d.register('equipment.setStatus', equipment.setStatus);
  d.register('equipment.replace', equipment.replace);
  d.register('equipment.transfer', equipment.transfer);
  d.register('equipment.create', equipment.create);
  d.register('position.update', position.update);
  d.register('wo.create', wo.create);
  d.register('wo.assign', wo.assign);
  d.register('wo.transition', wo.transition);
  d.register('wo.update', wo.update);
  d.register('wo.permit', wo.permit);
  d.register('wo.comment', wo.comment);
  d.register('wo.addLabour', wo.addLabour);
  d.register('wo.addExternal', wo.addExternal);
  d.register('wo.issuePart', wo.issuePart);
  d.register('wo.attach', wo.attach);
  d.register('approval.request', approvals.request);
  d.register('approval.decide', approvals.decide);
  d.register('warranty.create', warranty.create);
  d.register('warranty.advance', warranty.advance);
  d.register('part.create', inv.partCreate);
  d.register('part.update', inv.partUpdate);
  d.register('stock.receive', inv.stockReceive);
  d.register('stock.adjust', inv.stockAdjust);
  d.register('supplier.create', inv.supplierCreate);
  d.register('supplier.update', inv.supplierUpdate);
  d.register('po.create', inv.poCreate);
  d.register('po.update', inv.poUpdate);
  d.register('po.order', inv.poOrder);
  d.register('po.receive', inv.poReceive);
  d.register('po.cancel', inv.poCancel);
  d.register('po.fromLowStock', inv.poFromLowStock);
}
```

Also change the low-stock notification link in `js/domain/actions/workorders.js` (`issuePart`) to point at the part:

```js
// before
      notify: lowStock ? admins(repo).map((u) => ({ userId: u.id, event: 'stock.low', title: { key: 'notify.lowStock', params: { part: part.name, qty: qtyAfter } }, link: null })) : [],
// after
      notify: lowStock ? admins(repo).map((u) => ({ userId: u.id, event: 'stock.low', title: { key: 'notify.lowStock', params: { part: part.name, qty: qtyAfter } }, link: `#/parts/${part.id}` })) : [],
```

- [ ] Write the test (FAIL) → implement → `npm test` PASS.
- [ ] Commit: `feat(domain): parts, stock receive/adjust, suppliers, purchase orders, low-stock reorder`.

### Task 3: Seed v3 with purchase orders

**File:** `js/seed/purchasing.js`

```js
// SYNTHETIC purchase history. received ≤ catalog target per part, so the ledger can never go negative.
const POS = [
  { sup: 'sts', status: 'received', order: '2025-09-10', expected: '2025-09-30', received: '2025-09-28', lines: [['HUA-FAN-01', 4, 4], ['MOD-JA550', 10, 10]] },
  { sup: 'elek', status: 'received', order: '2025-11-05', expected: '2025-11-08', received: '2025-11-07', lines: [['CBL-DC-6', 300, 300], ['MC4-PAIR', 100, 100], ['FUSE-15A', 40, 40]] },
  { sup: 'europv', status: 'received', order: '2026-03-02', expected: '2026-03-12', received: '2026-03-10', lines: [['SPD-DC-T2', 2, 2], ['SUN-FAN-01', 3, 3], ['FLT-AIR-01', 20, 20]] },
  { sup: 'isb', status: 'cancelled', order: '2026-06-10', expected: '2026-06-24', lines: [['IGBT-SMA', 1, 0]], cancelReason: 'Unit repaired externally instead' },
  { sup: 'europv', status: 'partially_received', order: '2026-10-20', expected: '2026-11-05', received: '2026-11-03', lines: [['SMA-FAN-01', 6, 2], ['SPD-AC-T2', 4, 0]], notes: 'Remaining items back-ordered by supplier' },
  { sup: 'sts', status: 'ordered', order: '2026-11-25', expected: '2026-12-15', lines: [['HUA-COMM', 2, 0], ['LABEL-UV', 4, 0]] },
  { sup: 'elek', status: 'ordered', order: '2026-11-28', expected: '2026-12-02', lines: [['CBL-DC-4', 300, 0]] },
  { sup: 'europv', status: 'draft', order: '2026-12-02', expected: '2026-12-16', lines: [['SMA-COMM', 1, 0], ['SEAL-KIT', 4, 0]] },
];

export function addPurchasing({ newId, C, ORG_ID }, partByPn) {
  const received = new Map();
  C.purchaseOrders = [];
  const at = (d) => `${d}T10:00:00Z`;
  const meta = (when) => ({ orgId: ORG_ID, createdAt: when, createdBy: 'usr_admin', updatedAt: when, updatedBy: 'usr_admin' });
  const audit = (when, po, action, key, params = {}, extra = {}) => C.audit.push({
    id: newId('aud'), orgId: ORG_ID, at: when, actorId: 'usr_admin', action, entityType: 'purchaseOrder', entityId: po.id, siteId: null, positionId: null,
    before: null, after: null, reason: null, summary: { key, params: { number: po.number, ...params } }, ...extra,
  });
  POS.forEach((d, i) => {
    const lines = d.lines.map(([pn, qty, rec]) => { const p = partByPn.get(pn); return { partId: p.id, qty, unitPrice: p.unitCost, receivedQty: rec }; });
    const po = {
      id: newId('po'), number: `PO-${String(i + 1).padStart(4, '0')}`, supplierId: `sup_${d.sup}`, status: d.status,
      orderDate: d.status === 'draft' ? null : d.order, expectedDate: d.expected, lines, notes: d.notes || '', receipts: [],
      cancelReason: d.cancelReason || null, ...meta(at(d.order)),
    };
    const supplier = C.suppliers.find((s) => s.id === po.supplierId);
    audit(at(d.order), po, 'po.create', 'audit.po.create', { supplier: supplier.name });
    if (d.status !== 'draft') audit(at(d.order), po, 'po.order', 'audit.po.order', { total: lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) });
    if (d.received) {
      const when = at(d.received);
      po.receipts.push({ at: when, by: 'usr_admin', lines: lines.filter((l) => l.receivedQty > 0).map((l) => ({ partId: l.partId, qty: l.receivedQty })), note: '' });
      for (const l of lines) {
        if (!l.receivedQty) continue;
        received.set(l.partId, (received.get(l.partId) || 0) + l.receivedQty);
        C.stockMovements.push({ id: newId('mv'), partId: l.partId, kind: 'receive', qty: l.receivedQty, unitCost: l.unitPrice, workOrderId: null, purchaseOrderId: po.id, reason: po.number, at: when, ...meta(when) });
        C.costLines.push({ id: newId('cost'), workOrderId: null, purchaseOrderId: po.id, warrantyClaimId: null, kind: 'purchase', partId: l.partId, quantity: l.receivedQty, unitCost: l.unitPrice, amount: l.receivedQty * l.unitPrice, date: d.received, note: C.parts.find((p) => p.id === l.partId).name, ...meta(when) });
      }
      po.updatedAt = when;
      audit(when, po, 'po.receive', 'audit.po.receive', { status: { t: `po.status.${d.status}` } });
    }
    if (d.status === 'cancelled') audit(at(d.order), po, 'po.cancel', 'audit.po.cancel', {}, { reason: d.cancelReason });
    C.purchaseOrders.push(po);
  });
  return { received, count: POS.length };
}
```

Change `js/seed/history.js`:

```js
// 1) add import at the top
import { addPurchasing } from './purchasing.js';

// 2) replace section 6
// before
  // 6. Opening stock = target + everything issued, so the ledger ends at the catalog target.
  for (const p of C.parts) {
    C.stockMovements.unshift({ id: newId('mv'), partId: p.id, kind: 'receive', qty: p.target + (issued.get(p.partNumber) || 0), unitCost: p.unitCost, workOrderId: null, purchaseOrderId: null, reason: 'Opening stock', at: '2025-05-20T08:00:00Z', ...meta('2025-05-20T08:00:00Z', 'usr_admin') });
  }
  for (const p of C.parts) delete p.target;
  C.workOrders.sort((a, b) => a.number.localeCompare(b.number));
  return { woCount: n };
// after
  // 6. Purchase history, then opening stock = target + issued − received, so the ledger ends at the catalog target.
  const { received, count: poCount } = addPurchasing(S, partByPn);
  for (const p of C.parts) {
    C.stockMovements.unshift({ id: newId('mv'), partId: p.id, kind: 'receive', qty: p.target + (issued.get(p.partNumber) || 0) - (received.get(p.id) || 0), unitCost: p.unitCost, workOrderId: null, purchaseOrderId: null, reason: 'Opening stock', at: '2025-05-20T08:00:00Z', ...meta('2025-05-20T08:00:00Z', 'usr_admin') });
  }
  for (const p of C.parts) delete p.target;
  C.workOrders.sort((a, b) => a.number.localeCompare(b.number));
  return { woCount: n, poCount };
```

Change `js/seed/generate.js`:

```js
// before
export const SEED_VERSION = 2;
// after
export const SEED_VERSION = 3;

// before
  const { woCount } = addHistory({ rng, newId, C, ORG_ID, today, settings: DEFAULT_SETTINGS, failureCodes: failureCodeRecords(ORG_ID) });
  C.orgs[0].counters.wo = woCount;
// after
  const { woCount, poCount } = addHistory({ rng, newId, C, ORG_ID, today, settings: DEFAULT_SETTINGS, failureCodes: failureCodeRecords(ORG_ID) });
  C.orgs[0].counters.wo = woCount;
  C.orgs[0].counters.po = poCount;
```

**File:** `tests/domain/seed-m4.test.js`

```js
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
```

Extend the dictionary key-usage test so it also scans the new actions file. In `tests/domain/i18n.test.js`:

```js
// before
  const src = ['js/domain/actions/workorders.js', 'js/domain/actions/equipment.js', 'js/domain/actions/approvals.js', 'js/domain/actions/warranty.js', 'js/domain/actions/position.js']
// after
  const src = ['js/domain/actions/workorders.js', 'js/domain/actions/equipment.js', 'js/domain/actions/approvals.js', 'js/domain/actions/warranty.js', 'js/domain/actions/position.js', 'js/domain/actions/inventory.js']
```

- [ ] Write the test (FAIL) → implement → `npm test` PASS. The M2 ledger test, which requires the final quantity to equal the target, must still pass.
- [ ] Commit: `feat(seed): v3 purchase history across all PO statuses`.
