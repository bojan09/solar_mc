import { readable } from './kbSearch.js';
import { localized, publishedRevision } from './knowledge.js';
import { CONTEXT } from '../content/context.js';

// V3.8: readable articles attached to a screen (route path), in a stable order (starter order, then title).
export function helpFor(repo, user, routePath, lang) {
  if (!routePath) return [];
  return readable(repo, user, false)
    .filter((a) => (a.contextRoutes || []).includes(routePath))
    .map((a) => ({ a, title: localized(publishedRevision(repo, a), lang).title }))
    .map((x) => ({ ...x, rank: x.a.starter ? Math.max(0, (CONTEXT[routePath] || []).indexOf(x.a.id.replace(/^kba_man_/, ''))) : 100 }))
    .sort((x, y) => x.rank - y.rank || x.title.localeCompare(y.title, lang));
}
