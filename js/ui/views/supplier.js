import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { lowBadge, poStatusBadge } from '../components/poBadges.js';
import { notFound, auditTimeline, byAtDesc } from './common.js';
import { partQty } from '../../domain/inventory.js';
import { poTotal, OPEN_PO } from '../../domain/purchasing.js';
import { supplierSpend } from './suppliers.js';
import { supplierDialog, newPoDialog } from './supplyActions.js';

export const title = (app, { id }) => app.repo.get('suppliers', id)?.name || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const s = repo.get('suppliers', id);
  if (!s) return notFound(app);
  const parts = repo.where('parts', (p) => p.supplierId === s.id).sort((a, b) => a.partNumber.localeCompare(b.partNumber));
  const pos = repo.where('purchaseOrders', (po) => po.supplierId === s.id).sort((a, b) => b.number.localeCompare(a.number));
  const can = app.can('managePOs');
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/suppliers">${t('nav.suppliers')}</a>${icon('chevron-right', 12)}<span aria-current="page">${s.name}</span></nav>
  <div class="page-head"><div><h1>${s.name}</h1><div class="sub">${s.address}</div></div>
    <div class="page-actions">${can ? html`<button class="btn" type="button" data-action="edit" data-id="${s.id}">${icon('pencil', 16)}${t('profile.edit')}</button><button class="btn btn-primary" type="button" data-action="newPo" data-id="${s.id}">${icon('plus', 16)}${t('po.new')}</button>` : ''}</div></div>
  <div class="grid-2">
    ${card({ title: t('sup.contact'), icon: 'user', body: html`<dl class="dl">
      <dt>${t('sup.contact')}</dt><dd>${s.contact || '—'}</dd>
      <dt>${t('sup.phone')}</dt><dd>${s.phone ? html`<a href="tel:${s.phone.replace(/\s/g, '')}">${s.phone}</a>` : '—'}</dd>
      <dt>${t('sup.email')}</dt><dd>${s.email ? html`<a href="mailto:${s.email}">${s.email}</a>` : '—'}</dd>
      <dt>${t('sup.address')}</dt><dd>${s.address || '—'}</dd>
      <dt>${t('sup.notes')}</dt><dd>${s.notes || '—'}</dd>
      <dt>${t('sup.spend')}</dt><dd class="mono">${i18n.money(supplierSpend(repo, s.id))}</dd>
      <dt>${t('sup.openPos')}</dt><dd>${pos.filter((po) => OPEN_PO.includes(po.status)).length}</dd></dl>` })}
    ${card({ title: t('sup.parts'), icon: 'package', body: parts.length
      ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th class="num">${t('inv.qty')}</th></tr></thead><tbody>${parts.map((p) => {
        const q = partQty(repo, p.id);
        return html`<tr><td><a class="mono" href="#/parts/${p.id}">${p.partNumber}</a></td><td>${p.name}</td><td class="num">${q <= p.minQty ? lowBadge(app) : ''} ${q}</td></tr>`;
      })}</tbody></table></div>`
      : html`<div class="empty-state">—</div>` })}
  </div>
  ${card({ title: t('sup.history'), icon: 'shopping-cart', body: pos.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('po.number')}</th><th>${t('common.status')}</th><th>${t('po.orderDate')}</th><th>${t('po.expected')}</th><th class="num">${t('po.total')}</th></tr></thead><tbody>${pos.map((po) =>
      html`<tr><td><a class="mono" href="#/purchase-orders/${po.id}">${po.number}</a></td><td>${poStatusBadge(app, po.status)}</td><td>${i18n.date(po.orderDate)}</td><td>${i18n.date(po.expectedDate)}</td><td class="num">${i18n.money(poTotal(po))}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('sup.none')}</div>` })}
  <div style="height:var(--sp-4)"></div>
  ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.where('audit', (a) => a.entityId === s.id).sort(byAtDesc)) })}`;
}

export const actions = {
  edit: (app, el) => supplierDialog(app, app.repo.get('suppliers', el.dataset.id)),
  newPo: (app, el) => newPoDialog(app, { supplierId: el.dataset.id }),
};
