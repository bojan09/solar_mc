import { KINDS, LANGS, FEATURES, validRoutes, normRoutes, MAX_BODY, MAX_IMAGE_BYTES, stampFeatures, FEATURE_VERSIONS, revisionId, revisionsOf, revisionOf, validAudience, normAudience, normTags } from '../knowledge.js';
import { dataUrlBytes } from '../documents.js';

// V3.6 documentation management. Owner only (manageKnowledge cannot be delegated).
// Published revisions are immutable. An article has at most one draft revision, edited in place until it is published.
const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const cleanContent = (c = {}) => {
  const out = {};
  for (const l of LANGS) {
    if (!c[l]) continue;
    // Only the fields that were sent; an edit of the body never blanks the title.
    out[l] = {};
    if ('title' in c[l]) out[l].title = str(c[l].title, 160);
    if ('summary' in c[l]) out[l].summary = str(c[l].summary, 400);
    if ('body' in c[l]) out[l].body = String(c[l].body ?? '').slice(0, MAX_BODY);
  }
  return out;
};
const audit = (a, key, params = {}, extra = {}) => ({ entityType: 'article', entityId: a.id, siteId: null, positionId: null, summary: { key, params: { id: a.id, ...params } }, ...extra });
const article = (ctx, id) => ctx.repo.get('kbArticles', id);
const titleOf = (rev, a) => rev?.content?.mk?.title || rev?.content?.en?.title || a.id;

function metaError(ctx, m) {
  if ('categoryId' in m && !ctx.repo.get('kbCategories', m.categoryId)) return 'not_found';
  if ('kind' in m && !KINDS.includes(m.kind)) return 'invalid_kind';
  if ('audience' in m && !validAudience(m.audience)) return 'invalid_role';
  if ('tags' in m && !Array.isArray(m.tags)) return 'invalid_field';
  if ('contextRoutes' in m && !validRoutes(m.contextRoutes)) return 'invalid_field';
  if ('related' in m && (!Array.isArray(m.related) || m.related.length > 8 || m.related.some((id) => !ctx.repo.get('kbArticles', id)))) return 'not_found';
  if ('features' in m && (!Array.isArray(m.features) || m.features.some((f) => !FEATURES.includes(f)))) return 'invalid_feature';
  return null;
}
function contentError(c) {
  if (c == null) return null;
  if (typeof c !== 'object') return 'invalid_field';
  for (const l of Object.keys(c)) {
    if (!LANGS.includes(l) || typeof c[l] !== 'object' || c[l] === null) return 'invalid_field';
    if (String(c[l].body ?? '').length > MAX_BODY) return 'too_long';
  }
  return null;
}
function applyMeta(a, m, prevFeatures) {
  const out = { ...a };
  if ('categoryId' in m) out.categoryId = m.categoryId;
  if ('kind' in m) out.kind = m.kind;
  if ('audience' in m) out.audience = normAudience(m.audience);
  if ('tags' in m) out.tags = normTags(m.tags);
  if ('contextRoutes' in m) out.contextRoutes = normRoutes(m.contextRoutes);
  if ('related' in m) out.related = [...new Set(m.related)].filter((id) => id !== a.id);
  if ('features' in m) {
    const keep = new Map((prevFeatures || []).map((f) => [f.id, f.v]));
    out.features = [...new Set(m.features)].map((id) => ({ id, v: keep.get(id) ?? FEATURE_VERSIONS[id] }));
  }
  return out;
}

export const categorySave = {
  cap: 'manageKnowledge',
  validate(ctx, { id, name, audience } = {}) {
    if (id && !ctx.repo.get('kbCategories', id)) return 'not_found';
    if (!name || !str(name.mk, 80) || !str(name.en, 80)) return 'title_required';
    if (!validAudience(audience)) return 'invalid_role';
    return null;
  },
  apply(ctx, { id, name, audience }) {
    const cur = id ? ctx.repo.get('kbCategories', id) : null;
    const rec = { ...(cur || { id: ctx.newId('kbc'), orgId: ctx.actor.orgId, order: ctx.repo.all('kbCategories').length + 1, createdAt: ctx.now }), name: { mk: str(name.mk, 80), en: str(name.en, 80) }, audience: normAudience(audience), updatedAt: ctx.now };
    return { writes: [{ collection: 'kbCategories', record: rec }], entityType: 'kbCategory', entityId: rec.id, siteId: null, positionId: null, summary: { key: 'audit.kb.categorySave', params: { name: rec.name.en } }, result: { id: rec.id } };
  },
};

export const categoryDelete = {
  cap: 'manageKnowledge',
  validate(ctx, { id } = {}) {
    if (!ctx.repo.get('kbCategories', id)) return 'not_found';
    return ctx.repo.where('kbArticles', (a) => a.categoryId === id).length ? 'category_in_use' : null;
  },
  apply(ctx, { id }) {
    const c = ctx.repo.get('kbCategories', id);
    return { deletes: [{ collection: 'kbCategories', id }], writes: [], entityType: 'kbCategory', entityId: id, siteId: null, positionId: null, summary: { key: 'audit.kb.categoryDelete', params: { name: c.name.en } } };
  },
};

