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
