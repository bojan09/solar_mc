import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { OPEN_PO } from '../../domain/purchasing.js';
import { supplierDialog } from './supplyActions.js';

export const title = (app) => app.t('nav.suppliers');

export const supplierSpend = (repo, supplierId) => {
  const ids = new Set(repo.where('purchaseOrders', (po) => po.supplierId === supplierId).map((po) => po.id));
  return repo.where('costLines', (c) => c.kind === 'purchase' && ids.has(c.purchaseOrderId)).reduce((s, c) => s + c.amount, 0);
};

export function render(app) {
  const { repo, t, i18n } = app;
  const rows = repo.all('suppliers').map((s) => ({
    ...s, parts: repo.where('parts', (p) => p.supplierId === s.id).length,
    openPos: repo.where('purchaseOrders', (po) => po.supplierId === s.id && OPEN_PO.includes(po.status)).length, spend: supplierSpend(repo, s.id),
  }));
  const cols = [
    { key: 'name', label: t('sup.name'), render: (r) => html`<a href="#/suppliers/${r.id}">${r.name}</a>` },
    { key: 'contact', label: t('sup.contact') },
    { key: 'phone', priority: 3, label: t('sup.phone'), render: (r) => (r.phone ? html`<a href="tel:${r.phone.replace(/\s/g, '')}">${r.phone}</a>` : '—') },
    { key: 'email', priority: 2, label: t('sup.email'), render: (r) => (r.email ? html`<a href="mailto:${r.email}">${r.email}</a>` : '—') },
    { key: 'parts', label: t('sup.parts'), num: true },
    { key: 'openPos', label: t('sup.openPos'), num: true },
    { key: 'spend', priority: 2, label: t('sup.spend'), num: true, render: (r) => i18n.money(r.spend) },
  ];
  return html`<div class="page-head"><div><h1>${t('nav.suppliers')}</h1><div class="sub">${t('sup.sub')}</div></div>
    <div class="page-actions">${app.can('managePOs') ? html`<button class="btn btn-primary" type="button" data-action="newSupplier">${icon('plus', 16)}${t('sup.new')}</button>` : ''}</div></div>
  <section class="card flush">${dataTable(app, { id: 'suppliers', columns: cols, rows, state: app.tableState('suppliers', { sort: 'name' }) })}</section>`;
}

export const actions = { newSupplier: (app) => supplierDialog(app) };