export const create = {
  cap: 'manageKnowledge',
  validate(ctx, p = {}) {
    const e = metaError(ctx, p) || contentError(p.content);
    if (e) return e;
    if (!p.categoryId || !p.kind || !p.audience) return 'invalid_field';
    if (!LANGS.some((l) => str(p.content?.[l]?.title, 160))) return 'title_required';
    return null;
  },
  apply(ctx, p) {
    const id = ctx.newId('kba');
    const a = applyMeta({ id, orgId: ctx.actor.orgId, status: 'draft', draftRev: 1, publishedRev: null, lastRev: 1, tags: [], related: [], contextRoutes: [], features: [], createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id, reviewedAt: null }, { ...p, features: p.features || [] });
    const rev = { id: revisionId(id, 1), orgId: a.orgId, articleId: id, n: 1, content: Object.fromEntries(Object.entries(cleanContent(p.content)).map(([l, c]) => [l, { title: '', summary: '', body: '', ...c }])), note: str(p.note, 300), createdAt: ctx.now, createdBy: ctx.actor.id, publishedAt: null };
    return { writes: [{ collection: 'kbArticles', record: a }, { collection: 'kbRevisions', record: rev }], ...audit(a, 'audit.kb.create', { title: titleOf(rev, a) }), result: { id, rev: 1 } };
  },
};

export const save = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId, meta = {}, content, note } = {}) {
    const a = article(ctx, articleId);
    if (!a) return 'not_found';
    if (typeof meta !== 'object' || meta === null) return 'invalid_field';
    const e = metaError(ctx, meta) || contentError(content);
    if (e) return e;
    if (note != null && typeof note !== 'string') return 'invalid_field';
    return null;
  },
  apply(ctx, { articleId, meta = {}, content, note }) {
    const a0 = article(ctx, articleId);
    let a = applyMeta(a0, meta, a0.features);
    const writes = [];
    let rev;
    if (content !== undefined) {
      if (a.draftRev) rev = revisionOf(ctx.repo, a, a.draftRev);
      else {
        const base = revisionOf(ctx.repo, a, a.publishedRev || a.lastRev);
        const n = a.lastRev + 1;
        rev = { id: revisionId(a.id, n), orgId: a.orgId, articleId: a.id, n, content: structuredClone(base?.content || {}), note: '', createdAt: ctx.now, createdBy: ctx.actor.id, publishedAt: null };
        a = { ...a, draftRev: n, lastRev: n };
      }
      const merged = { ...rev.content };
      for (const [l, c] of Object.entries(cleanContent(content))) merged[l] = { title: '', summary: '', body: '', ...merged[l], ...c };
      rev = { ...rev, content: merged, note: note !== undefined ? str(note, 300) : rev.note, updatedAt: ctx.now };
      writes.push({ collection: 'kbRevisions', record: rev });
    }
    a = { ...a, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    writes.push({ collection: 'kbArticles', record: a });
    return { writes, ...audit(a, 'audit.kb.save', { rev: a.draftRev || a.publishedRev || a.lastRev }), result: { id: a.id, draftRev: a.draftRev } };
  },
};

export const publish = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId } = {}) {
    const a = article(ctx, articleId);
    if (!a) return 'not_found';
    const rev = a.draftRev ? revisionOf(ctx.repo, a, a.draftRev) : a.publishedRev && a.status === 'unpublished' ? revisionOf(ctx.repo, a, a.publishedRev) : null;
    if (!rev) return 'nothing_to_publish';
    const mk = rev.content?.mk;
    if (!mk?.title || !String(mk.body || '').trim()) return 'default_language_required';
    if (!validAudience(a.audience) || !ctx.repo.get('kbCategories', a.categoryId)) return 'invalid_field';
    return null;
  },
  apply(ctx, { articleId }) {
    const a0 = article(ctx, articleId);
    const n = a0.draftRev || a0.publishedRev;
    const rev = revisionOf(ctx.repo, a0, n);
    const writes = [];
    const pub = { ...rev, publishedAt: rev.publishedAt || ctx.now };
    writes.push({ collection: 'kbRevisions', record: pub });
    // Publishing is a review: the article is stamped with the current feature versions.
    const a = { ...a0, status: 'published', publishedRev: n, draftRev: null, features: stampFeatures((a0.features || []).map((f) => f.id)), reviewedAt: ctx.now, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    writes.push({ collection: 'kbArticles', record: a });
    return { writes, ...audit(a, 'audit.kb.publish', { title: titleOf(pub, a), rev: n }), result: { rev: n } };
  },
};

