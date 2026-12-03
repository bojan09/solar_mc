// SYNTHETIC purchase history. received ≤ catalog target per part, so the ledger can never go negative.
const POS = [
  { sup: 'sts', status: 'received', order: '2025-09-10', expected: '2025-09-30', received: '2025-09-28', lines: [['HUA-FAN-01', 4, 4], ['MOD-JA550', 10, 10]] },
  { sup: 'elek', status: 'received', order: '2025-11-05', expected: '2025-11-08', received: '2025-11-07', lines: [['CBL-DC-6', 300, 300], ['MC4-PAIR', 100, 100], ['FUSE-15A', 40, 40]] },
  { sup: 'europv', status: 'received', order: '2026-03-02', expected: '2026-03-12', received: '2026-03-10', lines: [['SPD-DC-T2', 2, 2], ['SUN-FAN-01', 3, 3], ['FLT-AIR-01', 20, 20]] },
  { sup: 'isb', status: 'cancelled', order: '2026-06-10', expected: '2026-06-24', lines: [['IGBT-SMA', 1, 0]], cancelReason: 'Уредот наместо тоа е поправен од надворешен сервис' },
  { sup: 'europv', status: 'partially_received', order: '2026-10-20', expected: '2026-11-05', received: '2026-11-03', lines: [['SMA-FAN-01', 6, 2], ['SPD-AC-T2', 4, 0]], notes: 'Добавувачот ги испорачува преостанатите ставки дополнително' },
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
