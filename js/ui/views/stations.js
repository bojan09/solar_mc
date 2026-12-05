import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBadge, statusInfo } from '../components/badge.js';
import { stations, summary, stationTypes } from '../../domain/stations.js';
import { registerStationDialog } from './stationActions.js';

export const title = (app) => app.t('stn.title');

const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));

export function render(app, _p, q = {}) {
  const { repo, t, i18n } = app;
  const today = app.clock.todayIso();
  const sites = H.childrenOf(repo, null);
  const all = stations(repo).map((p) => summary(repo, p, today));
  const rows = all.filter((r) => (!q.site || r.site?.id === q.site) && (!q.status || r.status === q.status)).map((r) => ({
    id: r.station.id, code: r.station.code, name: r.station.name, site: r.site?.code || '', block: r.block?.code || '', model: r.model ? `${r.model.manufacturer} ${r.model.model}` : '',
    serial: r.unit?.serial || '', kva: r.ratedKva, status: r.status, inverters: r.inverters, wos: r.openWos, faults: r.openFaults, next: r.nextDue || '',
  }));
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/stations/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('stn.designation') },
    { key: 'site', priority: 2, label: t('common.site') },
    { key: 'block', priority: 2, label: t('kind.block') },
    { key: 'model', priority: 3, label: t('common.model') },
    { key: 'serial', priority: 3, label: t('common.serial'), render: (r) => html`<span class="mono">${r.serial}</span>` },
    { key: 'kva', priority: 3, label: 'kVA', num: true, render: (r) => (r.kva ? i18n.num(r.kva) : '—') },
    { key: 'status', label: t('common.status'), text: (r) => statusInfo(app, r.status).label, render: (r) => statusBadge(app, r.status) },
    { key: 'inverters', priority: 3, label: t('stn.inverters'), num: true },
    { key: 'wos', label: t('stn.openWos'), num: true },
    { key: 'faults', priority: 2, label: t('stn.openFaults'), num: true },
    { key: 'next', label: t('stn.nextMaintenance'), render: (r) => (r.next ? i18n.date(r.next) : '—') },
  ];
  const sel = (key, label, opts) => html`<div class="field"><label for="stf-${key}">${label}</label><select class="select" id="stf-${key}" data-change="stationFilter" data-k="${key}"><option value="">${t('stn.all')}</option>${opts.map(([v, text]) => html`<option value="${v}" ${v === (q[key] || '') ? 'selected' : ''}>${text}</option>`)}</select></div>`;
  const statuses = app.settings().statuses.map((s) => [s.id, statusInfo(app, s.id).label]);
  const add = app.can('directEquipment') && stationTypes(repo).length ? html`<button class="btn btn-primary" type="button" data-action="newStation">${icon('plus', 16)}${t('stn.register')}</button>` : '';
  return html`<div class="page-head"><div><h1>${t('stn.title')}</h1><div class="sub">${t('stn.sub', { n: all.length })}</div></div><div class="page-actions">${add}</div></div>
  <section class="card"><div class="cost-filters">${sel('site', t('common.site'), sites.map((s) => [s.id, `${s.code} · ${s.name}`]))}${sel('status', t('common.status'), statuses)}</div></section>
  <section class="card flush">${dataTable(app, { id: 'stations', columns: cols, rows, state: app.tableState('stations', { sort: 'code' }), empty: t('stn.none') })}</section>`;
}

export const actions = {
  newStation: (app) => registerStationDialog(app),
  stationFilter(app, el) {
    const q = curQuery();
    q[el.dataset.k] = el.value;
    app.navigate(`#/stations?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
  },
};
