import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { needsReplenishment, valuation, consumption } from '../../domain/replenishment.js';
import { userName } from './common.js';

// V4.14 internal replenishment: what is low, requests and their approval, valuation, consumption. Nothing is ordered automatically.
export const title = (app) => app.t('rep4.title');
const TABS = ['needs', 'requests', 'valuation', 'consumption'];
const TONE = { pending: 'warn', approved: 'info', rejected: 'danger', converted: 'ok' };

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const tab = TABS.includes(q.tab) ? q.tab : 'needs';
  const manage = app.can('managePOs');
  const needs = needsReplenishment(repo);
  const reqs = repo.all('purchaseRequests').sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const nav = html`<nav class="tabs" aria-label="${t('rep4.title')}">${TABS.map((k) => html`<a href="#/replenishment?tab=${k}" ${k === tab ? 'aria-current="page"' : ''}>${t(`rep4.tab.${k}`)}${k === 'needs' ? ` (${needs.length})` : k === 'requests' ? ` (${reqs.filter((r) => r.status === 'pending').length})` : ''}</a>`)}</nav>`;
  let body;
  if (tab === 'needs') {
    body = card({ title: t('rep4.tab.needs'), icon: 'alert-triangle', flush: true, body: needs.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th class="num">${t('inv.qty')}</th><th class="num">${t('inv.minQty')}</th><th class="num">${t('inv.onOrder')}</th><th class="num">${t('rep4.suggested')}</th><th>${t('inv.supplier')}</th><th></th></tr></thead><tbody>${needs.map((x) => html`<tr data-need="${x.part.id}"><td><a class="mono" href="#/parts/${x.part.id}">${x.part.partNumber}</a></td><td>${x.part.name} ${pill(t(`inv.crit.${x.part.criticality}`), 'neutral')}</td><td class="num">${i18n.num(x.qty)}</td><td class="num">${i18n.num(x.part.minQty)}</td><td class="num">${i18n.num(x.onOrder)}</td><td class="num">${i18n.num(x.suggested)}</td><td>${x.part.supplierId ? repo.get('suppliers', x.part.supplierId)?.name : '—'}</td>
      <td>${x.request ? pill(t(`rep4.status.${x.request.status}`), TONE[x.request.status]) : manage ? html`<button class="btn btn-sm" type="button" data-action="prCreate" data-part="${x.part.id}" data-qty="${x.suggested}">${t('rep4.request')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('rep4.noneLow')}</p>` });
  } else if (tab === 'requests') {
    body = card({ title: t('rep4.tab.requests'), icon: 'clipboard-list', flush: true, body: reqs.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('sup.number')}</th><th>${t('inv.partNumber')}</th><th class="num">${t('common.quantity')}</th><th class="num">${t('rep4.estCost')}</th><th>${t('kb.statusCol')}</th><th>${t('rep4.requestedBy')}</th><th></th></tr></thead><tbody>${reqs.map((r) => { const p = repo.get('parts', r.partId); return html`<tr data-pr="${r.id}"><td class="mono">${r.number}</td><td><a href="#/parts/${r.partId}">${p?.name}</a><div class="muted small">${r.reason}</div></td><td class="num">${i18n.num(r.qty)}</td><td class="num">${i18n.money(r.qty * r.estUnitCost)}</td><td>${pill(t(`rep4.status.${r.status}`), TONE[r.status])}${r.decisionNote ? html`<div class="muted small">${r.decisionNote}</div>` : ''}</td><td>${userName(app, r.requestedBy)}<div class="muted small">${i18n.date(r.requestedAt)}</div></td>
      <td class="nowrap">${manage && r.status === 'pending' ? html`<button class="btn btn-sm btn-primary" type="button" data-action="prDecide" data-id="${r.id}" data-decision="approved">${t('common.approve')}</button> <button class="btn btn-sm" type="button" data-action="prDecide" data-id="${r.id}" data-decision="rejected">${t('common.reject')}</button>` : ''}${manage && r.status === 'approved' ? html`<button class="btn btn-sm btn-primary" type="button" data-action="prToPo" data-id="${r.id}">${t('rep4.toPo')}</button>` : ''}${r.poId ? html`<a class="btn btn-sm" href="#/purchase-orders/${r.poId}">${repo.get('purchaseOrders', r.poId)?.number}</a>` : ''}</td></tr>`; })}</tbody></table></div><p class="muted small" style="padding:12px 16px">${t('rep4.noAuto')}</p>` : html`<p class="muted" style="padding:16px">${t('rep4.noRequests')}</p>` });
  } else if (tab === 'valuation') {
    const v = valuation(repo);
    body = html`${card({ title: t('rep4.total'), icon: 'database', body: html`<p class="kpi-value" data-total>${i18n.money(v.total)}</p><p class="muted small">${t('rep4.valuationNote')}</p>` })}<div class="grid-2">${card({ title: t('rep4.byWarehouse'), icon: 'package', flush: true, body: html`<div class="table-wrap"><table class="dt"><tbody>${v.byWarehouse.map((x) => html`<tr><td>${x.warehouse.code} · ${x.warehouse.name}</td><td class="num">${i18n.money(x.value)}</td></tr>`)}</tbody></table></div>` })}${card({ title: t('rep4.byCategory'), icon: 'layers', flush: true, body: html`<div class="table-wrap"><table class="dt"><tbody>${v.byCategory.map((x) => html`<tr><td>${t(`inv.categories.${x.category}`)}</td><td class="num">${i18n.money(x.value)}</td></tr>`)}</tbody></table></div>` })}</div>`;
  } else {
    const from = q.from || '', to = q.to || '';
    const rows = consumption(repo, from, to);
    body = html`<div class="toolbar"><label><span class="sr-only">${t('ov.from')}</span><input class="input" type="date" id="cs-from" data-change="csFilter" data-key="from" value="${from}"></label><label><span class="sr-only">${t('ov.to')}</span><input class="input" type="date" id="cs-to" data-change="csFilter" data-key="to" value="${to}"></label></div>
      ${card({ title: t('rep4.tab.consumption'), icon: 'wrench', flush: true, body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th class="num">${t('common.quantity')}</th><th class="num">${t('rep4.orders')}</th><th class="num">${t('rep4.cost')}</th></tr></thead><tbody>${rows.map((x) => html`<tr data-cons="${x.partId}"><td><a class="mono" href="#/parts/${x.partId}">${x.part.partNumber}</a></td><td>${x.part.name}</td><td class="num">${i18n.num(x.qty)}</td><td class="num">${i18n.num(x.wos)}</td><td class="num">${i18n.money(x.cost)}</td></tr>`)}</tbody></table></div><p class="muted small" style="padding:12px 16px">${t('rep4.consNote')}</p>` : html`<p class="muted" style="padding:16px">${t('common.noResults')}</p>` })}`;
  }
  return html`<div class="page-head"><div><h1>${t('rep4.title')}</h1><div class="sub">${t('rep4.sub')}</div></div></div>${nav}${body}`;
}

export const actions = {
  async prCreate(app, el) {
    const v = await app.form({ title: app.t('rep4.request'), submitLabel: app.t('rep4.request'), fields: [{ name: 'qty', label: app.t('common.quantity'), type: 'number', value: el.dataset.qty, required: true }, { name: 'reason', label: app.t('common.reason'), required: true, value: app.t('rep4.lowReason') }] });
    if (v) { const r = app.run('pr.create', { partId: el.dataset.part, qty: Number(v.qty), reason: v.reason }); if (r.ok) app.toast(r.result.number); }
  },
  async prDecide(app, el) {
    const rej = el.dataset.decision === 'rejected';
    const v = await app.form({ title: app.t(rej ? 'common.reject' : 'common.approve'), danger: rej, submitLabel: app.t(rej ? 'common.reject' : 'common.approve'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea', required: rej }] });
    if (v) app.run('pr.decide', { requestId: el.dataset.id, decision: el.dataset.decision, note: v.note });
  },
  prToPo(app, el) { const r = app.run('pr.toPo', { requestId: el.dataset.id }); if (r.ok) { app.toast(app.t('rep4.draftCreated', { number: r.result.poNumber })); location.hash = `#/purchase-orders/${r.result.poId}`; } },
  csFilter(app, el) { const q = new URLSearchParams((location.hash.split('?')[1]) || ''); q.set('tab', 'consumption'); if (el.value) q.set(el.dataset.key, el.value); else q.delete(el.dataset.key); location.hash = `#/replenishment?${q.toString()}`; },
};
