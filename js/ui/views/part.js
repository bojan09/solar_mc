import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { lowBadge, poStatusBadge } from '../components/poBadges.js';
import { notFound, userName, auditTimeline, byAtDesc } from './common.js';
import { partQty } from '../../domain/inventory.js';
import { reservationsOf } from '../../domain/workorders.js';
import { onOrderQty, reorderQty, lineOpen, OPEN_PO } from '../../domain/purchasing.js';
import { compatOf, usageHistory } from '../../domain/compat.js';
import { partDialog, receiveDialog, adjustDialog, newPoDialog, transferDialog, compatDialog } from './supplyActions.js';
import { activeWarehouses } from '../../domain/inventory.js';

export const title = (app, { id }) => app.repo.get('parts', id)?.name || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const p = repo.get('parts', id);
  if (!p) return notFound(app);
  const qty = partQty(repo, p.id);
  const low = qty <= p.minQty;
  const res = reservationsOf(repo, p.id);
  const reserved = res.reduce((s, r) => s + r.qty, 0);
  const sup = p.supplierId && repo.get('suppliers', p.supplierId);
  const buy = app.can('viewPurchasing'); // purchasing details (suppliers, POs) follow the module permission
  const moves = repo.where('stockMovements', (m) => m.partId === p.id).sort((a, b) => a.at.localeCompare(b.at));
  let bal = 0;
  const ledger = moves.map((m) => ({ ...m, balance: (bal += m.qty) })).reverse();
  const yearAgo = new Date(app.clock.today().getTime() - 365 * 86400000).toISOString();
  const issued12 = moves.filter((m) => (m.kind === 'issue' || m.kind === 'return') && m.at >= yearAgo).reduce((s, m) => s - m.qty, 0);
  const openPos = repo.where('purchaseOrders', (po) => OPEN_PO.includes(po.status) && po.lines.some((l) => l.partId === p.id && lineOpen(l) > 0));
  const ref = (m) => {
    if (m.workOrderId) { const w = repo.get('workOrders', m.workOrderId); return html`<a class="mono" href="#/work-orders/${m.workOrderId}">${w?.number}</a>`; }
    if (m.purchaseOrderId) { const po = repo.get('purchaseOrders', m.purchaseOrderId); return buy ? html`<a class="mono" href="#/purchase-orders/${m.purchaseOrderId}">${po?.number}</a>` : html`<span class="mono">${po?.number}</span>`; }
    return m.reason || '—';
  };
  const btns = [];
  if (app.can('managePOs') && sup) btns.push(html`<button class="btn" type="button" data-action="order" data-id="${p.id}">${icon('shopping-cart', 16)}${t('inv.order')}</button>`);
  if (app.can('manageInventory')) {
    btns.push(html`<button class="btn" type="button" data-action="transfer" data-id="${p.id}">${icon('arrow-right-left', 16)}${t('wh.transfer')}</button>`);
    btns.push(html`<button class="btn" type="button" data-action="adjust" data-id="${p.id}">${icon('sliders', 16)}${t('inv.adjust')}</button>`);
    btns.push(html`<button class="btn" type="button" data-action="edit" data-id="${p.id}">${icon('pencil', 16)}${t('profile.edit')}</button>`);
    btns.push(html`<button class="btn btn-primary" type="button" data-action="receive" data-id="${p.id}">${icon('arrow-down-to-line', 16)}${t('inv.receive')}</button>`);
  }
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/inventory">${t('nav.inventory')}</a>${icon('chevron-right', 12)}<span aria-current="page">${p.partNumber}</span></nav>
  <div class="page-head"><div><h1>${p.name}</h1><div class="sub"><span class="mono">${p.partNumber}</span>${pill(t(`inv.categories.${p.category}`), 'info')}${pill(t(`inv.crit.${p.criticality}`), 'neutral')}${low ? lowBadge(app) : ''}</div></div>
    <div class="page-actions">${btns}</div></div>
  <section class="kpi-grid">
    ${kpiTile({ label: t('inv.qty'), value: i18n.num(qty), icon: 'package', tone: low ? 'warn' : undefined })}
    ${kpiTile({ label: t('inv.reserved'), value: i18n.num(reserved), icon: 'clipboard-list' })}
    ${kpiTile({ label: t('inv.available'), value: i18n.num(qty - reserved), icon: 'check', tone: qty - reserved <= 0 ? 'warn' : undefined })}
    ${kpiTile({ label: t('inv.minQty'), value: i18n.num(p.minQty), icon: 'alert-triangle' })}
    ${kpiTile({ label: t('inv.onOrder'), value: i18n.num(onOrderQty(repo, p.id)), icon: 'truck' })}
    ${kpiTile({ label: t('inv.value'), value: i18n.money(qty * p.unitCost), icon: 'database' })}
    ${kpiTile({ label: t('inv.usage12'), value: i18n.num(issued12), icon: 'wrench' })}
  </section>
  <div class="grid-2">
    ${card({ title: t('po.details'), icon: 'file-text', body: html`<dl class="dl">
      <dt>${t('inv.partNumber')}</dt><dd class="mono">${p.partNumber}</dd>
      <dt>${t('common.manufacturer')}</dt><dd>${p.manufacturer || '—'}</dd>
      <dt>${t('inv.supplier')}</dt><dd>${sup ? (buy ? html`<a href="#/suppliers/${sup.id}">${sup.name}</a>` : sup.name) : '—'}</dd>
      <dt>${t('inv.location')}</dt><dd class="mono">${p.location || '—'}</dd>
      <dt>${t('inv.leadTime')}</dt><dd>${p.leadTimeDays}</dd>
      <dt>${t('inv.unitCost')}</dt><dd class="mono">${i18n.money(p.unitCost)}</dd>
      <dt>${t('inv.description')}</dt><dd>${p.description || '—'}</dd></dl>` })}
    ${!buy ? '' : card({ title: t('inv.openPos'), icon: 'truck', body: openPos.length
      ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('po.number')}</th><th>${t('common.status')}</th><th class="num">${t('po.open')}</th><th>${t('po.expected')}</th></tr></thead><tbody>${openPos.map((po) =>
        html`<tr><td><a class="mono" href="#/purchase-orders/${po.id}">${po.number}</a></td><td>${poStatusBadge(app, po.status)}</td><td class="num">${lineOpen(po.lines.find((l) => l.partId === p.id))}</td><td>${i18n.date(po.expectedDate)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty-state">${t('inv.noOpenPos')}</div>` })}
  </div>
  <div class="grid-2">
    ${card({ title: t('wh.byWarehouse'), icon: 'home', body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('wh.warehouse')}</th><th class="num">${t('inv.qty')}</th></tr></thead><tbody>${activeWarehouses(repo).map((w) =>
      html`<tr><td><a href="#/warehouses/${w.id}">${w.code}</a> · ${w.name}</td><td class="num mono">${i18n.num(partQty(repo, p.id, w.id))}</td></tr>`)}</tbody>
      <tfoot><tr><th>${t('common.total')}</th><th class="num mono">${i18n.num(qty)}</th></tr></tfoot></table></div>` })}
    ${compatCard(app, p)}
  </div>
  <div class="grid-2">${refsCard(app, p)}${usageCard(app, p)}</div>
  ${res.length ? card({ title: t('inv.reservations'), icon: 'clipboard-list', body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('wo.number')}</th><th>${t('wo.title')}</th><th>${t('common.status')}</th><th class="num">${t('inv.reserved')}</th></tr></thead><tbody>${res.map((r) =>
    html`<tr><td><a class="mono" href="#/work-orders/${r.wo.id}">${r.wo.number}</a></td><td>${r.wo.title}</td><td>${t(`wo.status.${r.wo.status}`)}</td><td class="num">${i18n.num(r.qty)}</td></tr>`)}</tbody></table></div>` }) : ''}
  ${card({ title: t('inv.ledger'), icon: 'activity', flush: true, body: html`<div class="table-wrap"><table class="dt" id="ledger"><thead><tr><th>${t('common.date')}</th><th>${t('common.type')}</th><th>${t('wh.warehouse')}</th><th class="num">${t('common.quantity')}</th><th class="num">${t('inv.balance')}</th><th>${t('inv.reference')}</th><th>${t('common.user')}</th></tr></thead><tbody>${ledger.map((m) =>
    html`<tr><td>${i18n.dateTime(m.at)}</td><td>${t(`inv.kinds.${m.kind}`)}</td><td class="mono small">${repo.get('warehouses', m.warehouseId)?.code || ''}</td><td class="num ${m.qty > 0 ? 'qty-pos' : 'qty-neg'}">${m.qty > 0 ? '+' : ''}${m.qty}</td><td class="num">${m.balance}</td><td>${ref(m)}</td><td>${userName(app, m.createdBy)}</td></tr>`)}</tbody></table></div>` })}
  <div style="height:var(--sp-4)"></div>
  ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.where('audit', (a) => a.entityId === p.id).sort(byAtDesc)) })}`;
}

const TONE = { confirmed: 'ok', unverified: 'warn', incompatible: 'danger' };
function compatCard(app, p) {
  const { t, repo } = app;
  const rows = compatOf(repo, p);
  const manage = app.can('manageInventory');
  const others = repo.all('models').filter((m) => !rows.some((r) => r.modelId === m.id)).sort((a, b) => `${a.manufacturer}${a.model}`.localeCompare(`${b.manufacturer}${b.model}`));
  const list = rows.length ? html`<ul class="plain-list compat-list">${rows.map((r) => html`<li data-compat="${r.modelId}"><a href="#/models/${r.modelId}">${r.model.manufacturer} ${r.model.model}</a> ${pill(t(`compat.status.${r.status}`), TONE[r.status])}${r.source ? html` <span class="muted small">${t('compat.source')}: ${r.source}</span>` : ''}
    ${manage ? html`<span class="btn-row">${r.status !== 'confirmed' ? html`<button class="btn btn-sm" type="button" data-action="compatSet" data-part="${p.id}" data-model="${r.modelId}" data-status="confirmed">${t('compat.confirm')}</button>` : ''}${r.status !== 'incompatible' ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="compatSet" data-part="${p.id}" data-model="${r.modelId}" data-status="incompatible">${t('compat.markIncompatible')}</button>` : ''}<button class="btn btn-sm btn-ghost" type="button" data-action="compatRemove" data-part="${p.id}" data-model="${r.modelId}">${t('common.delete')}</button></span>` : ''}</li>`)}</ul>` : html`<p class="muted">${t('compat.none')}</p>`;
  const add = manage && others.length ? html`<form class="toolbar" data-submit="compatAdd" data-part="${p.id}"><select class="select" name="modelId">${others.map((m) => html`<option value="${m.id}">${m.manufacturer} ${m.model}</option>`)}</select><button class="btn btn-sm" type="submit">${t('compat.addUnverified')}</button></form>` : '';
  return card({ title: t('wh.compatible'), icon: 'cpu', body: html`${list}${add}<p class="muted small">${t('compat.help')}</p>` });
}
function refsCard(app, p) {
  const { t, repo } = app;
  const reps = (p.replacementPartIds || []).map((id) => repo.get('parts', id)).filter(Boolean);
  const replaces = repo.where('parts', (x) => (x.replacementPartIds || []).includes(p.id));
  const specs = p.specs || [];
  return card({ title: t('compat.refs'), icon: 'repeat', body: html`<h3 class="sub-h">${t('compat.replacements')}</h3>${reps.length ? html`<ul class="plain-list">${reps.map((x) => html`<li><a class="mono" href="#/parts/${x.id}">${x.partNumber}</a> ${x.name}</li>`)}</ul>` : html`<p class="muted">—</p>`}
    <h3 class="sub-h">${t('compat.replaces')}</h3>${replaces.length ? html`<ul class="plain-list">${replaces.map((x) => html`<li><a class="mono" href="#/parts/${x.id}">${x.partNumber}</a> ${x.name}</li>`)}</ul>` : html`<p class="muted">—</p>`}
    <h3 class="sub-h">${t('compat.specs')}</h3>${specs.length ? html`<dl class="dl">${specs.map((x) => html`<dt>${x.k}</dt><dd>${x.v}</dd>`)}</dl>` : html`<p class="muted">—</p>`}` });
}
function usageCard(app, p) {
  const { t, repo, i18n } = app;
  const u = usageHistory(repo, p.id);
  return card({ title: t('compat.usage'), icon: 'wrench', flush: true, body: u.length ? html`<div class="table-wrap"><table class="dt"><tbody>${u.slice(0, 25).map((x) => html`<tr data-usage="${x.wo.id}"><td><a class="mono" href="#/work-orders/${x.wo.id}">${x.wo.number}</a></td><td>${x.wo.title}</td><td class="nowrap">${i18n.date(x.wo.completedAt || x.wo.reportedAt)}</td><td class="num">${i18n.num(x.qty)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('compat.noUsage')}</p>` });
}

export const actions = {
  compatSet(app, el) {
    const status = el.dataset.status;
    (async () => {
      const v = status === 'confirmed' ? await app.form({ title: app.t('compat.confirm'), submitLabel: app.t('compat.confirm'), fields: [{ name: 'source', label: app.t('compat.source'), required: true, help: app.t('compat.sourceHelp') }] }) : { source: app.t('compat.byOwner') };
      if (v) app.run('compat.set', { partId: el.dataset.part, modelId: el.dataset.model, status, source: v.source });
    })();
  },
  compatRemove(app, el) { app.run('compat.remove', { partId: el.dataset.part, modelId: el.dataset.model }); },
  compatAdd(app, form) { app.run('compat.set', { partId: form.dataset.part, modelId: new FormData(form).get('modelId'), status: 'unverified' }); },
  receive: (app, el) => receiveDialog(app, el.dataset.id),
  adjust: (app, el) => adjustDialog(app, el.dataset.id),
  transfer: (app, el) => transferDialog(app, el.dataset.id),
  compat: (app, el) => compatDialog(app, el.dataset.id),
  edit: (app, el) => partDialog(app, app.repo.get('parts', el.dataset.id)),
  order(app, el) {
    const p = app.repo.get('parts', el.dataset.id);
    newPoDialog(app, { supplierId: p.supplierId, lines: [{ partId: p.id, qty: reorderQty(app.repo, p), unitPrice: p.unitCost }] });
  },
};
