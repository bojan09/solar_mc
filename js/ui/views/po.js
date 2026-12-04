import { warehouseField } from './supplyActions.js';
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { poStatusBadge } from '../components/poBadges.js';
import { notFound, userName, auditTimeline, byAtDesc } from './common.js';
import { INBOUND_PO, OPEN_PO, lineOpen, poTotal, poReceivedValue, isPoOverdue } from '../../domain/purchasing.js';

export const title = (app, { id }) => app.repo.get('purchaseOrders', id)?.number || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const po = repo.get('purchaseOrders', id);
  if (!po) return notFound(app);
  const sup = repo.get('suppliers', po.supplierId);
  const can = app.can('managePOs');
  const draft = po.status === 'draft' && can;
  const part = (pid) => repo.get('parts', pid);
  const btns = [];
  if (can && OPEN_PO.includes(po.status)) btns.push(html`<button class="btn" type="button" data-action="cancel" data-id="${po.id}">${icon('ban', 16)}${t('po.actions.cancel')}</button>`);
  if (draft) btns.push(html`<button class="btn" type="button" data-action="editHeader" data-id="${po.id}">${icon('pencil', 16)}${t('po.actions.edit')}</button>`);
  if (draft) btns.push(html`<button class="btn btn-primary" type="button" data-action="order" data-id="${po.id}">${icon('truck', 16)}${t('po.actions.order')}</button>`);
  if (can && INBOUND_PO.includes(po.status)) btns.push(html`<button class="btn btn-primary" type="button" data-action="receive" data-id="${po.id}">${icon('arrow-down-to-line', 16)}${t('po.actions.receive')}</button>`);
  const lineRow = (l) => {
    const p = part(l.partId);
    const qtyCell = draft ? html`<input class="input inline-num" type="number" min="1" id="ql-${l.partId}" data-change="line" data-field="qty" data-part="${l.partId}" value="${l.qty}" aria-label="${t('po.ordered')} ${p.partNumber}">` : l.qty;
    const priceCell = draft ? html`<input class="input inline-num" type="number" min="0" id="pl-${l.partId}" data-change="line" data-field="unitPrice" data-part="${l.partId}" value="${l.unitPrice}" aria-label="${t('po.unitPrice')} ${p.partNumber}">` : i18n.money(l.unitPrice);
    return html`<tr><td><a class="mono" href="#/parts/${p.id}">${p.partNumber}</a><br><span class="muted small">${p.name}</span></td><td class="num">${qtyCell}</td><td class="num">${l.receivedQty || 0}</td><td class="num">${lineOpen(l)}</td><td class="num">${priceCell}</td><td class="num">${i18n.money(l.qty * l.unitPrice)}</td>${draft ? html`<td><button class="btn btn-sm btn-icon btn-ghost" type="button" data-action="removeLine" data-part="${l.partId}" aria-label="${t('common.remove')}">${icon('x', 14)}</button></td>` : ''}</tr>`;
  };
  const available = repo.all('parts').filter((p) => !po.lines.some((l) => l.partId === p.id))
    .sort((a, b) => (a.supplierId === po.supplierId ? 0 : 1) - (b.supplierId === po.supplierId ? 0 : 1) || a.partNumber.localeCompare(b.partNumber));
  const addForm = draft ? html`<form class="line-form" data-submit="addLine" data-id="${po.id}">
      <div class="field"><label for="al-part">${t('po.part')}</label><select class="select" id="al-part" name="partId" required><option value="">${t('common.choose')}</option>${available.map((p) => html`<option value="${p.id}">${p.partNumber} · ${p.name}</option>`)}</select></div>
      <div class="field"><label for="al-qty">${t('common.quantity')}</label><input class="input" id="al-qty" name="qty" type="number" min="1" value="1"></div>
      <div class="field"><label for="al-price">${t('po.unitPrice')}</label><input class="input" id="al-price" name="unitPrice" type="number" min="0" placeholder="—" title="${t('po.priceHelp')}" aria-describedby="al-price-help"><small class="muted" id="al-price-help">${t('po.priceHelp')}</small></div>
      <button class="btn" type="submit">${icon('plus', 16)}${t('po.addLine')}</button></form>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/purchase-orders">${t('nav.purchaseOrders')}</a>${icon('chevron-right', 12)}<span aria-current="page">${po.number}</span></nav>
  <div class="page-head"><div><h1 class="mono">${po.number}</h1><div class="sub">${poStatusBadge(app, po.status)}${isPoOverdue(po, app.clock.todayIso()) ? pill(t('po.late'), 'danger') : ''}<a href="#/suppliers/${sup.id}">${sup.name}</a></div></div>
    <div class="page-actions">${btns}</div></div>
  ${can ? '' : html`<p class="warn-note">${icon('shield-check', 14)}${t('po.readOnly')}</p>`}
  <div class="grid-2">
    ${card({ title: t('po.details'), icon: 'file-text', body: html`<dl class="dl">
      <dt>${t('po.supplier')}</dt><dd><a href="#/suppliers/${sup.id}">${sup.name}</a>${sup.contact ? html` · ${sup.contact}` : ''}</dd>
      <dt>${t('po.orderDate')}</dt><dd>${i18n.date(po.orderDate)}</dd>
      <dt>${t('po.expected')}</dt><dd>${i18n.date(po.expectedDate)}</dd>
      <dt>${t('po.notes')}</dt><dd>${po.notes || '—'}</dd>
      ${po.cancelReason ? html`<dt>${t('po.cancelReason')}</dt><dd>${po.cancelReason}</dd>` : ''}</dl>` })}
    ${card({ title: t('po.summary'), icon: 'shopping-cart', body: html`<dl class="dl">
      <dt>${t('po.total')}</dt><dd class="mono" data-role="po-total">${i18n.money(poTotal(po))}</dd>
      <dt>${t('po.receivedValue')}</dt><dd class="mono">${i18n.money(poReceivedValue(po))}</dd>
      <dt>${t('po.openValue')}</dt><dd class="mono">${i18n.money(po.status === 'cancelled' ? 0 : poTotal(po) - poReceivedValue(po))}</dd></dl>` })}
  </div>
  ${card({ title: t('po.lines'), icon: 'package', body: html`${po.lines.length ? html`<div class="table-wrap"><table class="dt" id="po-lines"><thead><tr><th>${t('po.part')}</th><th class="num">${t('po.ordered')}</th><th class="num">${t('po.receivedQty')}</th><th class="num">${t('po.open')}</th><th class="num">${t('po.unitPrice')}</th><th class="num">${t('po.lineTotal')}</th>${draft ? html`<th></th>` : ''}</tr></thead><tbody>${po.lines.map(lineRow)}</tbody></table></div>` : html`<div class="empty-state">${t('po.emptyLines')}</div>`}${addForm}` })}
  <div class="grid-2" style="margin-top:var(--sp-4)">
    ${card({ title: t('po.receipts'), icon: 'arrow-down-to-line', body: po.receipts?.length
      ? html`<ol class="timeline">${[...po.receipts].reverse().map((r) => html`<li><div><div>${r.lines.map((l) => `${l.qty} × ${part(l.partId)?.name}`).join(', ')}</div><div class="when">${i18n.dateTime(r.at)} · ${userName(app, r.by)}${r.note ? html` · “${r.note}”` : ''}</div></div></li>`)}</ol>`
      : html`<div class="empty-state">${t('po.noReceipts')}</div>` })}
    ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.where('audit', (a) => a.entityId === po.id).sort(byAtDesc)) })}
  </div>`;
}

