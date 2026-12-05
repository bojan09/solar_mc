import { html, raw } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { renderMarkdown } from '../../domain/markdown.js';
import { newsFor, unreadNews, readId, NEWS_KINDS } from '../../domain/support.js';
import { ROLE_IDS } from '../../domain/permissions.js';

// V3.13 "What is new": release notes and announcements for the person's role. Reading marks them read.
export const title = (app) => app.t('news.title');
const L = (app, o) => o?.[app.i18n.lang] || o?.mk || '';

export function render(app, _p, q = {}) {
  const { t, repo, i18n, user } = app;
  const manage = app.can('manageKnowledge');
  const tab = manage && q.tab === 'manage' ? 'manage' : 'read';
  const tabs = manage ? html`<nav class="tabs" aria-label="${t('news.title')}"><a href="#/news" ${tab === 'read' ? 'aria-current="page"' : ''}>${t('news.title')}</a><a href="#/news?tab=manage" ${tab === 'manage' ? 'aria-current="page"' : ''}>${t('news.manage')}</a></nav>` : '';
  const items = newsFor(repo, user, false, app.clock.todayIso());
  const article = (a) => {
    const unread = !repo.get('announcementReads', readId(user.id, a.id));
    return html`<article class="card news-item${unread ? ' is-unread' : ''}" data-news="${a.id}"><div class="card-head"><h2>${a.pinned ? icon('circle-check', 16) : ''}${L(app, a.title)}</h2><span class="btn-row">${a.version ? pill(`v${a.version}`, 'info') : ''}${pill(t(`news.kind.${a.kind}`), a.kind === 'release' ? 'ok' : 'neutral')}${unread ? pill(t('news.new'), 'warn') : ''}</span></div>
      <div class="card-body"><p class="muted small">${i18n.date(a.publishedAt)}</p><div class="kb-body">${raw(renderMarkdown(L(app, a.body)))}</div></div></article>`;
  };
  // Mark as read shortly after the page is shown, so the "New" flags are visible first.
  if (tab === 'read') setTimeout(() => { if (location.hash.split('?')[0] === '#/news') markAllRead(app); }, 1500);
  const head = html`<div class="page-head"><div><h1>${t('news.title')}</h1><div class="sub">${tab === 'manage' ? t('news.manageSub') : t('news.sub')}</div></div></div>${tabs}`;
  if (tab === 'manage') return html`${head}${manageTab(app)}`;
  return html`${head}${items.length ? html`<div class="news-list">${items.map(article)}</div>` : html`<div class="empty-state">${t('news.none')}</div>`}`;
}

function manageTab(app) {
  const { t, repo, i18n } = app;
  const all = repo.all('announcements').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const rows = all.map((a) => html`<tr data-ann="${a.id}"><td>${L(app, a.title)}</td><td>${t(`news.kind.${a.kind}`)}${a.version ? ` v${a.version}` : ''}</td><td>${a.audience.map((r) => t(`role.${r}`)).join(', ')}</td><td class="nowrap">${i18n.date(a.publishedAt)}</td><td>${a.status === 'published' ? pill(t('kb.status.published'), 'ok') : pill(t('news.withdrawn'), 'warn')}</td><td>${a.status === 'published' ? html`<button class="btn btn-sm" type="button" data-action="newsWithdraw" data-id="${a.id}">${t('news.withdraw')}</button>` : ''}</td></tr>`);
  const form = card({ title: t('news.publish'), icon: 'plus', body: html`<form class="stack" id="news-form" data-submit="newsPublish">
    <div class="form-grid"><div class="field"><label for="n-kind">${t('kb.kind')}</label><select class="select" id="n-kind" name="kind">${NEWS_KINDS.map((k) => html`<option value="${k}">${t(`news.kind.${k}`)}</option>`)}</select></div>
      <div class="field"><label for="n-ver">${t('news.version')}</label><input class="input" id="n-ver" name="version" placeholder="3.1.0"><small class="muted">${t('news.versionHelp')}</small></div>
      <div class="field"><label for="n-exp">${t('news.expires')}</label><input class="input" id="n-exp" name="expiresAt" type="date" min="${app.clock.todayIso()}"></div></div>
    <div class="kb-langs">${['mk', 'en'].map((l) => html`<fieldset class="card kb-lang"><legend>${t(`lang.${l}`)}</legend><div class="field"><label for="n-t-${l}">${t('kb.articleTitle')}</label><input class="input" id="n-t-${l}" name="title_${l}" maxlength="140" required></div><div class="field"><label for="n-b-${l}">${t('kb.body')}</label><textarea class="input" id="n-b-${l}" name="body_${l}" rows="6" required></textarea></div></fieldset>`)}</div>
    <fieldset class="field role-checks"><legend>${t('kb.audience')}</legend><div class="check-list">${ROLE_IDS.map((r) => html`<label class="check"><input type="checkbox" name="audience" value="${r}" checked><span>${t(`role.${r}`)}</span></label>`)}</div></fieldset>
    <label class="check"><input type="checkbox" name="pinned"><span>${t('news.pin')}</span></label>
    <div class="btn-row"><button class="btn btn-primary" type="submit">${t('news.publish')}</button></div></form>` });
  const list = card({ title: t('news.all'), icon: 'file-text', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('kb.articleTitle')}</th><th>${t('kb.kind')}</th><th>${t('kb.audience')}</th><th>${t('kb.updatedCol')}</th><th>${t('kb.statusCol')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` });
  return html`${form}${list}`;
}

// Opening the page marks what the person can see as read (once the render is on screen).
export function markAllRead(app) {
  const { user, repo } = app;
  if (!user || app.sandbox) return;
  for (const a of newsFor(repo, user, false, app.clock.todayIso())) if (!repo.get('announcementReads', readId(user.id, a.id))) app.dispatcher.dispatch('news.read', { announcementId: a.id }, user);
}

export const actions = {
  newsPublish(app, form) {
    const fd = new FormData(form);
    const r = app.run('news.publish', { kind: fd.get('kind'), version: fd.get('version') || undefined, title: { mk: fd.get('title_mk'), en: fd.get('title_en') }, body: { mk: fd.get('body_mk'), en: fd.get('body_en') }, audience: fd.getAll('audience'), pinned: fd.get('pinned') === 'on', expiresAt: fd.get('expiresAt') || undefined });
    if (r.ok) { app.toast(app.t('news.publishedToast')); form.reset(); }
  },
  newsWithdraw(app, el) { app.run('news.withdraw', { announcementId: el.dataset.id }); },
};

// Unread count on the Help button and the menu entry, refreshed after every render.
export function updateNewsDot(app) {
  const n = app.user && !app.sandbox ? unreadNews(app.repo, app.user, app.clock.todayIso()).length : 0;
  const dot = document.getElementById('news-dot');
  if (dot) { dot.hidden = !n; dot.textContent = String(n); }
  const link = document.querySelector('.sidebar [data-nav="news"]');
  if (link) { link.querySelector('.nav-n')?.remove(); if (n) link.insertAdjacentHTML('beforeend', `<span class="nav-n" aria-label="${n}">${n}</span>`); }
}
