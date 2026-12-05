import { html } from '../html.js';
import { icon } from '../icons.js';
import { kpiTile } from '../components/cards.js';
import { dataTable } from '../components/table.js';
import { lowBadge } from '../components/poBadges.js';
import { partQty, activeWarehouses, MOVEMENT_KINDS, consumption } from '../../domain/inventory.js';
import { tabsNav } from '../components/tabs.js';
import { card } from '../components/cards.js';
import { deliverCsv } from '../exportFile.js';
import { userName } from './common.js';
import { reservedQty } from '../../domain/workorders.js';
import { onOrderQty, INBOUND_PO, lineOpen } from '../../domain/purchasing.js';
import { CATEGORIES, partDialog, orderLowStock } from './supplyActions.js';

let chip = 'all';
let cat = '';
let lastQuery = null;

export const title = (app) => app.t('nav.inventory');

const TABS = ['parts', 'warehouses', 'movements', 'consumption'];
export function render(app, _, query) {
  const tab = TABS.includes(query.tab) ? query.tab : 'parts';
  const { t } = app;
  const tabs = tabsNav(TABS.map((k) => [k, t(`wh.tabs.${k}`)]), tab, '#/inventory');
  if (tab === 'warehouses') return html`${head(app)}${tabs}${warehousesTab(app)}`;
  if (tab === 'movements') return html`${head(app)}${tabs}${movementsTab(app, query)}`;
  if (tab === 'consumption') return html`${head(app)}${tabs}${consumptionTab(app, query)}`;
  return partsTab(app, query, tabs);
}
const head = (app) => html`<div class="page-head"><div><h1>${app.t('nav.inventory')}</h1><div class="sub">${app.t('inv.sub')}</div></div></div>`;

