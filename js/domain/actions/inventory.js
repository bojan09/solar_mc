import { partQty, centralWarehouse } from '../inventory.js';
import { recipientsFor } from '../notifications.js';
import { can } from '../permissions.js';
import { OPEN_PO, INBOUND_PO, lineOpen, onOpenPo, reorderQty, poTotal } from '../purchasing.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const isInt = (v, min = 0) => Number.isInteger(Number(v)) && Number(v) >= min && String(v).trim() !== '';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Parts ----------
const PART_FIELDS = ['partNumber', 'name', 'category', 'manufacturer', 'description', 'unitCost', 'minQty', 'supplierId', 'location', 'leadTimeDays', 'criticality', 'compatibleModelIds', 'replacementPartIds', 'specs'];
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
  if ('replacementPartIds' in f) {
    if (!Array.isArray(f.replacementPartIds) || f.replacementPartIds.length > 10) return 'invalid_field';
    if (f.replacementPartIds.some((id) => id === selfId || !ctx.repo.get('parts', id))) return 'not_found';
  }
  if ('specs' in f) {
    if (!Array.isArray(f.specs) || f.specs.length > 20 || f.specs.some((x) => !x || typeof x.k !== 'string' || typeof x.v !== 'string' || !x.k.trim() || x.k.length > 60 || x.v.length > 120)) return 'invalid_field';
  }
  if ('compatibleModelIds' in f) {
    if (!Array.isArray(f.compatibleModelIds) || f.compatibleModelIds.length > 100) return 'invalid_field';
    if (f.compatibleModelIds.some((id) => !ctx.repo.get('models', id))) return 'not_found';
  }
  return null;
}
const normPart = (f) => Object.fromEntries(Object.entries(f).filter(([k]) => PART_FIELDS.includes(k))
  .map(([k, v]) => [k, NUMERIC.includes(k) ? Number(v) : typeof v === 'string' ? v.trim() : v])
  .map(([k, v]) => [k, k === 'supplierId' && !v ? null : k === 'compatibleModelIds' || k === 'replacementPartIds' ? [...new Set(v)] : v]));
const partAudit = (part, key, params = {}) => ({ entityType: 'part', entityId: part.id, summary: { key, params: { part: part.name, ...params } } });
// Low-stock alert only when company stock crosses the minimum (V2.12): dispatchers and inventory managers.
export const stockAlertRecipients = (repo) => {
  return recipientsFor(repo, 'inventory').map((u) => u.id);
};
export const lowNotify = (ctx, part, after, before = Infinity) => (after <= part.minQty && before > part.minQty
  ? stockAlertRecipients(ctx.repo).map((userId) => ({ userId, event: 'stock.low', title: { key: 'notify.lowStock', params: { part: part.name, qty: after } }, link: `#/parts/${part.id}` }))
  : []);
const whErr = (ctx, id) => { const w = ctx.repo.get('warehouses', id); return !w || !w.active ? 'invalid_warehouse' : null; };
const whOf = (ctx, id) => id || centralWarehouse(ctx.repo)?.id;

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
    const part = { id: ctx.newId('part'), category: 'other', manufacturer: '', description: '', supplierId: null, location: '', leadTimeDays: 7, criticality: 'C', compatibleModelIds: [], ...f, ...meta(ctx) };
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
    for (const [k, v] of Object.entries(normPart(changes))) if (JSON.stringify(part[k] ?? '') !== JSON.stringify(v ?? '')) { before[k] = part[k] ?? null; after[k] = v; }
    return {
      noop: !Object.keys(after).length, writes: [{ collection: 'parts', record: stamp(ctx, { ...part, ...after }) }],
      ...partAudit(part, 'audit.part.update', { fields: Object.keys(after).join(', ') }), before, after,
    };
  },
};

export const movement = (ctx, part, f) => ({ id: ctx.newId('mv'), partId: part.id, unitCost: part.unitCost, workOrderId: null, purchaseOrderId: null, warehouseId: null, equipmentId: null, positionId: null, siteId: null, transferId: null, at: ctx.now, ...f, ...meta(ctx) });

