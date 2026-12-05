import { html, raw } from '../html.js';
import { renderMarkdown } from '../../domain/markdown.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { KINDS } from '../../domain/knowledge.js';
import { searchArticles, excerpt, qaItems, highlight } from '../../domain/kbSearch.js';
import { catName } from './kbCommon.js';

// V3.4 reader entry: the manuals the signed-in person may read, grouped by category, with local search.
export const title = (app) => app.t('kb.helpTitle');

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const manage = app.can('manageKnowledge');
  const query = String(q.q || '').trim();
  const kind = KINDS.includes(q.kind) ? q.kind : '';
  const rows = searchArticles(repo, app.user, false, i18n.lang, query, { kind });
  const cats = repo.all('kbCategories').sort((a, b) => a.order - b.order);
  const bar = html`<form class="kb-search" role="search" data-submit="kbSearch"><label class="sr-only" for="kb-q">${t('kb.search')}</label>${icon('search', 16)}<input class="input" id="kb-q" name="q" type="search" value="${query}" placeholder="${t('kb.searchPlaceholder')}" autocomplete="off">
    <div class="chips" role="group" aria-label="${t('kb.kind')}"><button type="button" data-action="kbKind" data-kind="" aria-pressed="${kind === ''}">${t('kb.allKinds')}</button>${KINDS.map((k) => html`<button type="button" data-action="kbKind" data-kind="${k}" aria-pressed="${kind === k}">${t(`kb.kinds.${k}`)}</button>`)}</div></form>`;
  const item = (r) => html`<li><a href="#/kb/${r.a.id}"><strong>${raw(highlight(r.title, query))}</strong></a> <span class="muted small">· ${t(`kb.kinds.${r.a.kind}`)}</span>${r.summary || query ? html`<div class="muted small">${raw(highlight(query ? excerpt(r.body, query) || r.summary : r.summary, query))}</div>` : ''}</li>`;
  const qa = (x) => html`<details class="kb-qa"><summary>${raw(highlight(x.q, query))}</summary><div class="kb-body">${raw(renderMarkdown(x.answer))}<p class="muted small">${t('kb.fromArticle')} <a href="#/kb/${x.a.id}">${x.articleTitle}</a></p></div></details>`;
  let body;
  if (kind === 'faq' || kind === 'troubleshooting') {
    const items = qaItems(repo, app.user, false, i18n.lang, query, [kind]);
    body = card({ title: t(`kb.qaTitle.${kind}`, { n: items.length }), icon: 'circle-help', body: items.length ? html`<div class="kb-qas">${items.map(qa)}</div>` : html`<p class="muted">${t('kb.noResults')}</p>` });
  } else if (query) body = card({ title: t('kb.results', { n: rows.length }), icon: 'search', body: rows.length ? html`<ul class="kb-list">${rows.map(item)}</ul>` : html`<p class="muted">${t('kb.noResults')}</p>` });
  else {
    const groups = cats.map((c) => ({ c, items: rows.filter((r) => r.a.categoryId === c.id) })).filter((g) => g.items.length);
    body = groups.length ? html`<div class="kb-cats">${groups.map((g) => card({ title: catName(app, g.c.id), icon: 'book-open', actions: pill(String(g.items.length), 'neutral'), body: html`<ul class="kb-list">${g.items.map(item)}</ul>` }))}</div>`
      : html`<div class="empty-state">${t('kb.nothingYet')}</div>`;
  }
  const start = !query && !kind ? html`<div class="kb-start">
    <a class="kb-tile" href="#/onboarding">${icon('graduation-cap', 18)}<span><strong>${t('onb.title')}</strong><small>${t('kb.startOnb')}</small></span></a>
    <a class="kb-tile" href="#/tours">${icon('play', 18)}<span><strong>${t('tour.title')}</strong><small>${t('kb.startTours')}</small></span></a>
    <a class="kb-tile" href="#/kb?kind=faq">${icon('circle-help', 18)}<span><strong>${t('kb.kinds.faq')}</strong><small>${t('kb.startFaq')}</small></span></a>
    <a class="kb-tile" href="#/kb?kind=troubleshooting">${icon('wrench', 18)}<span><strong>${t('kb.kinds.troubleshooting')}</strong><small>${t('kb.startTrouble')}</small></span></a></div>` : '';
  return html`<div class="page-head"><div><h1>${t('kb.helpTitle')}</h1><div class="sub">${t('kb.helpSub', { role: t(`role.${app.user.role}`) })}</div></div>
    <div class="btn-row">${rows.length ? html`<button class="btn" type="button" data-action="kbPdfManual">${icon('file-text', 16)}${t('kb.downloadManual')}</button>` : ''}${manage ? html`<a class="btn" href="#/knowledge">${icon('pencil', 16)}${t('kb.manage')}</a>` : ''}</div></div>
    ${bar}${start}${body}`;
}

export const actions = {
  kbSearch(app, form) { const v = form.elements.q.value.trim(); const k = new URLSearchParams((location.hash.split('?')[1]) || '').get('kind'); location.hash = `#/kb?${new URLSearchParams({ ...(v ? { q: v } : {}), ...(k ? { kind: k } : {}) })}`; },
  kbKind(app, el) { const p = new URLSearchParams((location.hash.split('?')[1]) || ''); if (el.dataset.kind) p.set('kind', el.dataset.kind); else p.delete('kind'); const s = p.toString(); location.hash = `#/kb${s ? `?${s}` : ''}`; },
};
