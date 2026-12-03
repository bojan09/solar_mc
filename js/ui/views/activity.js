import { html } from '../html.js';
import { dataTable } from '../components/table.js';
import * as H from '../../domain/hierarchy.js';
import { auditText, userName } from './common.js';

const fl = { user: '', site: '' };

export const title = (app) => app.t('nav.activity');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const rows = repo.all('audit')
    .filter((a) => (!fl.user || a.actorId === fl.user) && (!fl.site || a.siteId === fl.site))
    .map((a) => ({ ...a, user: userName(app, a.actorId), text: auditText(app, a), site: a.siteId ? repo.get('positions', a.siteId)?.code || '' : '' }));
  const cols = [
    { key: 'at', label: t('common.when'), render: (r) => i18n.dateTime(r.at), searchable: false },
    { key: 'user', label: t('common.user') },
    { key: 'text', label: t('common.summary') },
    { key: 'site', label: t('common.site') },
    { key: 'reason', label: t('common.reason'), render: (r) => r.reason || '—' },
  ];
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="act-${key}" data-change="filter" data-key="${key}">${opts.map(([v, l]) =>
    html`<option value="${v}" ${fl[key] === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`${sel('user', t('common.user'), [['', t('activity.allUsers')], ['system', t('common.system')], ...repo.all('users').map((u) => [u.id, u.name])])}${sel('site', t('common.site'), [['', t('dash.allSites')], ...sites.map((s) => [s.id, s.code])])}`;
  return html`<div class="page-head"><div><h1>${t('nav.activity')}</h1><div class="sub">${t('activity.sub')}</div></div></div>
  <section class="card flush">${dataTable(app, { id: 'activity', columns: cols, rows, state: app.tableState('activity', { sort: 'at', dir: 'desc' }), toolbar })}</section>`;
}

export const actions = {
  filter(app, el) { fl[el.dataset.key] = el.value; app.tableState('activity').page = 1; app.renderMain(); },
};
