import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBar, orderedCounts } from '../components/badge.js';

export const title = (app) => app.t('nav.sites');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const rows = sites.map((s) => {
    const c = H.countByKind(repo, s.id);
    return { id: s.id, code: s.code, name: s.name, city: s.city, blocks: c.block, inverters: c.inverter, modules: c.module, kwp: H.kwp(repo, s.id), st: orderedCounts(app, H.statusCounts(repo, s.id, 'inverter')) };
  });
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/sites/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'city', label: t('common.city') },
    { key: 'kwp', label: 'kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 0 }) },
    { key: 'blocks', label: t('dash.blocks'), num: true },
    { key: 'inverters', label: t('dash.inverters'), num: true },
    { key: 'modules', label: t('dash.modules'), num: true, render: (r) => (r.modules ? i18n.num(r.modules) : html`<span class="muted" title="${t('sites.notTracked')}">—</span>`) },
    { key: 'st', label: t('common.status'), sortable: false, searchable: false, render: (r) => statusBar(app, r.st) },
  ];
  return html`<div class="page-head"><div><h1>${t('nav.sites')}</h1><div class="sub">${t('sites.sub', { n: sites.length })}</div></div></div>
  <section class="card flush">${dataTable(app, { id: 'sites', columns: cols, rows, state: app.tableState('sites', { sort: 'code' }) })}</section>`;
}
