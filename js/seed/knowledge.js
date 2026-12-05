// Documentation categories (data the Owner can rename). Content articles arrive in V3.4/V3.5.
export const KB_CATEGORIES = [
  ['start', 'Започнување', 'Getting started', ['admin', 'technician', 'viewer']],
  ['assets', 'Централи и опрема', 'Plants and equipment', ['admin', 'technician', 'viewer']],
  ['work', 'Работни налози и дефекти', 'Work orders and faults', ['admin', 'technician', 'viewer']],
  ['inspections', 'Прегледи и одржување', 'Inspections and maintenance', ['admin', 'technician']],
  ['supply', 'Магацин и набавки', 'Warehouse and purchasing', ['admin']],
  ['documents', 'Документи', 'Documents', ['admin', 'technician', 'viewer']],
  ['reports', 'Извештаи и податоци', 'Reports and data', ['admin', 'viewer']],
  ['admin', 'Администрација (сопственик)', 'Administration (Owner)', ['admin']],
  ['trouble', 'Решавање проблеми', 'Troubleshooting', ['admin', 'technician', 'viewer']],
];
export const kbCategories = (orgId, at) => KB_CATEGORIES.map(([k, mk, en, audience], i) => ({ id: `kbc_${k}`, orgId, order: i + 1, name: { mk, en }, audience, createdAt: at, updatedAt: at }));

import { MANUALS } from '../content/manuals.js';
import { contextRoutesOf } from '../content/context.js';
import { stampFeatures, revisionId } from '../domain/knowledge.js';

export const manualId = (slug) => `kba_man_${slug}`;
// Starter articles as published data. Links of the form #/kb/<slug> become real article ids.
const fixLinks = (text) => String(text).replace(/\(#\/kb\/([a-z0-9-]+)\)/g, (m, slug) => (MANUALS.some((x) => x.slug === slug) ? `(#/kb/${manualId(slug)})` : m));
export function kbManuals(orgId, at) {
  const articles = [], revisions = [];
  for (const m of MANUALS) {
    const id = manualId(m.slug);
    articles.push({ id, orgId, categoryId: `kbc_${m.cat}`, kind: m.kind, audience: m.audience, tags: m.tags, related: (m.related || []).map(manualId), contextRoutes: contextRoutesOf(m.slug), features: stampFeatures(m.features), status: 'published', draftRev: null, publishedRev: 1, lastRev: 1, reviewedAt: at, createdAt: at, createdBy: 'system', updatedAt: at, updatedBy: 'system', starter: true });
    revisions.push({ id: revisionId(id, 1), orgId, articleId: id, n: 1, content: { mk: { title: m.mk.title, summary: m.mk.summary, body: fixLinks(m.mk.body) }, en: { title: m.en.title, summary: m.en.summary, body: fixLinks(m.en.body) } }, note: 'Starter content', createdAt: at, createdBy: 'system', publishedAt: at });
  }
  return { articles, revisions };
}
