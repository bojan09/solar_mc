import { kbCategories, kbManuals } from './knowledge.js';
import { academyRecords } from './academy.js';
import { newsRecords } from './news.js';

// Bump when the starter documentation, learning paths, assessments or release notes change. On start the app compares this number
// with the one stored in the data and, when behind, brings the starter content up to date without touching what the Owner edited:
//  - missing records are added;
//  - a starter record the Owner never changed (same updatedAt as createdAt, updated by "system") is replaced by the new version;
//  - anything the Owner edited, published a new version of, or withdrew is left exactly as it is.
export const CONTENT_VERSION = 1;

const untouched = (r) => !r.updatedBy || r.updatedBy === 'system' ? r.updatedAt === r.createdAt : false;

export function refreshStarterContent(repo) {
  const have = repo.get('meta', 'contentVersion')?.value || 0;
  if (have >= CONTENT_VERSION) return { updated: 0, added: 0 };
  let updated = 0, added = 0;
  const upsert = (c, rec, canReplace) => {
    const cur = repo.get(c, rec.id);
    if (!cur) { repo.put(c, rec); added += 1; return; }
    if (canReplace(cur)) { repo.put(c, { ...rec, createdAt: cur.createdAt, updatedAt: cur.createdAt }); updated += 1; }
  };
  for (const org of repo.all('orgs')) {
    for (const r of kbCategories(org.id, '2026-12-05T00:00:00Z')) if (!repo.get('kbCategories', r.id)) { repo.put('kbCategories', r); added += 1; }
    const m = kbManuals(org.id, '2026-12-05T00:00:00Z');
    for (const a of m.articles) {
      const cur = repo.get('kbArticles', a.id);
      const rev = m.revisions.find((r) => r.articleId === a.id);
      if (!cur) { repo.put('kbArticles', a); repo.put('kbRevisions', rev); added += 2; continue; }
      // never overwrite an article the Owner has worked on (any version beyond the starter, an edit, or an unpublish)
      if (cur.starter && cur.lastRev === 1 && cur.updatedAt === cur.createdAt && cur.status === 'published') { repo.put('kbArticles', { ...a, createdAt: cur.createdAt, updatedAt: cur.createdAt, reviewedAt: cur.reviewedAt || a.reviewedAt }); repo.put('kbRevisions', { ...rev, createdAt: cur.createdAt, publishedAt: repo.get('kbRevisions', rev.id)?.publishedAt || rev.publishedAt }); updated += 2; }
    }
    const a = academyRecords(org.id, '2026-12-05T00:00:00Z');
    for (const [c, list] of [['lrnPaths', a.paths], ['lrnModules', a.modules], ['lrnLessons', a.lessons], ['lrnAssessments', a.assessments]]) for (const r of list) upsert(c, r, untouched);
    for (const r of newsRecords(org.id)) if (!repo.get('announcements', r.id)) { repo.put('announcements', r); added += 1; }
  }
  repo.put('meta', { id: 'contentVersion', value: CONTENT_VERSION });
  return { updated, added };
}