function partsTab(app, query, tabs) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; chip = query.filter === 'low' ? 'low' : 'all'; cat = ''; app.tableState('inventory', { sort: 'partNumber' }).page = 1; }
  const whId = activeWarehouses(repo).some((w) => w.id === query.wh) ? query.wh : '';
  const all = repo.all('parts').map((p) => {
    const qty = partQty(repo, p.id, whId || null);
    const reserved = reservedQty(repo, p.id);
    return { ...p, qty, reserved, available: qty - reserved, onOrder: onOrderQty(repo, p.id), value: qty * p.unitCost, low: qty <= p.minQty, supplier: repo.get('suppliers', p.supplierId)?.name || '' };
  });
  const lowCount = all.filter((r) => r.low).length;
  const rows = all.filter((r) => (chip === 'all' || r.low) && (!cat || r.category === cat));
  const onOrderValue = repo.where('purchaseOrders', (po) => INBOUND_PO.includes(po.status)).reduce((s, po) => s + po.lines.reduce((a, l) => a + lineOpen(l) * l.unitPrice, 0), 0);
  const cols = [
    { key: 'partNumber', label: t('inv.partNumber'), render: (r) => html`<a class="mono" href="#/parts/${r.id}">${r.partNumber}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'category', priority: 2, label: t('inv.category'), text: (r) => t(`inv.categories.${r.category}`) },
    { key: 'qty', label: t('inv.qty'), num: true, render: (r) => html`<span class="nowrap">${r.low ? lowBadge(app) : ''} <span class="mono">${i18n.num(r.qty)}</span></span>` },
    { key: 'reserved', priority: 3, label: t('inv.reserved'), num: true, render: (r) => (r.reserved ? i18n.num(r.reserved) : '—') },
    { key: 'available', label: t('inv.available'), num: true, render: (r) => html`<span class="mono${r.available < 0 ? ' err' : ''}">${i18n.num(r.available)}</span>` },
    { key: 'minQty', label: t('inv.minQty'), num: true },
    { key: 'onOrder', priority: 3, label: t('inv.onOrder'), num: true, render: (r) => (r.onOrder ? i18n.num(r.onOrder) : '—') },
    { key: 'unitCost', priority: 2, label: t('inv.unitCost'), num: true, render: (r) => i18n.money(r.unitCost) },
    { key: 'value', priority: 2, label: t('inv.value'), num: true, render: (r) => i18n.money(r.value) },
    { key: 'location', priority: 3, label: t('inv.location') },
    { key: 'supplier', priority: 3, label: t('inv.supplier') },
  ];
  const toolbar = html`<label><span class="sr-only">${t('wh.warehouse')}</span><select class="select" id="inv-wh" data-change="wh"><option value="">${t('wh.allWarehouses')}</option>${activeWarehouses(repo).map((w) =>
    html`<option value="${w.id}" ${w.id === whId ? 'selected' : ''}>${w.code} · ${w.name}</option>`)}</select></label><label><span class="sr-only">${t('inv.category')}</span><select class="select" id="inv-cat" data-change="cat"><option value="">${t('inv.allCategories')}</option>${CATEGORIES.filter((c) => all.some((r) => r.category === c)).map((c) =>
    html`<option value="${c}" ${c === cat ? 'selected' : ''}>${t(`inv.categories.${c}`)}</option>`)}</select></label>`;
  return html`<div class="page-head"><div><h1>${t('nav.inventory')}</h1><div class="sub">${t('inv.sub')}</div></div>
    <div class="page-actions">
      ${app.can('managePOs') ? html`<button class="btn" type="button" data-action="orderLow">${icon('shopping-cart', 16)}${t('inv.fromLow')}</button>` : ''}
      ${app.can('manageInventory') ? html`<button class="btn btn-primary" type="button" data-action="newPart">${icon('plus', 16)}${t('inv.newPart')}</button>` : ''}
    </div></div>${tabs}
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

// ---- Warehouses ----
function warehousesTab(app) {
  const { repo, t, i18n } = app;
  const value = (w) => repo.all('parts').reduce((s, p) => s + partQty(repo, p.id, w.id) * p.unitCost, 0);
  const rows = repo.all('warehouses').sort((a, b) => (a.kind === 'central' ? -1 : b.kind === 'central' ? 1 : a.code.localeCompare(b.code)));
  const add = app.can('manageInventory') ? html`<button class="btn btn-primary btn-sm" type="button" data-action="newWarehouse">${icon('plus', 14)}${t('wh.new')}</button>` : '';
  return card({ title: t('wh.title'), icon: 'home', actions: add, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.code')}</th><th>${t('common.name')}</th><th>${t('wh.kind')}</th><th>${t('common.site')}</th><th class="num">${t('inv.value')}</th><th>${t('common.status')}</th></tr></thead><tbody>
    ${rows.map((w) => html`<tr><td><a class="mono" href="#/warehouses/${w.id}">${w.code}</a></td><td>${w.name}</td><td>${t(`wh.kinds.${w.kind}`)}</td><td>${w.siteId ? repo.get('positions', w.siteId)?.code : '—'}</td><td class="num">${i18n.money(value(w))}</td><td>${w.active ? t('wh.active') : t('wh.inactive')}</td></tr>`)}</tbody></table></div>` });
}

// ---- Movements register ----
const MV_PAGE = 50;
let mvPage = 1;
function mvFilter(app, q) {
  return app.repo.all('stockMovements').filter((m) => (!q.kind || m.kind === q.kind) && (!q.wh || m.warehouseId === q.wh) && (!q.part || m.partId === q.part)
    && (!q.from || String(m.at).slice(0, 10) >= q.from) && (!q.to || String(m.at).slice(0, 10) <= q.to)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function ref(app, m) {
  const { repo } = app;
  if (m.workOrderId) return html`<a class="mono" href="#/work-orders/${m.workOrderId}">${repo.get('workOrders', m.workOrderId)?.number || ''}</a>${m.equipmentId ? html` · <a class="mono" href="#/units/${m.equipmentId}">${repo.get('equipment', m.equipmentId)?.assetCode || ''}</a>` : ''}`;
  if (m.purchaseOrderId) return html`<span class="mono">${repo.get('purchaseOrders', m.purchaseOrderId)?.number || ''}</span>`;
  return m.reason || '—';
}
function movementsTab(app, query) {
  const { repo, t, i18n } = app;
  const q = { kind: MOVEMENT_KINDS.includes(query.kind) ? query.kind : '', wh: query.wh || '', part: query.part || '', from: query.from || '', to: query.to || '' };
  const rows = mvFilter(app, q);
  const pages = Math.max(1, Math.ceil(rows.length / MV_PAGE));
  if (mvPage > pages) mvPage = pages;
  const view = rows.slice((mvPage - 1) * MV_PAGE, mvPage * MV_PAGE);
  const parts = repo.all('parts').sort((a, b) => a.partNumber.localeCompare(b.partNumber));
  const sel = (k, opts, all) => html`<select class="select" id="mv-${k}" data-change="mvFilter" data-k="${k}" aria-label="${t(`wh.filter.${k}`)}"><option value="">${all}</option>${opts.map(([v, l]) => html`<option value="${v}" ${v === q[k] ? 'selected' : ''}>${l}</option>`)}</select>`;
  const filters = html`<div class="wo-filters">${sel('kind', MOVEMENT_KINDS.map((k) => [k, t(`inv.kinds.${k}`)]), t('wh.allKinds'))}${sel('wh', activeWarehouses(repo).map((w) => [w.id, w.code]), t('wh.allWarehouses'))}
    ${sel('part', parts.map((p) => [p.id, `${p.partNumber} · ${p.name}`]), t('wh.allParts'))}
    <input class="input" type="date" id="mv-from" data-change="mvFilter" data-k="from" value="${q.from}" aria-label="${t('wh.filter.from')}"><input class="input" type="date" id="mv-to" data-change="mvFilter" data-k="to" value="${q.to}" aria-label="${t('wh.filter.to')}">
    ${app.can('exportData') ? html`<button class="btn" type="button" data-action="mvCsv">${icon('download', 16)}CSV</button>` : ''}</div>`;
  const table = rows.length ? html`<div class="table-wrap"><table class="dt" id="movements"><thead><tr><th>${t('common.date')}</th><th>${t('common.type')}</th><th>${t('inv.partNumber')}</th><th>${t('wh.warehouse')}</th><th class="num">${t('common.quantity')}</th><th class="num">${t('common.amount')}</th><th>${t('inv.reference')}</th><th>${t('common.user')}</th></tr></thead><tbody>
    ${view.map((m) => { const p = repo.get('parts', m.partId); return html`<tr><td class="nowrap">${i18n.dateTime(m.at)}</td><td>${t(`inv.kinds.${m.kind}`)}</td><td><a class="mono" href="#/parts/${m.partId}">${p?.partNumber || ''}</a></td><td class="mono small">${repo.get('warehouses', m.warehouseId)?.code || ''}</td>
      <td class="num ${m.qty > 0 ? 'qty-pos' : 'qty-neg'}">${m.qty > 0 ? '+' : ''}${m.qty}</td><td class="num">${i18n.money(m.qty * (m.unitCost || 0))}</td><td>${ref(app, m)}</td><td>${userName(app, m.createdBy)}</td></tr>`; })}</tbody></table></div>
    ${pages > 1 ? html`<div class="btn-row pager"><button class="btn btn-sm" type="button" data-action="mvPage" data-p="${mvPage - 1}" ${mvPage <= 1 ? 'disabled' : ''}>${icon('chevron-left', 14)}</button><span class="muted small">${t('imp.page', { p: mvPage, n: pages })}</span><button class="btn btn-sm" type="button" data-action="mvPage" data-p="${mvPage + 1}" ${mvPage >= pages ? 'disabled' : ''}>${icon('chevron-right', 14)}</button></div>` : ''}`
    : html`<div class="empty-state">${t('wh.noMovements')}</div>`;
  return card({ title: t('wh.tabs.movements'), icon: 'activity', actions: html`<span class="muted small">${t('qr.matching', { n: i18n.num(rows.length) })}</span>`, body: html`${filters}${table}` });
}

// ---- Consumption report ----
function consumptionTab(app, query) {
  const { repo, t, i18n } = app;
  const today = app.clock.todayIso();
  const q = { from: query.from || `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`, to: query.to || today, site: query.site || '', by: ['part', 'site', 'model'].includes(query.by) ? query.by : 'part' };
  const rows = consumption(repo, { from: q.from, to: q.to, siteId: q.site || null, groupBy: q.by });
  const label = (r) => {
    if (q.by === 'site') { const s = repo.get('positions', r.key); return s ? html`<a href="#/sites/${s.id}">${s.code} · ${s.name}</a>` : '—'; }
    if (q.by === 'model') { const m = repo.get('models', r.key); return m ? html`<a href="#/models/${m.id}">${m.manufacturer} ${m.model}</a>` : t('wh.noUnit'); }
    const p = repo.get('parts', r.key); return p ? html`<a class="mono" href="#/parts/${p.id}">${p.partNumber}</a> · ${p.name}` : '—';
  };
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const total = rows.reduce((s, r) => s + r.value, 0);
  const filters = html`<div class="wo-filters">
    <input class="input" type="date" id="cn-from" data-change="cnFilter" data-k="from" value="${q.from}" aria-label="${t('wh.filter.from')}"><input class="input" type="date" id="cn-to" data-change="cnFilter" data-k="to" value="${q.to}" aria-label="${t('wh.filter.to')}">
    <select class="select" id="cn-site" data-change="cnFilter" data-k="site" aria-label="${t('common.site')}"><option value="">${t('dash.allSites')}</option>${sites.map((s) => html`<option value="${s.id}" ${s.id === q.site ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select>
    <select class="select" id="cn-by" data-change="cnFilter" data-k="by" aria-label="${t('wh.groupBy')}">${['part', 'site', 'model'].map((b) => html`<option value="${b}" ${b === q.by ? 'selected' : ''}>${t(`wh.by.${b}`)}</option>`)}</select>
    ${app.can('exportData') ? html`<button class="btn" type="button" data-action="cnCsv">${icon('download', 16)}CSV</button>` : ''}</div>`;
  return card({ title: t('wh.tabs.consumption'), icon: 'wrench', actions: html`<span class="muted small">${t('common.total')}: <b>${i18n.money(total)}</b></span>`, body: html`${filters}
    ${rows.length ? html`<div class="table-wrap"><table class="dt" id="consumption"><thead><tr><th>${t(`wh.by.${q.by}`)}</th><th class="num">${t('common.quantity')}</th><th class="num">${t('inv.value')}</th><th class="num">${t('wh.woCount')}</th></tr></thead><tbody>
      ${rows.map((r) => html`<tr><td>${label(r)}</td><td class="num mono">${i18n.num(r.qty)}</td><td class="num">${i18n.money(r.value)}</td><td class="num">${i18n.num(r.wos)}</td></tr>`)}</tbody></table></div>` : html`<div class="empty-state">${t('wh.noConsumption')}</div>`}
    <p class="muted small">${t('wh.consumptionHelp')}</p>` });
}

const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const setQuery = (app, k, v) => { const q = curQuery(); q[k] = v; app.navigate(`#/inventory?${new URLSearchParams(Object.entries(q).filter(([, x]) => x))}`); };

export const actions = {
  wh(app, el) { app.tableState('inventory').page = 1; setQuery(app, 'wh', el.value); },
  mvFilter(app, el) { mvPage = 1; setQuery(app, el.dataset.k, el.value); },
  mvPage(app, el) { mvPage = Math.max(1, Number(el.dataset.p)); app.renderMain(); },
  cnFilter(app, el) { setQuery(app, el.dataset.k, el.value); },
  mvCsv(app) {
    const { repo, t } = app;
    const q = curQuery();
    const rows = mvFilter(app, { kind: q.kind || '', wh: q.wh || '', part: q.part || '', from: q.from || '', to: q.to || '' });
    deliverCsv(app, 'stock-movements.csv', [['date', 'kind', 'partNumber', 'part', 'warehouse', 'qty', 'unitCost', 'workOrder', 'asset', 'position', 'plant', 'purchaseOrder', 'reason', 'user'],
      ...rows.map((m) => { const p = repo.get('parts', m.partId); return [m.at, t(`inv.kinds.${m.kind}`), p?.partNumber, p?.name, repo.get('warehouses', m.warehouseId)?.code, m.qty, m.unitCost,
        repo.get('workOrders', m.workOrderId)?.number || '', repo.get('equipment', m.equipmentId)?.assetCode || '', repo.get('positions', m.positionId)?.code || '', repo.get('positions', m.siteId)?.code || '', repo.get('purchaseOrders', m.purchaseOrderId)?.number || '', m.reason || '', userName(app, m.createdBy)]; })]);
  },
  cnCsv(app) {
    const { repo, t } = app;
    const today = app.clock.todayIso();
    const q = curQuery();
    const by = ['part', 'site', 'model'].includes(q.by) ? q.by : 'part';
    const rows = consumption(repo, { from: q.from || `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`, to: q.to || today, siteId: q.site || null, groupBy: by });
    const name = (k) => (by === 'site' ? repo.get('positions', k)?.code : by === 'model' ? (repo.get('models', k) ? `${repo.get('models', k).manufacturer} ${repo.get('models', k).model}` : t('wh.noUnit')) : repo.get('parts', k)?.partNumber) || k;
    deliverCsv(app, `consumption-${by}.csv`, [[by, 'qty', 'value', 'workOrders'], ...rows.map((r) => [name(r.key), r.qty, r.value, r.wos])]);
  },
  async newWarehouse(app) {
    const { t, repo } = app;
    const v = await app.form({ title: t('wh.new'), fields: [
      { name: 'code', label: t('common.code'), required: true, help: 'WH-SK02' },
      { name: 'name', label: t('common.name'), required: true },
      { name: 'siteId', label: t('common.site'), type: 'select', required: true, placeholder: t('common.choose'), options: repo.where('positions', (p) => p.kind === 'site').map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` })) },
      { name: 'address', label: t('wh.address') },
    ] });
    if (v && app.run('warehouse.create', { ...v, kind: 'site' }).ok) app.toast(t('wo.saved'));
  },
  chip(app, el) { chip = el.dataset.chip; app.tableState('inventory').page = 1; app.renderMain(); },
  cat(app, el) { cat = el.value; app.tableState('inventory').page = 1; app.renderMain(); },
  newPart: (app) => partDialog(app),
  orderLow: (app) => orderLowStock(app),
};
