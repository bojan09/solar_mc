import { html } from '../html.js';
import { icon } from '../icons.js';
import { pill } from '../components/badge.js';
import { canSeeRequest } from '../../domain/support.js';
import { localized, publishedRevision } from '../../domain/knowledge.js';

export const title = (app, { id }) => app.repo.get('supportRequests', id)?.number || app.t('sup.title');
const TONE = { open: 'warn', in_progress: 'info', resolved: 'ok', closed: 'neutral' };

export function render(app, { id }) {
  const { t, repo, i18n } = app;
  const manage = app.can('manageKnowledge');
  const r = repo.get('supportRequests', id);
  if (!r || !canSeeRequest(app.user, r, manage)) return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
  const art = r.context?.articleId ? repo.get('kbArticles', r.context.articleId) : null;
  const closed = r.status === 'closed';
  const opts = manage ? ['open', 'in_progress', 'resolved', 'closed'] : ['closed'];
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/support">${t('sup.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${r.number}</span></nav>
    <div class="page-head"><div><h1>${r.subject}</h1><div class="sub"><span class="mono">${r.number}</span> · ${t(`sup.cat.${r.category}`)} · ${manage ? `${r.userName} (${t(`role.${r.role}`)}) · ` : ''}${pill(t(`sup.status.${r.status}`), TONE[r.status])}</div></div></div>
    ${r.context?.route || art ? html`<p class="muted small">${t('sup.contextNote')}${art ? html` <a href="#/kb/${art.id}">${localized(publishedRevision(repo, art), i18n.lang).title}</a>` : ''}${r.context.route ? html` <a href="#${r.context.route}"><code>${r.context.route}</code></a>` : ''}</p>` : ''}
    <ol class="sup-thread" aria-label="${t('sup.thread')}">${r.messages.map((m) => html`<li class="sup-msg ${m.by === 'owner' ? 'is-owner' : ''}" data-msg="${m.by}"><header><strong>${m.authorName}</strong> <span class="muted small">${m.by === 'owner' ? t('sup.fromOwner') : t('sup.fromRequester')} · ${i18n.dateTime(m.at)}</span></header><p>${m.text}</p></li>`)}</ol>
    ${closed ? html`<p class="notice" role="note">${t('sup.closedNote')}</p>` : html`<form class="card stack" data-submit="supReply" data-id="${r.id}"><div class="field"><label for="sup-reply">${t('sup.reply')}</label><textarea class="input" id="sup-reply" name="text" rows="4" maxlength="4000" required></textarea></div>
      <div class="btn-row"><button class="btn btn-primary" type="submit">${icon('send', 16)}${t('sup.send')}</button>
        ${opts.filter((s) => s !== r.status).map((s) => html`<button class="btn" type="button" data-action="supStatus" data-id="${r.id}" data-status="${s}">${t(`sup.set.${s}`)}</button>`)}</div></form>`}
    ${closed && manage ? html`<div class="btn-row"><button class="btn" type="button" data-action="supStatus" data-id="${r.id}" data-status="open">${t('sup.set.open')}</button></div>` : ''}`;
}

export const actions = {
  supReply(app, form) { const r = app.run('support.reply', { requestId: form.dataset.id, text: new FormData(form).get('text') }); if (r.ok) app.toast(app.t('sup.replyToast')); },
  supStatus(app, el) { app.run('support.setStatus', { requestId: el.dataset.id, status: el.dataset.status }); },
};
