import { ROLE_IDS } from './permissions.js';

// V3.6 documentation model. Articles are data the Owner edits; each article keeps immutable published revisions,
// at most one draft, and says which product features it describes so it can be flagged when a feature changes.
export const KINDS = ['manual', 'guide', 'faq', 'troubleshooting'];
export const LANGS = ['mk', 'en'];
export const MAX_IMAGE_BYTES = 1_500_000;
export const MAX_BODY = 60_000;

// Bump a feature's number whenever its behaviour or screens change. Articles stamped with an older number are flagged
// "may need updating" until the Owner reviews or republishes them.
export const FEATURE_VERSIONS = {
  dashboard: 1, workOrders: 1, myWork: 1, inspections: 1, faults: 1, equipment: 1, plants: 1, topology: 1, documents: 1,
  inventory: 1, purchasing: 1, maintenancePlans: 1, employees: 1, roles: 1, export: 1, backups: 1, qr: 1, notifications: 1,
  onboarding: 1, tours: 1, search: 1,
};
export const FEATURES = Object.keys(FEATURE_VERSIONS);
export const stampFeatures = (ids) => [...new Set(ids)].filter((f) => FEATURES.includes(f)).map((id) => ({ id, v: FEATURE_VERSIONS[id] }));
// Feature ids whose current version is newer than the one the article was last reviewed against.
export const staleFeatures = (a) => (a.features || []).filter((f) => (FEATURE_VERSIONS[f.id] || 1) > (f.v || 1)).map((f) => f.id);
export const needsUpdate = (a) => staleFeatures(a).length > 0;

export const revisionId = (articleId, n) => `kbr_${articleId}_${n}`;
export const revisionsOf = (repo, articleId) => repo.where('kbRevisions', (r) => r.articleId === articleId).sort((a, b) => b.n - a.n);
export const revisionOf = (repo, a, n) => repo.get('kbRevisions', revisionId(a.id, n));
export const publishedRevision = (repo, a) => (a.publishedRev ? revisionOf(repo, a, a.publishedRev) : null);

// Content for a language; falls back to the other language and says so.
export function localized(rev, lang) {
  const pick = (l) => rev?.content?.[l];
  const has = (c) => c && (c.title || c.body);
  const first = has(pick(lang)) ? lang : LANGS.find((l) => has(pick(l)));
  const c = (first && pick(first)) || { title: '', summary: '', body: '' };
  return { title: c.title || '', summary: c.summary || '', body: c.body || '', lang: first || lang, fallback: !!first && first !== lang };
}
export const translated = (rev, l) => !!(rev?.content?.[l]?.title && rev?.content?.[l]?.body);

export const audienceOf = (a) => (a.audience?.length ? a.audience : ['admin']);
// Readers see published articles meant for their role. Managers see everything (drafts, unpublished).
export function canRead(user, a, manage) {
  if (!user || !a) return false;
  if (manage) return true;
  return a.status === 'published' && !!a.publishedRev && (user.role === 'admin' || audienceOf(a).includes(user.role));
}
export const normAudience = (arr) => {
  const set = [...new Set(arr || [])];
  return set.length > 1 ? set.filter((r) => r !== 'admin') : set;
};
export const validAudience = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((r) => ROLE_IDS.includes(r));
export const normTags = (arr) => [...new Set((arr || []).map((x) => String(x).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12);

// Screens an article explains (route paths such as /work-orders/:id), in the Owner's editor. Stored lower-case, no query.
export const ROUTE_PATH = /^(\/|\/[a-z0-9-]+(\/(:[a-z]+|[a-z0-9-]+))*)$/;
export const normRoutes = (arr) => [...new Set((arr || []).map((r) => String(r).trim()).filter(Boolean))].slice(0, 20);
export const validRoutes = (arr) => Array.isArray(arr) && arr.length <= 20 && arr.every((r) => ROUTE_PATH.test(String(r).trim()));