export const stockReceive = {
  cap: 'manageInventory',
  validate(ctx, { partId, qty, unitCost, reason, warehouseId }) {
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    if (whErr(ctx, whOf(ctx, warehouseId))) return 'invalid_warehouse';
    if (!isInt(qty, 1)) return 'invalid_qty';
    if (unitCost !== undefined && unitCost !== '' && !(Number(unitCost) >= 0)) return 'invalid_amount';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { partId, qty, unitCost, reason, warehouseId }) {
    const part = ctx.repo.get('parts', partId);
    const q = Number(qty);
    const mv = movement(ctx, part, { kind: 'receive', qty: q, warehouseId: whOf(ctx, warehouseId), unitCost: unitCost !== undefined && unitCost !== '' ? Number(unitCost) : part.unitCost, reason: String(reason).trim() });
    return { writes: [{ collection: 'stockMovements', record: mv }], ...partAudit(part, 'audit.stock.receive', { qty: q }), after: { qty: partQty(ctx.repo, partId) + q }, reason: mv.reason };
  },
};

export const stockAdjust = {
  cap: 'manageInventory',
  validate(ctx, { partId, delta, reason, warehouseId }) {
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    const wh = whOf(ctx, warehouseId);
    if (whErr(ctx, wh)) return 'invalid_warehouse';
    const d = Number(delta);
    if (!Number.isInteger(d) || d === 0) return 'invalid_qty';
    if (partQty(ctx.repo, partId, wh) + d < 0) return 'insufficient_stock';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { partId, delta, reason, warehouseId }) {
    const part = ctx.repo.get('parts', partId);
    const d = Number(delta);
    const after = partQty(ctx.repo, partId) + d;
    return {
      writes: [{ collection: 'stockMovements', record: movement(ctx, part, { kind: 'adjust', qty: d, warehouseId: whOf(ctx, warehouseId), reason: String(reason).trim() }) }],
      ...partAudit(part, 'audit.stock.adjust', { delta: d > 0 ? `+${d}` : String(d) }), before: { qty: after - d }, after: { qty: after },
      reason: String(reason).trim(), notify: d < 0 ? lowNotify(ctx, part, after, after - d) : [], result: { qtyAfter: after, lowStock: after <= part.minQty },
    };
  },
};

export const stockTransfer = {
  cap: 'manageInventory',
  validate(ctx, { partId, fromId, toId, qty, reason }) {
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    if (whErr(ctx, fromId) || whErr(ctx, toId)) return 'invalid_warehouse';
    if (fromId === toId) return 'same_warehouse';
    if (!isInt(qty, 1)) return 'invalid_qty';
    if (partQty(ctx.repo, partId, fromId) < Number(qty)) return 'insufficient_stock';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { partId, fromId, toId, qty, reason }) {
    const part = ctx.repo.get('parts', partId);
    const q = Number(qty), transferId = ctx.newId('trf'), r = String(reason).trim();
    const from = ctx.repo.get('warehouses', fromId), to = ctx.repo.get('warehouses', toId);
    return {
      writes: [{ collection: 'stockMovements', record: movement(ctx, part, { kind: 'transfer_out', qty: -q, warehouseId: fromId, transferId, reason: r }) },
        { collection: 'stockMovements', record: movement(ctx, part, { kind: 'transfer_in', qty: q, warehouseId: toId, transferId, reason: r }) }],
      ...partAudit(part, 'audit.stock.transfer', { qty: q, from: from.code, to: to.code }), after: { fromQty: partQty(ctx.repo, partId, fromId) - q, toQty: partQty(ctx.repo, partId, toId) + q }, reason: r,
      result: { transferId },
    };
  },
};

