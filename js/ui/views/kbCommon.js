import { html, raw } from '../html.js';
import { renderMarkdown } from '../../domain/markdown.js';
import { localized, revisionOf, publishedRevision, staleFeatures } from '../../domain/knowledge.js';

export const catName = (app, id) => app.repo.get('kbCategories', id)?.name?.[app.i18n.lang] || app.repo.get('kbCategories', id)?.name?.mk || '—';
export const titleOf = (app, a) => {
  const rev = publishedRevision(app.repo, a) || revisionOf(app.repo, a, a.draftRev || a.lastRev);
  return localized(rev, app.i18n.lang).title || a.id;
};
// Rendered body: images resolve only to images stored on the same article.
export function bodyHtml(app, a, text) {
  const imgs = new Map(app.repo.where('kbImages', (i) => i.articleId === a.id).map((i) => [i.id, i.dataUrl]));
  return raw(`<div class="kb-body">${renderMarkdown(text, { image: (id) => imgs.get(id) })}</div>`);
}
export const staleLabel = (app, a) => staleFeatures(a).map((f) => app.t(`kb.feature.${f}`)).join(', ');
export const updated = (app, a) => app.i18n.date(a.updatedAt);
export { html };
