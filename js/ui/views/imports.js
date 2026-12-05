import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { KINDS, KIND_ICON } from './importCommon.js';
import { userName } from './common.js';

export const title = (app) => app.t('nav.imports');

// Import history plus entry points for the three import kinds.
export function render(app) {
  const { repo, t, i18n } = app;
  const rows = repo.all('imports').map((x) => ({
    ...x, kindLabel: t(`imp.kinds.${x.kind}`), plant: x.siteId ? repo.get('positions', x.siteId)?.code || '' : '', by: userName(app, x.createdBy), at: x.createdAt,
  }));
  const cols = [
    { key: 'number', label: t('imp.number'), render: (r) => html`<a class="mono" href="#/imports/${r.id}">${r.number}</a>` },
    { key: 'kindLabel', label: t('imp.kind') },
    { key: 'fileName', label: t('imp.file') },
    { key: 'plant', label: t('common.site') },
    { key: 'imported', label: t('imp.imported'), num: true },
    { key: 'excluded', label: t('imp.excluded'), num: true },
    { key: 'by', label: t('imp.by') },
    { key: 'at', label: t('common.date'), render: (r) => i18n.date(r.at) },
  ];
  const start = html`<a class="card imp-package" href="#/imports/package"><h2>${icon('layers', 18)}${t('pkg.title')}</h2><p class="muted small">${t('pkg.entry')}</p></a><div class="imp-kinds">${KINDS.map((k) => html`<a class="card imp-kind" href="#/imports/new?kind=${k}">
    <h2>${icon(KIND_ICON[k], 18)}${t(`imp.kinds.${k}`)}</h2><p class="muted small">${t(`imp.kindHelp.${k}`)}</p></a>`)}</div>`;
  return html`<div class="page-head"><div><h1>${t('nav.imports')}</h1><div class="sub">${t('imp.sub')}</div></div></div>
  ${start}
  <section class="card flush"><div class="card-head"><h2>${icon('history', 18)}${t('imp.history')}</h2></div>
  ${rows.length ? dataTable(app, { id: 'imports', columns: cols, rows, state: app.tableState('imports', { sort: 'number', dir: 'desc' }) }) : html`<div class="empty-state">${t('imp.none')}</div>`}</section>`;
}
