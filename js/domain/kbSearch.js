import { canRead, localized, publishedRevision, revisionOf } from './knowledge.js';
import { plainText } from './markdown.js';

// Local, dependency-free search over the articles a person may read. Every word must match somewhere;
// title matches rank above tags, summary and text. Case-insensitive; Macedonian and English are both searched.
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFC');
export const tokens = (q) => norm(q).split(/[\s,.;:!?()"„“]+/).filter((w) => w.length > 1 || /\d/.test(w));

export function readable(repo, user, manage) {
  return repo.all('kbArticles').filter((a) => canRead(user, a, manage));
}
export function articleText(repo, a, lang, manage) {
  const rev = (manage && !a.publishedRev ? revisionOf(repo, a, a.draftRev || a.lastRev) : null) || publishedRevision(repo, a);
  const mine = localized(rev, lang);
  const other = localized(rev, lang === 'mk' ? 'en' : 'mk');
  return { rev, title: mine.title, summary: mine.summary, body: mine.body, otherTitle: other.title, otherBody: other.body };
}
export function searchArticles(repo, user, manage, lang, query, { kind = '', categoryId = '' } = {}) {
  const words = tokens(query);
  const rows = [];
  for (const a of readable(repo, user, manage)) {
    if (kind && a.kind !== kind) continue;
    if (categoryId && a.categoryId !== categoryId) continue;
    const x = articleText(repo, a, lang, manage);
    if (!x.rev) continue;
    if (!words.length) { rows.push({ a, score: 0, ...x }); continue; }
    const title = norm(`${x.title} ${x.otherTitle}`), tags = norm((a.tags || []).join(' ')), sum = norm(x.summary), body = norm(`${plainText(x.body)} ${plainText(x.otherBody)}`);
    let score = 0, all = true;
    for (const w of words) {
      const s = (title.includes(w) ? 8 : 0) + (tags.includes(w) ? 4 : 0) + (sum.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0);
      if (!s) { all = false; break; }
      score += s;
    }
    if (all) rows.push({ a, score, ...x });
  }
  return rows.sort((p, q) => q.score - p.score || p.title.localeCompare(q.title, lang));
}
// A short excerpt around the first match for result lists.
export function excerpt(text, query, len = 140) {
  const plain = plainText(text);
  const w = tokens(query)[0];
  const at = w ? norm(plain).indexOf(w) : -1;
  if (at < 0) return plain.slice(0, len) + (plain.length > len ? '…' : '');
  const from = Math.max(0, at - 40);
  return (from ? '…' : '') + plain.slice(from, from + len) + (plain.length > from + len ? '…' : '');
}
