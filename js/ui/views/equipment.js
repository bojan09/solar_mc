import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBadge, statusInfo } from '../components/badge.js';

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

export function render(app, params, query) {
  const { repo, t, i18n } = app;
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
    ${sel('type', t('common.type'), [['inverter', t('kind.inverter')], ['module', t('kind.module')]])}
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
  return html`<div class="page-head"><div><h1>${t('nav.equipment')}</h1><div class="sub">${t('equipment.sub')}</div></div></div>
  <section class="card flush">${dataTable(app, { id: 'equipment', columns: cols, rows: buildRows(app), state: app.tableState('equipment', { sort: 'code' }), toolbar })}</section>`;
}

export const actions = {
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
