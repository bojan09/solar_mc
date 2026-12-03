import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { poStatusBadge } from '../components/poBadges.js';
import { OPEN_PO, poTotal, poReceivedValue, isPoOverdue, PO_STATUSES } from '../../domain/purchasing.js';
import { newPoDialog, orderLowStock } from './supplyActions.js';

const CHIPS = ['open', 'draft', 'ordered', 'partially_received', 'received', 'cancelled', 'all'];
let chip = 'open';
let lastQuery = null;

export const title = (app) => app.t('nav.purchaseOrders');

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; if (CHIPS.includes(query.filter)) chip = query.filter; app.tableState('pos', { sort: 'number', dir: 'desc' }).page = 1; }
  const today = app.clock.todayIso();
  const match = (c, po) => (c === 'all' ? true : c === 'open' ? OPEN_PO.includes(po.status) : po.status === c);
  const all = repo.all('purchaseOrders');
  const rows = all.filter((po) => match(chip, po)).map((po) => ({
    ...po, supplier: repo.get('suppliers', po.supplierId)?.name || '', total: poTotal(po), received: poReceivedValue(po), lineCount: po.lines.length, late: isPoOverdue(po, today),
  }));
  const cols = [
    { key: 'number', label: t('po.number'), render: (r) => html`<a class="mono" href="#/purchase-orders/${r.id}">${r.number}</a>` },
    { key: 'supplier', label: t('po.supplier') },
    { key: 'status', label: t('common.status'), text: (r) => t(`po.status.${r.status}`), sortValue: (r) => PO_STATUSES.indexOf(r.status), render: (r) => html`${poStatusBadge(app, r.status)}${r.late ? html` <span class="badge badge-danger">${t('po.late')}</span>` : ''}` },
    { key: 'orderDate', label: t('po.orderDate'), searchable: false, render: (r) => i18n.date(r.orderDate) },
    { key: 'expectedDate', label: t('po.expected'), searchable: false, render: (r) => i18n.date(r.expectedDate) },
    { key: 'lineCount', label: t('po.lines'), num: true },
    { key: 'total', label: t('po.total'), num: true, render: (r) => i18n.money(r.total) },
    { key: 'received', label: t('po.receivedValue'), num: true, render: (r) => i18n.money(r.received) },
  ];
  const can = app.can('managePOs');
  return html`<div class="page-head"><div><h1>${t('nav.purchaseOrders')}</h1><div class="sub">${t('po.sub')}</div></div>
    <div class="page-actions">${can ? html`<button class="btn" type="button" data-action="orderLow">${icon('shopping-cart', 16)}${t('inv.fromLow')}</button><button class="btn btn-primary" type="button" data-action="newPo">${icon('plus', 16)}${t('po.new')}</button>` : ''}</div></div>
  <div class="chips" role="group">${CHIPS.map((c) => html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`po.chips.${c}`)}<span class="n">${i18n.num(all.filter((po) => match(c, po)).length)}</span></button>`)}</div>
  <section class="card flush">${dataTable(app, { id: 'pos', columns: cols, rows, state: app.tableState('pos', { sort: 'number', dir: 'desc' }) })}</section>`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('pos').page = 1; app.renderMain(); },
  newPo: (app) => newPoDialog(app),
  orderLow: (app) => orderLowStock(app),
};
