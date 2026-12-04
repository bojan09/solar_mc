import { html } from '../html.js';
import { icon } from '../icons.js';
import { ACTIVE, WAITING, DONE, FAULT_CATEGORIES, isOverdue, faultCategory } from '../../domain/workorders.js';
import { woTable } from './common.js';

const CHIPS = ['open', 'mine', 'unassigned', 'toVerify', 'waiting', 'overdue', 'done', 'all'];
let chip = 'open';
let lastQuery = null;

export const title = (app) => app.t('nav.workOrders');

function filters(app) {
  const today = app.clock.todayIso();
  const me = app.user.id;
  return {
    open: (w) => ACTIVE.includes(w.status),
    mine: (w) => ACTIVE.includes(w.status) && w.assigneeId === me,
    unassigned: (w) => w.status === 'open',
    overdue: (w) => isOverdue(w, today),
    toVerify: (w) => w.status === 'completed',
    waiting: (w) => WAITING.includes(w.status),
    done: (w) => DONE.includes(w.status),
    all: () => true,
  };
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) {
    lastQuery = qk;
    if (CHIPS.includes(query.filter)) chip = query.filter;
    app.tableState('wo-list', { sort: 'reportedAt', dir: 'desc', pageSize: 15 }).page = 1;
  }
  const F = filters(app);
  const all = repo.all('workOrders');
  const cat = FAULT_CATEGORIES.includes(query.category) ? query.category : '';
  const site = query.site || '';
  const extra = (w) => (!cat || faultCategory(repo, w) === cat) && (!site || w.siteId === site);
  const rows = all.filter((w) => F[chip](w) && extra(w));
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const filterBar = html`<div class="wo-filters">
    <label class="sr-only" for="wo-cat">${t('wo.faultCategory')}</label><select class="select" id="wo-cat" data-change="woFilter" data-k="category"><option value="">${t('wo.allCategories')}</option>${FAULT_CATEGORIES.map((c) => html`<option value="${c}" ${c === cat ? 'selected' : ''}>${t(`wo.categories.${c}`)}</option>`)}</select>
    <label class="sr-only" for="wo-site">${t('common.site')}</label><select class="select" id="wo-site" data-change="woFilter" data-k="site"><option value="">${t('dash.allSites')}</option>${sites.map((s) => html`<option value="${s.id}" ${s.id === site ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div>`;

  return html`<div class="page-head"><div><h1>${t('nav.workOrders')}</h1><div class="sub">${t('wo.sub')}</div></div>
    <div class="page-actions">${app.can('createWO') ? html`<a class="btn btn-primary" href="#/work-orders/new">${icon('plus', 16)}${t('wo.new')}</a>` : ''}</div></div>
  <div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) =>
    html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`wo.chips.${c}`)}<span class="n">${i18n.num(all.filter((w) => F[c](w) && extra(w)).length)}</span></button>`)}</div>
  ${filterBar}${woTable(app, rows, 'wo-list')}`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('wo-list').page = 1; app.renderMain(); },
  woFilter(app, el) {
    const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
    q[el.dataset.k] = el.value;
    app.navigate(`#/work-orders?${new URLSearchParams(Object.entries(q).filter(([, x]) => x))}`);
  },
};
