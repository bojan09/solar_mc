import { html } from '../html.js';
import { icon } from '../icons.js';
import { pill } from '../components/badge.js';
import { canRead, localized, revisionOf, publishedRevision, needsUpdate, translated } from '../../domain/knowledge.js';
import { catName, bodyHtml, staleLabel } from './kbCommon.js';
import { feedbackId, feedbackSummary } from '../../domain/support.js';
import { notFound } from './common.js';

// Reader. Staff see the published revision; the Owner can also open a draft or an older revision with ?rev=.
export const title = (app, { id }) => { const a = app.repo.get('kbArticles', id); return a && canRead(app.user, a, app.can('manageKnowledge')) ? localized(publishedRevision(app.repo, a) || revisionOf(app.repo, a, a.lastRev), app.i18n.lang).title : app.t('notfound.title'); };

export function render(app, { id }, query = {}) {
  const { t, repo, i18n } = app;
  const manage = app.can('manageKnowledge');
  const a = repo.get('kbArticles', id);
  if (!a || !canRead(app.user, a, manage)) return notFound(app);
  const n = manage && Number(query.rev) ? Number(query.rev) : null;
  const rev = (n && revisionOf(repo, a, n)) || publishedRevision(repo, a) || (manage ? revisionOf(repo, a, a.draftRev || a.lastRev) : null);
  if (!rev) return notFound(app);
  const c = localized(rev, i18n.lang);
  const related = (a.related || []).map((rid) => repo.get('kbArticles', rid)).filter((r) => r && r.publishedRev && canRead(app.user, r, false));
  const mgr = manage ? html`<div class="kb-mgr">${a.status === 'published' ? pill(t('kb.status.published'), 'ok') : pill(t(`kb.status.${a.status}`), 'warn')}
    ${rev.n !== a.publishedRev ? pill(t('kb.viewingRev', { n: rev.n }), 'info') : ''}${needsUpdate(a) ? pill(t('kb.needsUpdate'), 'warn') : ''}
    <a class="btn btn-sm" href="#/knowledge/${a.id}">${icon('pencil', 14)}${t('kb.edit')}</a></div>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/kb">${t('kb.helpTitle')}</a>${icon('chevron-right', 12)}<span aria-current="page">${c.title}</span></nav>
  <article class="card kb-article" data-article="${a.id}">
    <header><div class="muted small">${catName(app, a.categoryId)} · ${t(`kb.kinds.${a.kind}`)}</div><h1>${c.title}</h1>${c.summary ? html`<p class="kb-summary">${c.summary}</p>` : ''}${mgr}</header>
    ${c.fallback ? html`<p class="notice" role="note">${t('kb.fallback', { lang: t(`lang.${c.lang}`) })}</p>` : ''}
    ${manage && needsUpdate(a) ? html`<p class="notice warn" role="note">${t('kb.staleNote', { features: staleLabel(app, a) })}</p>` : ''}
    ${bodyHtml(app, a, c.body)}
    ${related.length ? html`<section class="kb-related" aria-labelledby="kb-rel"><h2 id="kb-rel">${t('kb.related')}</h2><ul class="kb-list">${related.map((r) => html`<li><a href="#/kb/${r.id}">${localized(publishedRevision(repo, r), i18n.lang).title}</a></li>`)}</ul></section>` : ''}
    <div class="btn-row"><button class="btn btn-sm" type="button" data-action="kbPdfArticle" data-id="${a.id}">${icon('file-text', 14)}${t('kb.downloadPdf')}</button></div>
    ${a.status === 'published' ? feedbackBox(app, a) : ''}
    <footer class="muted small">${t('kb.updated', { date: i18n.date(a.updatedAt) })}${manage ? html` · ${t('kb.translations')}: ${['mk', 'en'].map((l) => `${l.toUpperCase()} ${translated(rev, l) ? '✓' : '✗'}`).join(' · ')}` : ''}</footer>
  </article>`;
}

function feedbackBox(app, a) {
  const { t, repo, user } = app;
  const mine = repo.get('kbFeedback', feedbackId(user.id, a.id));
  const sum = app.can('manageKnowledge') ? feedbackSummary(repo, a.id) : null;
  return html`<section class="kb-feedback" aria-labelledby="kb-fb-h" data-feedback="${mine ? (mine.helpful ? 'yes' : 'no') : ''}"><h2 id="kb-fb-h">${t('kb.fb.title')}</h2>
    <div class="btn-row"><button class="btn btn-sm" type="button" data-action="kbFeedback" data-id="${a.id}" data-helpful="1" aria-pressed="${!!mine?.helpful}">${icon('circle-check', 14)}${t('kb.fb.yes')}</button><button class="btn btn-sm" type="button" data-action="kbFeedback" data-id="${a.id}" data-helpful="0" aria-pressed="${mine ? !mine.helpful : false}">${icon('circle-x', 14)}${t('kb.fb.no')}</button>
      <a class="btn btn-sm btn-ghost" href="#/support/new?article=${a.id}">${icon('send', 14)}${t('kb.fb.ask')}</a></div>
    ${mine ? html`<p class="muted small">${t('kb.fb.thanks')}${mine.comment ? html` · “${mine.comment}”` : ''}</p>` : ''}
    ${sum ? html`<p class="muted small">${t('kb.fb.summary', { yes: sum.helpful, no: sum.notHelpful })}</p>` : ''}</section>`;
}

export const actions = {
  async kbFeedback(app, el) {
    const helpful = el.dataset.helpful === '1';
    let comment;
    if (!helpful) {
      const v = await app.form({ title: app.t('kb.fb.noTitle'), submitLabel: app.t('kb.fb.send'), fields: [{ name: 'comment', label: app.t('kb.fb.what'), type: 'textarea', help: app.t('kb.fb.optional') }] });
      if (!v) return;
      comment = v.comment;
    }
    const r = app.run('kb.feedback', { articleId: el.dataset.id, helpful, comment });
    if (r.ok) app.toast(app.t('kb.fb.thanks'));
  },
};