const get = (app, id) => app.repo.get('purchaseOrders', id);
const linesOf = (po) => po.lines.map(({ partId, qty, unitPrice }) => ({ partId, qty, unitPrice }));
const current = (app) => get(app, decodeURIComponent(location.hash.split('/').pop().split('?')[0]));

export const actions = {
  order(app, el) { if (app.run('po.order', { poId: el.dataset.id }).ok) app.toast(app.t('po.orderedToast')); },
  async cancel(app, el) {
    const v = await app.form({ title: app.t('po.cancelTitle'), danger: true, submitLabel: app.t('po.actions.cancel'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('po.cancel', { poId: el.dataset.id, reason: v.reason });
  },
  async editHeader(app, el) {
    const { t, repo } = app;
    const po = get(app, el.dataset.id);
    const v = await app.form({ title: `${t('po.actions.edit')} · ${po.number}`, fields: [
      { name: 'supplierId', label: t('po.supplier'), type: 'select', required: true, value: po.supplierId, options: repo.all('suppliers').map((s) => ({ value: s.id, label: s.name })) },
      { name: 'expectedDate', label: t('po.expected'), type: 'date', value: po.expectedDate || '' },
      { name: 'notes', label: t('po.notes'), type: 'textarea', value: po.notes },
    ] });
    if (v && app.run('po.update', { poId: po.id, changes: v }).ok) app.toast(t('wo.saved'));
  },
  async receive(app, el) {
    const { t, repo } = app;
    const po = get(app, el.dataset.id);
    const open = po.lines.filter((l) => lineOpen(l) > 0);
    const v = await app.form({
      title: `${t('po.receiveTitle')} · ${po.number}`, body: html`<p class="muted small">${t('po.receiveHelp')}</p>`, submitLabel: t('po.actions.receive'),
      fields: [...open.map((l) => { const p = repo.get('parts', l.partId); return { name: `q_${l.partId}`, label: `${p.partNumber} · ${p.name} (${t('po.open')}: ${lineOpen(l)})`, type: 'number', value: String(lineOpen(l)) }; }),
        warehouseField(app),
        { name: 'note', label: t('po.receiptNote'), type: 'text' }],
    });
    if (!v) return;
    const lines = open.map((l) => ({ partId: l.partId, qty: Number(v[`q_${l.partId}`] || 0) }));
    if (app.run('po.receive', { poId: po.id, lines, note: v.note, warehouseId: v.warehouseId }).ok) app.toast(t('po.receivedToast'));
  },
  line(app, el) {
    const po = current(app);
    const lines = linesOf(po).map((l) => (l.partId === el.dataset.part ? { ...l, [el.dataset.field]: el.value } : l));
    if (!app.run('po.update', { poId: po.id, changes: { lines } }).ok) app.renderMain();
  },
  removeLine(app, el) {
    const po = current(app);
    app.run('po.update', { poId: po.id, changes: { lines: linesOf(po).filter((l) => l.partId !== el.dataset.part) } });
  },
  addLine(app, form) {
    const po = get(app, form.dataset.id);
    const fd = new FormData(form);
    const partId = fd.get('partId');
    if (!partId) { app.toast(app.t('err.required'), 'err'); return; }
    const price = String(fd.get('unitPrice') || '').trim();
    const unitPrice = price === '' ? app.repo.get('parts', partId).unitCost : Number(price);
    app.run('po.update', { poId: po.id, changes: { lines: [...linesOf(po), { partId, qty: Number(fd.get('qty')), unitPrice }] } });
  },
};
