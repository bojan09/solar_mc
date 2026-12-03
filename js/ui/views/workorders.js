import { html } from '../html.js';
import { icon } from '../icons.js';
import { ACTIVE, isOverdue } from '../../domain/workorders.js';
import { woTable } from './common.js';

const CHIPS = ['open', 'mine', 'unassigned', 'overdue', 'completed', 'all'];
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
    completed: (w) => w.status === 'completed',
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
  const rows = all.filter(F[chip]);
  return html`<div class="page-head"><div><h1>${t('nav.workOrders')}</h1><div class="sub">${t('wo.sub')}</div></div>
    <div class="page-actions">${app.can('createWO') ? html`<a class="btn btn-primary" href="#/work-orders/new">${icon('plus', 16)}${t('wo.new')}</a>` : ''}</div></div>
  <div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) =>
    html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`wo.chips.${c}`)}<span class="n">${i18n.num(all.filter(F[c]).length)}</span></button>`)}</div>
  ${woTable(app, rows, 'wo-list')}`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('wo-list').page = 1; app.renderMain(); },
};
