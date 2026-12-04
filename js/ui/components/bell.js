import { html } from '../html.js';
import { icon } from '../icons.js';
import { tParams } from '../views/common.js';
import { CATEGORY_ICON, mine, unreadCount } from '../../domain/notifications.js';

export const ntfText = (app, n) => app.t(n.title?.key || 'notif.unknown', tParams(app, n.title?.params));

// One notification row (popover and history page). The whole row is the target: marks read, then opens the link.
export function ntfRow(app, n) {
  const { t, i18n } = app;
  const unread = !n.readAt;
  const cat = n.category || 'system';
  return html`<li class="ntf ${unread ? 'ntf-unread' : ''}"><button type="button" class="ntf-btn" data-action="notifOpen" data-id="${n.id}">
    <span class="ntf-ico ntf-${cat}" aria-hidden="true">${icon(CATEGORY_ICON[cat] || 'info', 18)}</span>
    <span class="ntf-body"><span class="ntf-title">${ntfText(app, n)}</span>
      <span class="ntf-meta">${t(`notif.cat.${cat}`)} · ${i18n.dateTime(n.at)}${(n.count || 1) > 1 ? html` · ×${i18n.num(n.count)}` : ''}${unread ? html`<span class="sr-only"> · ${t('notif.unread')}</span>` : ''}</span></span>
    ${unread ? html`<span class="ntf-dot" aria-hidden="true"></span>` : ''}</button></li>`;
}

// Topbar bell with unread badge and a popover of the latest items.
export function bell(app) {
  const { t, i18n } = app;
  const n = unreadCount(app.repo, app.user.id);
  const latest = mine(app.repo, app.user.id).slice(0, 8);
  const label = n ? t('notif.bellUnread', { n }) : t('notif.title');
  return html`<div class="menu" id="bell-slot">
    <button class="btn btn-ghost btn-icon bell-btn" type="button" data-action="toggleMenu" data-menu="notif" aria-haspopup="menu" aria-expanded="false" aria-label="${label}">${icon('bell', 20)}${n ? html`<span class="bell-badge" aria-hidden="true">${n > 99 ? '99+' : i18n.num(n)}</span>` : ''}</button>
    <div class="menu-pop ntf-pop" id="menu-notif" role="dialog" aria-label="${t('notif.title')}" hidden>
      <div class="ntf-pop-head"><strong>${t('notif.title')}</strong>${n ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="notifReadAll">${icon('check', 14)}${t('notif.markAll')}</button>` : ''}</div>
      ${latest.length ? html`<ul class="ntf-list">${latest.map((x) => ntfRow(app, x))}</ul>` : html`<p class="muted ntf-empty">${t('notif.empty')}</p>`}
      <div class="ntf-pop-foot"><a href="#/notifications">${t('notif.viewAll')}</a></div>
    </div></div>`;
}
