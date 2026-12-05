import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { needsUpdate, localized, revisionOf, publishedRevision, KINDS } from '../../domain/knowledge.js';
import { plainText } from '../../domain/markdown.js';
import { catName, titleOf, staleLabel } from './kbCommon.js';
import { feedbackSummary } from '../../domain/support.js';

// V3.6 documentation management list (Owner).
export const title = (app) => app.t('kb.manage');
const TONE = { draft: 'neutral', published: 'ok', unpublished: 'warn' };

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const f = { status: q.status || '', cat: q.cat || '', stale: q.stale === '1' };
  const all = repo.all('kbArticles');
  const rows = all.filter((a) => (!f.status || a.status === f.status) && (!f.cat || a.categoryId === f.cat) && (!f.stale || needsUpdate(a)))
    .map((a) => {
      const rev = publishedRevision(repo, a) || revisionOf(repo, a, a.draftRev || a.lastRev);
      return { ...a, _title: titleOf(app, a), _cat: catName(app, a.categoryId), _text: `${a.tags.join(' ')} ${plainText(localized(rev, 'mk').body)} ${plainText(localized(rev, 'en').body)}` };
    });
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="kb-${key}" data-change="kbFilter" data-key="${key}"><option value="">${label}</option>${opts.map(([v, l]) => html`<option value="${v}" ${f[key] === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`${sel('status', t('kb.statusCol'), ['draft', 'published', 'unpublished'].map((s) => [s, t(`kb.status.${s}`)]))}${sel('cat', t('kb.category'), repo.all('kbCategories').sort((a, b) => a.order - b.order).map((c) => [c.id, catName(app, c.id)]))}
    <label class="check"><input type="checkbox" id="kb-stale" data-change="kbFilter" data-key="stale" ${f.stale ? 'checked' : ''}><span>${t('kb.onlyStale')}</span></label>`;
  const cols = [
    { key: '_title', label: t('kb.articleTitle'), text: (r) => `${r._title} ${r._text}`, sortValue: (r) => r._title, render: (r) => html`<a href="#/knowledge/${r.id}">${r._title}</a>${needsUpdate(r) ? html` ${pill(t('kb.needsUpdate'), 'warn')}` : ''}` },
    { key: '_cat', label: t('kb.category') },
    { key: 'kind', label: t('kb.kind'), render: (r) => t(`kb.kinds.${r.kind}`), searchable: false },
    { key: 'audience', label: t('kb.audience'), render: (r) => r.audience.map((x) => t(`role.${x}`)).join(', '), searchable: false },
    { key: 'status', label: t('kb.statusCol'), render: (r) => html`${pill(t(`kb.status.${r.status}`), TONE[r.status])}${r.draftRev && r.status !== 'draft' ? html` ${pill(t('kb.hasDraft'), 'info')}` : ''}`, searchable: false },
    { key: 'fb', label: t('kb.fb.col'), searchable: false, sortable: false, render: (r) => { const f = feedbackSummary(repo, r.id); return f.total ? html`<span title="${t('kb.fb.summary', { yes: f.helpful, no: f.notHelpful })}">${f.helpful} / ${f.notHelpful}</span>` : '—'; } },
    { key: 'publishedRev', label: t('kb.rev'), render: (r) => (r.publishedRev ? `v${r.publishedRev}` : '—'), searchable: false },
    { key: 'updatedAt', label: t('kb.updatedCol'), render: (r) => html`<span class="nowrap">${i18n.date(r.updatedAt)}</span>`, searchable: false },
  ];
  const stale = all.filter(needsUpdate);
  const alert = stale.length ? html`<p class="notice warn" role="status">${icon('alert-triangle', 16)} ${t('kb.staleCount', { n: stale.length })} <a href="#/knowledge?stale=1">${t('kb.showThem')}</a></p>` : '';
  return html`<div class="page-head"><div><h1>${t('kb.manage')}</h1><div class="sub">${t('kb.manageSub')}</div></div><div class="btn-row"><a class="btn btn-primary" href="#/knowledge/new">${icon('plus', 16)}${t('kb.newArticle')}</a></div></div>
    ${alert}
    <section class="card flush">${dataTable(app, { id: 'kb', columns: cols, rows, toolbar, state: app.tableState('kb'), empty: t('kb.none') })}</section>
    ${card({ title: t('kb.categories'), icon: 'book-open', body: html`<ul class="plain-list">${repo.all('kbCategories').sort((a, b) => a.order - b.order).map((c) => html`<li>${catName(app, c.id)} <span class="muted small">· ${c.audience.map((x) => t(`role.${x}`)).join(', ')} · ${t('kb.articlesN', { n: repo.where('kbArticles', (a) => a.categoryId === c.id).length })}</span></li>`)}</ul>` })}`;
}
void KINDS; void staleLabel;

export const actions = {
  kbFilter(app, el) {
    const q = new URLSearchParams((location.hash.split('?')[1]) || '');
    const v = el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value;
    if (v) q.set(el.dataset.key, v); else q.delete(el.dataset.key);
    const s = q.toString();
    location.hash = `#/knowledge${s ? `?${s}` : ''}`;
  },
};