export const unpublish = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId } = {}) {
    const a = article(ctx, articleId);
    if (!a) return 'not_found';
    return a.status === 'published' ? null : 'not_published';
  },
  apply(ctx, { articleId }) {
    const a = { ...article(ctx, articleId), status: 'unpublished', updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'kbArticles', record: a }], ...audit(a, 'audit.kb.unpublish', { title: titleOf(revisionOf(ctx.repo, a, a.publishedRev), a) }) };
  },
};

// A new draft built from an older revision. History is never rewritten.
export const restore = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId, rev } = {}) {
    const a = article(ctx, articleId);
    if (!a) return 'not_found';
    if (!Number.isInteger(rev) || !revisionOf(ctx.repo, a, rev)) return 'not_found';
    return a.draftRev ? 'draft_exists' : null;
  },
  apply(ctx, { articleId, rev }) {
    const a0 = article(ctx, articleId);
    const from = revisionOf(ctx.repo, a0, rev);
    const n = a0.lastRev + 1;
    const draft = { id: revisionId(a0.id, n), orgId: a0.orgId, articleId: a0.id, n, content: structuredClone(from.content), note: `restored from revision ${rev}`, createdAt: ctx.now, createdBy: ctx.actor.id, publishedAt: null };
    const a = { ...a0, draftRev: n, lastRev: n, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'kbRevisions', record: draft }, { collection: 'kbArticles', record: a }], ...audit(a, 'audit.kb.restore', { from: rev, rev: n }), result: { draftRev: n } };
  },
};

export const discardDraft = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId } = {}) {
    const a = article(ctx, articleId);
    if (!a) return 'not_found';
    if (!a.draftRev) return 'no_draft';
    return a.publishedRev ? null : 'use_delete';
  },
  apply(ctx, { articleId }) {
    const a0 = article(ctx, articleId);
    const a = { ...a0, draftRev: null, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'kbArticles', record: a }], deletes: [{ collection: 'kbRevisions', id: revisionId(a.id, a0.draftRev) }], ...audit(a, 'audit.kb.discard', { rev: a0.draftRev }) };
  },
};

// Only an article that was never published can be deleted; otherwise unpublish it (revisions are kept).
export const remove = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId } = {}) {
    const a = article(ctx, articleId);
    if (!a) return 'not_found';
    return a.publishedRev ? 'was_published' : null;
  },
  apply(ctx, { articleId }) {
    const a = article(ctx, articleId);
    const deletes = [{ collection: 'kbArticles', id: a.id }, ...revisionsOf(ctx.repo, a.id).map((r) => ({ collection: 'kbRevisions', id: r.id })), ...ctx.repo.where('kbImages', (i) => i.articleId === a.id).map((i) => ({ collection: 'kbImages', id: i.id }))];
    return { writes: [], deletes, ...audit(a, 'audit.kb.delete', { title: titleOf(revisionOf(ctx.repo, a, a.lastRev), a) }) };
  },
};

// "I checked this article against the current product": stamps it without creating a revision.
export const reviewed = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId } = {}) { return article(ctx, articleId) ? null : 'not_found'; },
  apply(ctx, { articleId }) {
    const a0 = article(ctx, articleId);
    const a = { ...a0, features: stampFeatures((a0.features || []).map((f) => f.id)), reviewedAt: ctx.now, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'kbArticles', record: a }], ...audit(a, 'audit.kb.reviewed') };
  },
};

export const imageAdd = {
  cap: 'manageKnowledge',
  validate(ctx, { articleId, name, dataUrl } = {}) {
    if (!article(ctx, articleId)) return 'not_found';
    if (typeof dataUrl !== 'string' || !IMG.test(dataUrl) || !str(name, 120)) return 'invalid_doc';
    return dataUrlBytes(dataUrl) > MAX_IMAGE_BYTES ? 'file_too_large' : null;
  },
  apply(ctx, { articleId, name, dataUrl }) {
    const a = article(ctx, articleId);
    const rec = { id: ctx.newId('kbi'), orgId: a.orgId, articleId, name: str(name, 120), dataUrl, bytes: dataUrlBytes(dataUrl), createdAt: ctx.now, createdBy: ctx.actor.id };
    return { writes: [{ collection: 'kbImages', record: rec }], ...audit(a, 'audit.kb.imageAdd', { name: rec.name }), result: { id: rec.id } };
  },
};

export const imageRemove = {
  cap: 'manageKnowledge',
  validate(ctx, { imageId } = {}) { return ctx.repo.get('kbImages', imageId) ? null : 'not_found'; },
  apply(ctx, { imageId }) {
    const img = ctx.repo.get('kbImages', imageId);
    const a = article(ctx, img.articleId) || { id: img.articleId };
    return { writes: [], deletes: [{ collection: 'kbImages', id: imageId }], ...audit(a, 'audit.kb.imageRemove', { name: img.name }) };
  },
};
