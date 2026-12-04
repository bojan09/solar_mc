import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { ntfRow } from '../components/bell.js';
import { CATEGORIES, mandatoryCategory, mine, unreadCount, roleWants } from '../../domain/notifications.js';
import { ROLE_IDS } from '../../domain/permissions.js';

export const title = (app) => app.t('notif.title');
const PAGE = 30;

const tabs = (app, tab, cat, unread, all) => html`<div class="tabs" role="tablist">${[['all', all], ['unread', unread]].map(([k, n]) =>
  html`<a href="#/notifications?${k === 'all' ? '' : 'tab=unread&'}${cat ? `cat=${cat}` : ''}" role="tab" aria-current="${tab === k ? 'page' : 'false'}">${app.t(`notif.tab.${k}`)} <span class="muted">${app.i18n.num(n)}</span></a>`)}</div>`;

function prefsCard(app) {
  const { t } = app;
  const prefs = app.user.notificationPrefs || {};
  return card({ title: t('notif.prefs'), icon: 'sliders', body: html`<p class="muted small">${t('notif.prefsHelp')}</p>
    <div class="ntf-prefs">${CATEGORIES.map((c) => {
    const locked = mandatoryCategory(c);
    return html`<label class="ntf-pref"><input type="checkbox" data-change="notifPref" data-cat="${c}" ${prefs[c] === false ? '' : 'checked'} ${locked ? 'disabled' : ''}>
      <span><strong>${t(`notif.cat.${c}`)}</strong>${locked ? html` <span class="badge badge-neutral">${t('notif.always')}</span>` : ''}<br><span class="muted small">${t(`notif.catHelp.${c}`)}</span></span></label>`;
  })}</div><p class="muted small">${t('notif.approvalNote')}</p>` });
}

// Admin delivery matrix (shown on the Roles page too): which roles receive each category. Admin always receives.
export function rulesCard(app) {
  const { t } = app;
  const edit = app.can('manageRoles');
  const settings = app.settings();
  return card({ title: t('notif.rules'), icon: 'bell', flush: true, body: html`<p class="muted small ntf-rules-help">${t('notif.rulesHelp')}</p>
    <div class="table-wrap"><table class="dt perm matrix"><thead><tr><th scope="col">${t('notif.category')}</th>${ROLE_IDS.map((r) => html`<th scope="col" class="role-col">${t(`role.${r}`)}</th>`)}</tr></thead><tbody>
    ${CATEGORIES.map((c) => html`<tr><th scope="row">${t(`notif.cat.${c}`)}</th>${ROLE_IDS.map((r) => html`<td class="cell-check"><input type="checkbox" id="nr-${r}-${c}" data-change="notifRule" data-role="${r}" data-cat="${c}" ${roleWants(settings, r, c) ? 'checked' : ''} ${!edit || r === 'admin' ? 'disabled' : ''} aria-label="${t(`role.${r}`)}: ${t(`notif.cat.${c}`)}"></td>`)}</tr>`)}
    </tbody></table></div>` });
}

export function render(app, _p, q = {}) {
  const { t, repo } = app;
  const all = mine(repo, app.user.id);
  const cat = CATEGORIES.includes(q.cat) ? q.cat : '';
  const tab = q.tab === 'unread' ? 'unread' : 'all';
  const inCat = cat ? all.filter((n) => n.category === cat) : all;
  const unread = inCat.filter((n) => !n.readAt);
  const shown = (tab === 'unread' ? unread : inCat);
  const limit = Math.max(PAGE, Number(q.n) || PAGE);
  const rows = shown.slice(0, limit);
  const more = shown.length > rows.length ? `#/notifications?${tab === 'unread' ? 'tab=unread&' : ''}${cat ? `cat=${cat}&` : ''}n=${limit + PAGE}` : '';
  const total = unreadCount(repo, app.user.id);
  return html`<div class="page-head"><div><h1>${t('notif.title')}</h1><div class="sub">${total ? t('notif.unreadCount', { n: total }) : t('notif.allRead')}</div></div>
    <div class="page-actions">${total ? html`<button class="btn" type="button" data-action="notifReadAll" data-keep-open="1">${icon('check', 16)}${t('notif.markAll')}</button>` : ''}</div></div>
  <div class="wo-layout"><div class="wo-main">
    <section class="card flush">
      <div class="ntf-toolbar"><div class="field"><label class="sr-only" for="ntf-cat">${t('notif.category')}</label><select class="select" id="ntf-cat" data-change="notifCat"><option value="">${t('notif.allCategories')}</option>${CATEGORIES.map((c) => html`<option value="${c}" ${c === cat ? 'selected' : ''}>${t(`notif.cat.${c}`)}</option>`)}</select></div></div>
      ${tabs(app, tab, cat, unread.length, inCat.length)}
      ${rows.length ? html`<ul class="ntf-list ntf-page">${rows.map((n) => ntfRow(app, n))}</ul>` : html`<div class="empty-state">${t(tab === 'unread' ? 'notif.noneUnread' : 'notif.empty')}</div>`}
      ${more ? html`<div class="ntf-more"><a class="btn" href="${more}">${t('notif.showMore')}</a></div>` : ''}
    </section></div>
    <aside class="wo-side">${prefsCard(app)}</aside></div>
  ${app.can('manageRoles') ? html`<div class="ntf-rules">${rulesCard(app)}</div>` : ''}`;
}

export const actions = {
  notifPref(app, el) {
    const r = app.run('notif.prefs', { category: el.dataset.cat, enabled: el.checked });
    if (r.ok) app.toast(app.t('notif.prefSaved'));
    else app.renderMain();
  },
  notifRule(app, el) {
    const r = app.run('notif.rules', { roleId: el.dataset.role, category: el.dataset.cat, enabled: el.checked });
    if (r.ok) app.toast(app.t('perm.saved'));
    else app.renderMain();
  },
  notifCat(app, el) {
    const tab = location.hash.includes('tab=unread') ? 'tab=unread&' : '';
    app.navigate(`#/notifications?${tab}${el.value ? `cat=${el.value}` : ''}`);
  },
};
