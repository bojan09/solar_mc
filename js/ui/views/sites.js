import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBar, orderedCounts } from '../components/badge.js';
import { plantSummary } from '../../domain/plants.js';
import { plantStatusBadge, plantDialog } from './plantCommon.js';

export const title = (app) => app.t('nav.sites');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const rows = sites.map((s) => {
    const sum = plantSummary(repo, s.id);
    return { id: s.id, code: s.code, name: s.name, city: s.city, status: s.status || 'operational', blocks: sum.kinds.block || 0, inverters: sum.kinds.inverter || 0, modules: sum.kinds.module || 0,
      kwp: sum.dcKwp, ac: sum.acKw, people: sum.personnel.length, st: orderedCounts(app, H.statusCounts(repo, s.id, 'inverter')) };
  });
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/sites/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'city', priority: 2, label: t('common.city') },
    { key: 'status', priority: 3, label: t('plant.status'), text: (r) => t(`plant.statuses.${r.status}`), render: (r) => plantStatusBadge(app, r.status) },
    { key: 'kwp', label: 'DC kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 0 }) },
    { key: 'ac', priority: 3, label: 'AC kW', num: true, render: (r) => i18n.num(r.ac, { maximumFractionDigits: 0 }) },
    { key: 'blocks', label: t('dash.blocks'), num: true },
    { key: 'inverters', label: t('dash.inverters'), num: true },
    { key: 'modules', priority: 2, label: t('dash.modules'), num: true, render: (r) => (r.modules ? i18n.num(r.modules) : html`<span class="muted" title="${t('sites.notTracked')}">—</span>`) },
    { key: 'people', priority: 3, label: t('plant.personnel'), num: true },
    { key: 'st', label: t('dash.statusTitle'), sortable: false, searchable: false, render: (r) => statusBar(app, r.st) },
  ];
  const btn = app.can('configure') ? html`<button class="btn btn-primary" type="button" data-action="newPlant">${icon('plus', 16)}${t('plant.new')}</button>` : '';
  return html`<div class="page-head"><div><h1>${t('nav.sites')}</h1><div class="sub">${t('sites.sub', { n: sites.length })} · ${t('plant.derivedNote')}</div></div><div class="page-actions">${btn}</div></div>
  <section class="card flush">${dataTable(app, { id: 'sites', columns: cols, rows, state: app.tableState('sites', { sort: 'code' }) })}</section>`;
}

export const actions = { newPlant: (app) => plantDialog(app) };