// ---------- Warehouses ----------
const WH_FIELDS = ['code', 'name', 'kind', 'siteId', 'address', 'active'];
function validateWarehouse(ctx, f, selfId) {
  for (const k of Object.keys(f)) if (!WH_FIELDS.includes(k)) return 'invalid_field';
  if ('code' in f) {
    const c = String(f.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,20}$/.test(c)) return 'invalid_code_format';
    if (ctx.repo.all('warehouses').some((w) => w.id !== selfId && w.code === c)) return 'code_taken';
  }
  if ('name' in f && !String(f.name || '').trim()) return 'name_required';
  if ('kind' in f && !['central', 'site'].includes(f.kind)) return 'invalid_field';
  if (f.siteId && ctx.repo.get('positions', f.siteId)?.kind !== 'site') return 'not_found';
  const kind = f.kind ?? ctx.repo.get('warehouses', selfId)?.kind;
  const siteId = 'siteId' in f ? f.siteId : ctx.repo.get('warehouses', selfId)?.siteId;
  if (kind === 'site' && !siteId) return 'site_required';
  if (selfId === 'wh_main' && f.active === false) return 'central_required';
  return null;
}
export const warehouseCreate = {
  cap: 'manageInventory',
  validate(ctx, f) {
    if (!('code' in f) || !('name' in f)) return 'name_required';
    return validateWarehouse(ctx, { kind: 'site', ...f }, null);
  },
  apply(ctx, f) {
    const w = { id: ctx.newId('wh'), kind: 'site', siteId: null, address: '', active: true, ...trimAll(Object.fromEntries(Object.entries(f).filter(([k]) => ['code', 'name', 'address'].includes(k)))), ...meta(ctx) };
    w.code = w.code.toUpperCase();
    if (f.kind) w.kind = f.kind;
    if (f.siteId) w.siteId = f.siteId;
    return { writes: [{ collection: 'warehouses', record: w }], entityType: 'warehouse', entityId: w.id, siteId: w.siteId, summary: { key: 'audit.warehouse.create', params: { code: w.code, name: w.name } }, after: { code: w.code }, result: { id: w.id } };
  },
};
export const warehouseUpdate = {
  cap: 'manageInventory',
  validate(ctx, { warehouseId, changes = {} }) {
    if (!ctx.repo.get('warehouses', warehouseId)) return 'not_found';
    return validateWarehouse(ctx, changes, warehouseId);
  },
  apply(ctx, { warehouseId, changes }) {
    const w = ctx.repo.get('warehouses', warehouseId);
    const before = {}, after = {};
    for (const [k, v0] of Object.entries(changes)) {
      const v = typeof v0 === 'string' ? (k === 'code' ? v0.trim().toUpperCase() : v0.trim()) : v0;
      if ((w[k] ?? '') !== (v ?? '')) { before[k] = w[k] ?? null; after[k] = v; }
    }
    return { noop: !Object.keys(after).length, writes: [{ collection: 'warehouses', record: stamp(ctx, { ...w, ...after }) }], entityType: 'warehouse', entityId: w.id, siteId: w.siteId,
      summary: { key: 'audit.warehouse.update', params: { code: w.code, fields: Object.keys(after).join(', ') } }, before, after };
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

export function buildPo(ctx, { supplierId, expectedDate, lines = [], notes }) {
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
  validate(ctx, { poId, lines, warehouseId }) {
    const po = ctx.repo.get('purchaseOrders', poId);
    if (!po) return 'not_found';
    if (!INBOUND_PO.includes(po.status)) return 'invalid_transition';
    if (whErr(ctx, whOf(ctx, warehouseId))) return 'invalid_warehouse';
    if (!Array.isArray(lines) || !lines.some((l) => Number(l.qty) > 0)) return 'nothing_to_receive';
    for (const r of lines) {
      const l = po.lines.find((x) => x.partId === r.partId);
      if (!l) return 'not_found';
      if (!isInt(r.qty, 0)) return 'invalid_qty';
      if (Number(r.qty) > lineOpen(l)) return 'over_receipt';
    }
    return null;
  },
  apply(ctx, { poId, lines, note, warehouseId }) {
    const whId = whOf(ctx, warehouseId);
    const { repo } = ctx;
    const po = repo.get('purchaseOrders', poId);
    const writes = [];
    const newLines = po.lines.map((l) => {
      const q = Number(lines.find((x) => x.partId === l.partId)?.qty || 0);
      if (q > 0) {
        const part = repo.get('parts', l.partId);
        writes.push({ collection: 'stockMovements', record: movement(ctx, part, { kind: 'receive', qty: q, unitCost: l.unitPrice, purchaseOrderId: po.id, warehouseId: whId, reason: po.number }) });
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
