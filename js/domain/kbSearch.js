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

// ---- V3.7 Help Center helpers ----
// Question-and-answer pairs from FAQ and troubleshooting articles: every "##" heading is a question, the text under it the answer.
export function qaItems(repo, user, manage, lang, query = '', kinds = ['faq', 'troubleshooting']) {
  const words = tokens(query);
  const out = [];
  for (const a of readable(repo, user, manage)) {
    if (!kinds.includes(a.kind)) continue;
    const x = articleText(repo, a, lang, manage);
    if (!x.rev) continue;
    const parts = String(x.body).split(/^##\s+/m);
    for (const part of parts.slice(1)) {
      const nl = part.indexOf('\n');
      const q = (nl < 0 ? part : part.slice(0, nl)).trim();
      const ans = nl < 0 ? '' : part.slice(nl + 1).trim();
      if (!q || !ans) continue;
      const hay = norm(`${q} ${plainText(ans)}`);
      if (words.every((w) => hay.includes(w))) out.push({ a, q, answer: ans, articleTitle: x.title });
    }
  }
  return out;
}
// Wraps matches in <mark>; everything else is escaped. Returns an HTML string for use with raw().
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => MAP[c]);
export function highlight(text, query) {
  const words = [...new Set(tokens(query))].sort((a, b) => b.length - a.length);
  const src = String(text ?? '');
  if (!words.length) return escHtml(src);
  const low = norm(src);
  const marks = [];
  for (const w of words) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) marks.push([i, i + w.length]);
  marks.sort((a, b) => a[0] - b[0]);
  let out = '', pos = 0;
  for (const [s, e] of marks) { if (s < pos) continue; out += escHtml(src.slice(pos, s)) + `<mark>${escHtml(src.slice(s, e))}</mark>`; pos = e; }
  return out + escHtml(src.slice(pos));
}
