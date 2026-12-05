import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { SUPPORT_CATEGORIES, requestsFor, awaitingOwner } from '../../domain/support.js';
import { localized, publishedRevision } from '../../domain/knowledge.js';

// V3.13 support requests: a person asks the Owner a question or makes a suggestion; the Owner answers in a thread.
export const title = (app) => app.t('sup.title');
const TONE = { open: 'warn', in_progress: 'info', resolved: 'ok', closed: 'neutral' };

export function render(app, _p, q = {}) { return list(app, q); }

function list(app, q) {
  const { t, repo, i18n, user } = app;
  const manage = app.can('manageKnowledge');
  const all = requestsFor(repo, user, manage);
  const st = q.status || '';
  const rows = all.filter((r) => !st || (st === 'waiting' ? awaitingOwner(r) : r.status === st));
  const sel = html`<label><span class="sr-only">${t('kb.statusCol')}</span><select class="select" id="sup-status" data-change="supFilter"><option value="">${t('kb.statusCol')}</option>${['open', 'in_progress', 'resolved', 'closed'].map((s) => html`<option value="${s}" ${st === s ? 'selected' : ''}>${t(`sup.status.${s}`)}</option>`)}${manage ? html`<option value="waiting" ${st === 'waiting' ? 'selected' : ''}>${t('sup.waiting')}</option>` : ''}</select></label>`;
  const cols = [
    { key: 'number', label: t('sup.number'), render: (r) => html`<a class="mono" href="#/support/${r.id}">${r.number}</a>` },
    { key: 'subject', label: t('sup.subject'), render: (r) => html`<a href="#/support/${r.id}">${r.subject}</a>${manage && awaitingOwner(r) ? html` ${pill(t('sup.waiting'), 'warn')}` : ''}` },
    ...(manage ? [{ key: 'userName', label: t('acad.person') }] : []),
    { key: 'category', label: t('sup.category'), render: (r) => t(`sup.cat.${r.category}`), searchable: false },
    { key: 'status', label: t('kb.statusCol'), render: (r) => pill(t(`sup.status.${r.status}`), TONE[r.status]), searchable: false },
    { key: 'updatedAt', label: t('kb.updatedCol'), render: (r) => html`<span class="nowrap">${i18n.date(r.updatedAt)}</span>`, searchable: false },
  ];
  return html`<div class="page-head"><div><h1>${t('sup.title')}</h1><div class="sub">${manage ? t('sup.subOwner') : t('sup.sub')}</div></div><div class="btn-row"><a class="btn btn-primary" href="#/support/new">${icon('plus', 16)}${t('sup.new')}</a></div></div>
    <section class="card flush">${dataTable(app, { id: 'support', columns: cols, rows, toolbar: sel, state: app.tableState('support'), empty: t('sup.none') })}</section>`;
}

export function newForm(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const art = q.article ? repo.get('kbArticles', q.article) : null;
  const ctxRoute = q.route ? String(q.route) : '';
  const artTitle = art ? localized(publishedRevision(repo, art), i18n.lang).title : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/support">${t('sup.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('sup.new')}</span></nav>
    <div class="page-head"><div><h1>${t('sup.new')}</h1><div class="sub">${t('sup.newSub')}</div></div></div>
    <form class="card stack" id="sup-form" data-submit="supCreate" data-route="${ctxRoute}" data-article="${art ? art.id : ''}">
      <div class="field"><label for="sup-cat">${t('sup.category')}</label><select class="select" id="sup-cat" name="category">${SUPPORT_CATEGORIES.map((c) => html`<option value="${c}">${t(`sup.cat.${c}`)}</option>`)}</select></div>
      <div class="field"><label for="sup-subject">${t('sup.subject')}<span class="req" aria-hidden="true">*</span></label><input class="input" id="sup-subject" name="subject" maxlength="120" required value="${artTitle ? `${t('sup.aboutArticle')}: ${artTitle}` : ''}"></div>
      <div class="field"><label for="sup-msg">${t('sup.message')}<span class="req" aria-hidden="true">*</span></label><textarea class="input" id="sup-msg" name="message" rows="7" maxlength="4000" required></textarea><small class="muted">${t('sup.messageHelp')}</small></div>
      ${art || ctxRoute ? html`<p class="muted small">${icon('info', 14)} ${t('sup.contextNote')}${art ? html` <a href="#/kb/${art.id}">${artTitle}</a>` : ''}${ctxRoute ? html` <code>${ctxRoute}</code>` : ''}</p>` : ''}
      <div class="btn-row"><button class="btn btn-primary" type="submit">${icon('send', 16)}${t('sup.send')}</button><a class="btn btn-ghost" href="#/support">${t('common.cancel')}</a></div></form>
    ${card({ title: t('sup.tryFirst'), icon: 'book-open', body: html`<p>${t('sup.tryFirstBody')} <a href="#/kb">${t('kb.helpTitle')}</a></p>` })}`;
}

export const actions = {
  supFilter(app, el) { location.hash = el.value ? `#/support?status=${el.value}` : '#/support'; },
  supCreate(app, form) {
    const fd = new FormData(form);
    const context = {};
    if (form.dataset.route) context.route = form.dataset.route;
    if (form.dataset.article) context.articleId = form.dataset.article;
    const r = app.run('support.create', { category: fd.get('category'), subject: fd.get('subject'), message: fd.get('message'), context });
    if (r.ok) { app.toast(app.t('sup.sentToast', { number: r.result.number })); location.hash = `#/support/${r.result.id}`; }
  },
};
