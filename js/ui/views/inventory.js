import { html } from '../html.js';
import { icon } from '../icons.js';
import { kpiTile } from '../components/cards.js';
import { dataTable } from '../components/table.js';
import { lowBadge } from '../components/poBadges.js';
import { partQty } from '../../domain/inventory.js';
import { reservedQty } from '../../domain/workorders.js';
import { onOrderQty, INBOUND_PO, lineOpen } from '../../domain/purchasing.js';
import { CATEGORIES, partDialog, orderLowStock } from './supplyActions.js';

let chip = 'all';
let cat = '';
let lastQuery = null;

export const title = (app) => app.t('nav.inventory');

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; chip = query.filter === 'low' ? 'low' : 'all'; cat = ''; app.tableState('inventory', { sort: 'partNumber' }).page = 1; }
  const all = repo.all('parts').map((p) => {
    const qty = partQty(repo, p.id);
    const reserved = reservedQty(repo, p.id);
    return { ...p, qty, reserved, available: qty - reserved, onOrder: onOrderQty(repo, p.id), value: qty * p.unitCost, low: qty <= p.minQty, supplier: repo.get('suppliers', p.supplierId)?.name || '' };
  });
  const lowCount = all.filter((r) => r.low).length;
  const rows = all.filter((r) => (chip === 'all' || r.low) && (!cat || r.category === cat));
  const onOrderValue = repo.where('purchaseOrders', (po) => INBOUND_PO.includes(po.status)).reduce((s, po) => s + po.lines.reduce((a, l) => a + lineOpen(l) * l.unitPrice, 0), 0);
  const cols = [
    { key: 'partNumber', label: t('inv.partNumber'), render: (r) => html`<a class="mono" href="#/parts/${r.id}">${r.partNumber}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'category', label: t('inv.category'), text: (r) => t(`inv.categories.${r.category}`) },
    { key: 'qty', label: t('inv.qty'), num: true, render: (r) => html`<span class="nowrap">${r.low ? lowBadge(app) : ''} <span class="mono">${i18n.num(r.qty)}</span></span>` },
    { key: 'reserved', label: t('inv.reserved'), num: true, render: (r) => (r.reserved ? i18n.num(r.reserved) : '—') },
    { key: 'available', label: t('inv.available'), num: true, render: (r) => html`<span class="mono${r.available < 0 ? ' err' : ''}">${i18n.num(r.available)}</span>` },
    { key: 'minQty', label: t('inv.minQty'), num: true },
    { key: 'onOrder', label: t('inv.onOrder'), num: true, render: (r) => (r.onOrder ? i18n.num(r.onOrder) : '—') },
    { key: 'unitCost', label: t('inv.unitCost'), num: true, render: (r) => i18n.money(r.unitCost) },
    { key: 'value', label: t('inv.value'), num: true, render: (r) => i18n.money(r.value) },
    { key: 'location', label: t('inv.location') },
    { key: 'supplier', label: t('inv.supplier') },
  ];
  const toolbar = html`<label><span class="sr-only">${t('inv.category')}</span><select class="select" id="inv-cat" data-change="cat"><option value="">${t('inv.allCategories')}</option>${CATEGORIES.filter((c) => all.some((r) => r.category === c)).map((c) =>
    html`<option value="${c}" ${c === cat ? 'selected' : ''}>${t(`inv.categories.${c}`)}</option>`)}</select></label>`;
  return html`<div class="page-head"><div><h1>${t('nav.inventory')}</h1><div class="sub">${t('inv.sub')}</div></div>
    <div class="page-actions">
      ${app.can('managePOs') ? html`<button class="btn" type="button" data-action="orderLow">${icon('shopping-cart', 16)}${t('inv.fromLow')}</button>` : ''}
      ${app.can('manageInventory') ? html`<button class="btn btn-primary" type="button" data-action="newPart">${icon('plus', 16)}${t('inv.newPart')}</button>` : ''}
    </div></div>
  <section class="kpi-grid">
    ${kpiTile({ label: t('inv.parts'), value: i18n.num(all.length), icon: 'package' })}
    ${kpiTile({ label: t('inv.lowStock'), value: i18n.num(lowCount), icon: 'alert-triangle', tone: lowCount ? 'warn' : undefined, href: '#/inventory?filter=low' })}
    ${kpiTile({ label: t('inv.stockValue'), value: i18n.money(all.reduce((s, r) => s + r.value, 0)), icon: 'database' })}
    ${kpiTile({ label: t('inv.onOrderValue'), value: i18n.money(onOrderValue), icon: 'truck', href: '#/purchase-orders' })}
  </section>
  <div class="chips" role="group">${['all', 'low'].map((c) => html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`inv.chips.${c}`)}<span class="n">${i18n.num(c === 'low' ? lowCount : all.length)}</span></button>`)}</div>
  ${app.can('manageInventory') ? '' : html`<p class="warn-note">${icon('shield-check', 14)}${t('inv.readOnly')}</p>`}
  <section class="card flush">${dataTable(app, { id: 'inventory', columns: cols, rows, state: app.tableState('inventory', { sort: 'partNumber' }), toolbar })}</section>`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('inventory').page = 1; app.renderMain(); },
  cat(app, el) { cat = el.value; app.tableState('inventory').page = 1; app.renderMain(); },
  newPart: (app) => partDialog(app),
  orderLow: (app) => orderLowStock(app),
};
