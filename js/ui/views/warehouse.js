import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { notFound } from './common.js';
import { partQty } from '../../domain/inventory.js';

export const title = (app, { id }) => app.repo.get('warehouses', id)?.code || app.t('wh.title');

// One warehouse: details and the parts it holds (stock derived from its own movements).
export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const w = repo.get('warehouses', id);
  if (!w) return notFound(app);
  const site = w.siteId ? repo.get('positions', w.siteId) : null;
  const stock = repo.all('parts').map((p) => ({ p, q: partQty(repo, p.id, w.id) })).filter((x) => x.q !== 0).sort((a, b) => a.p.partNumber.localeCompare(b.p.partNumber));
  const value = stock.reduce((s, x) => s + x.q * x.p.unitCost, 0);
  const edit = app.can('manageInventory') ? html`<button class="btn" type="button" data-action="editWarehouse" data-id="${w.id}">${icon('pencil', 16)}${t('common.edit')}</button>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/inventory?tab=warehouses">${t('wh.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${w.code}</span></nav>
  <div class="page-head"><div><h1>${w.name}</h1><div class="sub"><span class="mono">${w.code}</span>${pill(t(`wh.kinds.${w.kind}`), 'info')}${w.active ? '' : pill(t('wh.inactive'), 'neutral')}</div></div><div class="page-actions">
    <a class="btn" href="#/inventory?tab=movements&wh=${w.id}">${icon('activity', 16)}${t('wh.tabs.movements')}</a>${edit}</div></div>
  <div class="grid-2">${card({ title: t('common.details'), icon: 'home', body: html`<dl class="dl"><dt>${t('common.site')}</dt><dd>${site ? html`<a href="#/sites/${site.id}">${site.code} · ${site.name}</a>` : '—'}</dd>
    <dt>${t('wh.address')}</dt><dd>${w.address || '—'}</dd><dt>${t('inv.value')}</dt><dd class="mono">${i18n.money(value)}</dd><dt>${t('inv.parts')}</dt><dd>${i18n.num(stock.length)}</dd></dl>` })}</div>
  ${card({ title: t('wh.stock'), icon: 'package', body: stock.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th>${t('inv.location')}</th><th class="num">${t('inv.qty')}</th><th class="num">${t('inv.value')}</th></tr></thead><tbody>
    ${stock.map(({ p, q }) => html`<tr><td><a class="mono" href="#/parts/${p.id}">${p.partNumber}</a></td><td>${p.name}</td><td class="mono small">${p.location || ''}</td><td class="num mono">${i18n.num(q)}</td><td class="num">${i18n.money(q * p.unitCost)}</td></tr>`)}</tbody></table></div>` : html`<div class="empty-state">${t('wh.empty')}</div>` })}`;
}

export const actions = {
  async editWarehouse(app, el) {
    const { t } = app;
    const w = app.repo.get('warehouses', el.dataset.id);
    const fields = [{ name: 'name', label: t('common.name'), required: true, value: w.name }, { name: 'address', label: t('wh.address'), value: w.address || '' }];
    if (w.kind !== 'central') fields.push({ name: 'active', label: t('common.status'), type: 'select', value: w.active ? 'yes' : 'no', options: [{ value: 'yes', label: t('wh.active') }, { value: 'no', label: t('wh.inactive') }] });
    const v = await app.form({ title: `${t('common.edit')} · ${w.code}`, fields });
    if (!v) return;
    const changes = { name: v.name, address: v.address };
    if ('active' in v) changes.active = v.active === 'yes';
    if (app.run('warehouse.update', { warehouseId: w.id, changes }).ok) app.toast(t('wo.saved'));
  },
};
