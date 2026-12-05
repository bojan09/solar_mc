import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { icon } from '../icons.js';
import { CATEGORIES, typeName } from '../../domain/catalog.js';
import { LIFECYCLE_STATES, warrantyState } from '../../domain/lifecycle.js';
import { warrantyBadge } from './lifecycleBadges.js';
import { registerDialog } from './lifecycleActions.js';

const DEF = { type: 'inverter', site: '', block: '', status: '', manufacturer: '', model: '' };
let f = { ...DEF };
let lastQuery = null;

export const title = (app) => app.t('nav.equipment');

function buildRows(app) {
  const { repo } = app;
  const out = [];
  for (const p of H.subtree(repo, f.block || f.site || null)) {
    if (p.kind !== f.type) continue;
    const e = H.currentEquipment(repo, p.id);
    const m = e && repo.get('models', e.modelId);
    const status = e?.status || 'empty';
    if (f.status === 'attention' ? status === 'operational' : f.status && status !== f.status) continue;
    if (f.manufacturer && m?.manufacturer !== f.manufacturer) continue;
    if (f.model && m?.model !== f.model) continue;
    const anc = H.ancestors(repo, p.id);
    out.push({
      id: p.id, code: p.code,
      site: anc.find((a) => a.kind === 'site')?.code || '',
      block: anc.find((a) => a.kind === 'block')?.code || '',
      inverter: anc.find((a) => a.kind === 'inverter')?.code || '',
      manufacturer: m?.manufacturer || '', model: m?.model || '', serial: e?.serial || '', unitId: e?.id || null,
      status, warrantyEnd: e?.warrantyEnd || '',
    });
  }
  return out;
}

const RDEF = { category: '', typeId: '', site: '', lifecycle: '', status: '', warranty: '' };
let rf = { ...RDEF };
let lastReg = null;

