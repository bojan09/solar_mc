import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { KINDS } from '../../domain/knowledge.js';
import { searchArticles, excerpt } from '../../domain/kbSearch.js';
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
  const item = (r) => html`<li><a href="#/kb/${r.a.id}"><strong>${r.title}</strong></a> <span class="muted small">· ${t(`kb.kinds.${r.a.kind}`)}</span>${r.summary || query ? html`<div class="muted small">${query ? excerpt(r.body, query) || r.summary : r.summary}</div>` : ''}</li>`;
  let body;
  if (query) body = card({ title: t('kb.results', { n: rows.length }), icon: 'search', body: rows.length ? html`<ul class="kb-list">${rows.map(item)}</ul>` : html`<p class="muted">${t('kb.noResults')}</p>` });
  else {
    const groups = cats.map((c) => ({ c, items: rows.filter((r) => r.a.categoryId === c.id) })).filter((g) => g.items.length);
    body = groups.length ? html`<div class="kb-cats">${groups.map((g) => card({ title: catName(app, g.c.id), icon: 'book-open', actions: pill(String(g.items.length), 'neutral'), body: html`<ul class="kb-list">${g.items.map(item)}</ul>` }))}</div>`
      : html`<div class="empty-state">${t('kb.nothingYet')}</div>`;
  }
  return html`<div class="page-head"><div><h1>${t('kb.helpTitle')}</h1><div class="sub">${t('kb.helpSub', { role: t(`role.${app.user.role}`) })}</div></div>
    <div class="btn-row">${rows.length ? html`<button class="btn" type="button" data-action="kbPdfManual">${icon('file-text', 16)}${t('kb.downloadManual')}</button>` : ''}${manage ? html`<a class="btn" href="#/knowledge">${icon('pencil', 16)}${t('kb.manage')}</a>` : ''}</div></div>
    ${bar}${body}`;
}

export const actions = {
  kbSearch(app, form) { const v = form.elements.q.value.trim(); const k = new URLSearchParams((location.hash.split('?')[1]) || '').get('kind'); location.hash = `#/kb?${new URLSearchParams({ ...(v ? { q: v } : {}), ...(k ? { kind: k } : {}) })}`; },
  kbKind(app, el) { const p = new URLSearchParams((location.hash.split('?')[1]) || ''); if (el.dataset.kind) p.set('kind', el.dataset.kind); else p.delete('kind'); const s = p.toString(); location.hash = `#/kb${s ? `?${s}` : ''}`; },
};
