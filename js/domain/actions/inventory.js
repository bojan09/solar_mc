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
    // Technicians waiting for these parts are told they arrived (V2.9).
    const got = new Set(receipt.lines.map((l) => l.partId));
    const notify = repo.where('workOrders', (w) => w.status === 'waiting_parts' && w.assigneeId && (w.requiredParts || []).some((r) => got.has(r.partId)))
      .map((w) => ({ userId: w.assigneeId, event: 'parts.arrived', title: { key: 'notify.partsArrived', params: { number: w.number } }, link: `#/work-orders/${w.id}` }));
    return { writes, notify, ...poAudit(po, 'audit.po.receive', { status: { t: `po.status.${status}` } }), before: { status: po.status }, after: { status }, result: { status } };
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