// Register: every serialised unit, wherever it is (installed, in stock, removed, RMA, scrapped).
function register(app) {
  const { repo, t, i18n } = app;
  const types = new Map(repo.all('equipmentTypes').map((x) => [x.id, x]));
  const sites = H.childrenOf(repo, null);
  const today = app.clock.todayIso();
  const rows = [];
  for (const e of repo.all('equipment')) {
    const m = repo.get('models', e.modelId);
    const type = types.get(m?.typeId);
    if (rf.typeId && type?.id !== rf.typeId) continue;
    if (rf.category && type?.category !== rf.category) continue;
    if (rf.lifecycle && e.lifecycle !== rf.lifecycle) continue;
    if (rf.status && e.status !== rf.status) continue;
    const ws = warrantyState(e, today);
    if (rf.warranty && ws !== rf.warranty) continue;
    const pos = H.currentPosition(repo, e.id);
    const site = pos ? H.siteOf(repo, pos.id) : null;
    if (rf.site && site?.id !== rf.site) continue;
    rows.push({ id: e.id, assetCode: e.assetCode || '', type: typeName(type, i18n.lang), model: m ? `${m.manufacturer} ${m.model}` : '', serial: e.serial,
      site: site?.code || '', pos, code: pos?.code || '', status: e.status, lifecycle: e.lifecycle, ws, commissionedAt: e.commissionedAt || '', warrantyEnd: e.warrantyEnd || '' });
  }
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="rg-${key}" data-change="rfilter" data-key="${key}"><option value="">${label}</option>${opts.map(([v, l]) =>
    html`<option value="${v}" ${rf[key] === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`${sel('category', t('catalog.allCategories'), CATEGORIES.map((c) => [c, t(`catalog.categories.${c}`)]))}
    ${sel('typeId', t('catalog.allTypes'), [...types.values()].filter((x) => !rf.category || x.category === rf.category).map((x) => [x.id, typeName(x, i18n.lang)]))}
    ${sel('site', t('dash.allSites'), sites.map((s) => [s.id, s.code]))}
    ${sel('lifecycle', t('catalog.allLifecycle'), LIFECYCLE_STATES.map((l) => [l, t(`lifecycle.${l}`)]))}
    ${sel('warranty', t('life.allWarranty'), ['active', 'expiring', 'expired', 'unknown'].map((w) => [w, t(`life.warranty.${w}`)]))}
    ${sel('status', t('equipment.allStatuses'), app.settings().statuses.map((s) => [s.id, statusInfo(app, s.id).label]))}`;
  const cols = [
    { key: 'assetCode', label: t('catalog.assetId'), render: (r) => html`<a class="mono" href="#/units/${r.id}">${r.assetCode || '—'}</a>` },
    { key: 'type', label: t('common.type') },
    { key: 'model', priority: 3, label: t('common.model') },
    { key: 'serial', label: t('common.serial'), render: (r) => html`<span class="mono">${r.serial}</span>` },
    { key: 'code', label: t('common.position'), render: (r) => (r.pos ? html`<a class="mono" href="${r.pos.kind === 'site' ? `#/sites/${r.pos.id}` : `#/positions/${r.pos.id}`}">${r.code}</a>` : html`<span class="muted">${t('profile.notInstalled')}</span>`) },
    { key: 'status', label: t('common.status'), text: (r) => statusInfo(app, r.status).label, render: (r) => statusBadge(app, r.status) },
    { key: 'lifecycle', priority: 2, label: t('common.lifecycle'), text: (r) => t(`lifecycle.${r.lifecycle}`), render: (r) => pill(t(`lifecycle.${r.lifecycle}`), r.lifecycle === 'installed' ? 'ok' : 'neutral') },
    { key: 'commissionedAt', priority: 3, label: t('catalog.commissioned'), searchable: false, render: (r) => html`<span class="nowrap">${i18n.date(r.commissionedAt)}</span>` },
    { key: 'warrantyEnd', label: t('common.warrantyUntil'), searchable: false, render: (r) => html`<span class="nowrap">${i18n.date(r.warrantyEnd)} ${r.ws === 'expiring' ? warrantyBadge(app, r.ws) : ''}</span>` },
  ];
  return html`<section class="card flush">${dataTable(app, { id: 'register', columns: cols, rows, toolbar, state: app.tableState('register', { sort: 'assetCode' }) })}</section>`;
}

export function render(app, params, query) {
  const { repo, t, i18n } = app;
  const tabs = [['positions', t('catalog.tabPositions')], ['register', t('catalog.tabRegister')]];
  const tab = query.tab === 'register' ? 'register' : 'positions';
  const head = html`<div class="page-head"><div><h1>${t('nav.equipment')}</h1><div class="sub">${t(tab === 'register' ? 'catalog.registerSub' : 'equipment.sub')}</div></div>
    <div class="page-actions">${app.can('view') ? html`<a class="btn" href="#/catalog">${icon('sliders', 16)}${t('nav.catalog')}</a>` : ''}${app.can('directEquipment') ? html`<button class="btn btn-primary" type="button" data-action="registerUnit">${icon('plus', 16)}${t('life.register')}</button>` : ''}</div></div>${tabsNav(tabs, tab, '#/equipment')}`;
  if (tab === 'register') {
    const rk = JSON.stringify(query);
    if (rk !== lastReg) { lastReg = rk; rf = { ...RDEF, site: query.site || '', warranty: query.warranty || '', lifecycle: query.lifecycle || '' }; }
    return html`${head}${register(app)}`;
  }
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) {
    f = { ...DEF };
    for (const k of Object.keys(DEF)) if (query[k] != null) f[k] = query[k];
    lastQuery = qk;
    app.tableState('equipment', { sort: 'code' }).page = 1;
  }
  const sites = H.childrenOf(repo, null);
  const blocks = f.site ? H.childrenOf(repo, f.site) : [];
  const models = repo.all('models').filter((m) => m.type === f.type);
  const manufacturers = [...new Set(models.map((m) => m.manufacturer))];
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="eqf-${key}" data-change="filter" data-key="${key}">${opts.map(([v, l]) =>
    html`<option value="${v}" ${String(f[key]) === String(v) ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`
    ${sel('type', t('common.type'), [['inverter', t('kind.inverter')], ['module', t('kind.module')], ['device', t('kind.device')]])}
    ${sel('site', t('common.site'), [['', t('dash.allSites')], ...sites.map((s) => [s.id, s.code])])}
    ${f.site ? sel('block', t('common.block'), [['', t('equipment.allBlocks')], ...blocks.map((b) => [b.id, b.code])]) : ''}
    ${sel('status', t('common.status'), [['', t('equipment.allStatuses')], ['attention', t('status.attention')], ...app.settings().statuses.map((s) => [s.id, statusInfo(app, s.id).label])])}
    ${sel('manufacturer', t('common.manufacturer'), [['', t('equipment.allManufacturers')], ...manufacturers.map((m) => [m, m])])}
    ${sel('model', t('common.model'), [['', t('equipment.allModels')], ...models.filter((m) => !f.manufacturer || m.manufacturer === f.manufacturer).map((m) => [m.model, m.model])])}`;
  const cols = [
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="#/positions/${r.id}">${r.code}</a>` },
    { key: 'site', label: t('common.site') },
    { key: 'block', label: t('common.block') },
    ...(f.type === 'module' ? [{ key: 'inverter', label: t('kind.inverter') }] : []),
    { key: 'manufacturer', label: t('common.manufacturer') },
    { key: 'model', label: t('common.model') },
    { key: 'serial', label: t('common.serial'), render: (r) => (r.unitId ? html`<a class="mono" href="#/units/${r.unitId}">${r.serial}</a>` : '—') },
    { key: 'status', label: t('common.status'), text: (r) => statusInfo(app, r.status).label, render: (r) => statusBadge(app, r.status) },
    { key: 'warrantyEnd', label: t('common.warrantyUntil'), render: (r) => i18n.date(r.warrantyEnd) },
  ];
  return html`${head}
  <section class="card flush">${dataTable(app, { id: 'equipment', columns: cols, rows: buildRows(app), state: app.tableState('equipment', { sort: 'code' }), toolbar })}</section>`;
}

export const actions = {
  registerUnit: (app) => registerDialog(app),
  rfilter(app, el) { rf = { ...rf, [el.dataset.key]: el.value }; if (el.dataset.key === 'category') rf.typeId = ''; app.tableState('register').page = 1; app.renderMain(); },
  filter(app, el) {
    const k = el.dataset.key;
    f[k] = el.value;
    if (k === 'site') f.block = '';
    if (k === 'type') { f.manufacturer = ''; f.model = ''; }
    if (k === 'manufacturer') f.model = '';
    app.tableState('equipment').page = 1;
    app.renderMain();
  },
};
