import { html } from '../html.js';
import { icon } from '../icons.js';
import { pill } from '../components/badge.js';

export const title = (app) => app.t('cert.title');

export function render(app, { id }) {
  const { t, repo, i18n } = app;
  const c = repo.get('lrnCertificates', id);
  if (!c || (c.userId !== app.user.id && !app.can('manageKnowledge'))) return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
  const path = c.pathTitle?.[i18n.lang] || c.pathTitle?.mk || '';
  const manage = app.can('manageKnowledge');
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/academy">${t('acad.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${c.number}</span></nav>
    <article class="card cert" data-cert="${c.number}"><div class="cert-frame">
      <p class="muted">${t('cert.subtitle')}</p><h1>${t('cert.title')}</h1><p>${t('cert.certifies')}</p><p class="cert-name">${c.userName}</p><p>${t('cert.completed', { path })}</p>
      <dl class="cert-meta"><div><dt>${t('cert.number')}</dt><dd>${c.number}</dd></div><div><dt>${t('cert.issued')}</dt><dd>${i18n.date(c.issuedAt)}</dd></div><div><dt>${t('cert.lessons')}</dt><dd>${c.lessons}</dd></div><div><dt>${t('cert.time')}</dt><dd>${c.minutes} ${t('acad.min')}</dd></div><div><dt>${t('cert.score')}</dt><dd>${c.quizPct ? `${c.quizPct}%` : '—'}</dd></div></dl>
      ${c.revokedAt ? html`<p class="notice warn" role="status">${pill(t('cert.revoked'), 'warn')} ${i18n.date(c.revokedAt)} — ${c.revokeReason}</p>` : ''}
      <p class="muted small">${t('cert.notice')}</p></div>
      <div class="btn-row"><button class="btn btn-primary" type="button" data-action="certPdf" data-id="${c.id}">${icon('file-text', 16)}${t('cert.download')}</button>${manage && !c.revokedAt ? html`<button class="btn" type="button" data-action="certRevoke" data-id="${c.id}">${t('cert.revoke')}</button>` : ''}</div></article>`;
}

export const actions = {
  async certRevoke(app, el) {
    const v = await app.form({ title: app.t('cert.revoke'), submitLabel: app.t('cert.revoke'), danger: true, fields: [{ name: 'reason', label: app.t('cert.reason'), required: true }] });
    if (v) app.run('academy.certificateRevoke', { certificateId: el.dataset.id, reason: v.reason });
  },
};
