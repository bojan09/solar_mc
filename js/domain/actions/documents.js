import { DOC_KINDS, DOC_OWNERS, MAX_DOC_BYTES, RESTRICTED_DEFAULT, docCap, dataUrlBytes, mimeOf, validDocFile, canSee, seriesOf } from '../documents.js';
import { ROLE_IDS } from '../permissions.js';
import { siteOf, currentPosition } from '../hierarchy.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const owner = (repo, type, id) => (DOC_OWNERS[type] ? repo.get(DOC_OWNERS[type], id) : null);
// Audit / list location of an owner: plant and position where one exists.
export function where(repo, type, id) {
  const rec = owner(repo, type, id);
  if (!rec || type === 'org' || type === 'model' || type === 'plan') return { siteId: null, positionId: null };
  if (type === 'connection') return { siteId: rec.siteId ?? null, positionId: rec.fromId ?? null };
  if (['fault', 'condition', 'workOrder', 'inspection', 'incident'].includes(type)) return { siteId: rec.siteId ?? null, positionId: rec.positionId ?? null };
  const pos = type === 'position' ? rec : currentPosition(repo, id);
  return { siteId: pos ? siteOf(repo, pos.id)?.id ?? null : null, positionId: pos?.id ?? null };
}

const META = ['title', 'number', 'revision', 'tags', 'note', 'validUntil', 'roles', 'kind'];
function validateMeta(m) {
  if ('kind' in m && !DOC_KINDS.includes(m.kind)) return 'invalid_kind';
  if ('title' in m && !String(m.title || '').trim()) return 'title_required';
  if ('validUntil' in m && m.validUntil && !DATE.test(String(m.validUntil))) return 'invalid_date';
  if ('roles' in m && (!Array.isArray(m.roles) || m.roles.some((r) => !ROLE_IDS.includes(r)))) return 'invalid_role';
  if ('tags' in m && !Array.isArray(m.tags)) return 'invalid_field';
  return null;
}
function normMeta(m) {
  const out = {};
  for (const k of META) if (k in m) out[k] = m[k];
  if ('title' in out) out.title = String(out.title).trim().slice(0, 160);
  for (const k of ['number', 'revision', 'note']) if (k in out) out[k] = String(out[k] || '').trim().slice(0, k === 'note' ? 1000 : 60);
  if ('tags' in out) out.tags = [...new Set(out.tags.map((x) => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
  if ('validUntil' in out) out.validUntil = out.validUntil || null;
  if ('roles' in out) {
    out.roles = [...new Set(out.roles)];
    if (out.roles.length > 1) out.roles = out.roles.filter((r) => r !== 'admin'); // owner is implied; ['admin'] alone means owner-only
  }
  return out;
}
function fileError(ctx, kind, name, dataUrl) {
  if (!ctx.can(docCap(kind))) return 'forbidden';
  if (!String(name || '').trim()) return 'name_required';
  if (!validDocFile(dataUrl, name)) return 'invalid_doc';
  return dataUrlBytes(dataUrl) > MAX_DOC_BYTES ? 'file_too_large' : null;
}
const visible = (ctx, id) => { const d = ctx.repo.get('documents', id); return d && canSee(d, ctx.actor) ? d : null; };
const docAudit = (d, key, params = {}) => ({ entityType: d.ownerType, entityId: d.ownerId, summary: { key, params: { name: d.title || d.name, ...params } } });

// Cap is checked per kind: photos → uploadPhotos, inspection reports → uploadInspectionReports, the rest → uploadDocs.
export const upload = {
  cap: 'view',
  validate(ctx, p) {
    const { ownerType, ownerId, kind, name, dataUrl } = p;
    if (!owner(ctx.repo, ownerType, ownerId)) return 'not_found';
    if (!DOC_KINDS.includes(kind)) return 'invalid_kind';
    return fileError(ctx, kind, name, dataUrl) || validateMeta(normMeta({ ...p, title: p.title ?? String(name || '').replace(/\.[a-z0-9]+$/i, '') }));
  },
  apply(ctx, p) {
    const { ownerType, ownerId, kind, name, dataUrl } = p;
    const loc = where(ctx.repo, ownerType, ownerId);
    const id = ctx.newId('doc');
    const meta = normMeta({ title: String(name).replace(/\.[a-z0-9]+$/i, ''), number: '', revision: '', tags: [], note: '', validUntil: null, roles: RESTRICTED_DEFAULT[kind] || [], ...p });
    const doc = {
      id, orgId: ctx.actor.orgId, ownerType, ownerId, kind, name: String(name).trim().slice(0, 160), ...meta,
      mime: mimeOf(dataUrl) || 'application/octet-stream', size: dataUrlBytes(dataUrl), dataUrl, siteId: loc.siteId,
      seriesId: id, version: 1, current: true, createdAt: ctx.now, createdBy: ctx.actor.id,
    };
    return {
      writes: [{ collection: 'documents', record: doc }], entityType: ownerType, entityId: ownerId, ...loc,
      summary: { key: 'audit.doc.upload', params: { name: doc.title, kind: { t: `docs.kinds.${kind}` } } }, after: { name: doc.name, kind, roles: doc.roles },
      result: { id: doc.id },
    };
  },
};

// New revision of a document: metadata copied, version n+1 becomes current.
export const newVersion = {
  cap: 'view',
  validate(ctx, { docId, name, dataUrl, revision }) {
    const d = visible(ctx, docId);
    if (!d) return 'not_found';
    return fileError(ctx, d.kind, name, dataUrl) || (revision !== undefined ? validateMeta(normMeta({ revision })) : null);
  },
  apply(ctx, { docId, name, dataUrl, revision, note }) {
    const d = ctx.repo.get('documents', docId);
    const series = seriesOf(ctx.repo, d);
    const top = series[0];
    const id = ctx.newId('doc');
    const next = {
      ...top, id, name: String(name).trim().slice(0, 160), mime: mimeOf(dataUrl) || 'application/octet-stream', size: dataUrlBytes(dataUrl), dataUrl,
      version: top.version + 1, current: true, revision: revision !== undefined ? normMeta({ revision }).revision : top.revision,
      versionNote: String(note || '').trim().slice(0, 500), createdAt: ctx.now, createdBy: ctx.actor.id,
      hotspots: (top.hotspots || []).map((h) => ({ ...h, carried: true })), // markers are offered again on the new drawing and confirmed by editing
    };
    const writes = series.filter((x) => x.current !== false).map((x) => ({ collection: 'documents', record: { ...x, current: false } }));
    writes.push({ collection: 'documents', record: next });
    return {
      writes, ...docAudit(next, 'audit.doc.version', { version: next.version }), ...where(ctx.repo, d.ownerType, d.ownerId),
      after: { version: next.version, revision: next.revision }, result: { id },
    };
  },
};

// Metadata applies to every version of the series.
export const update = {
  cap: 'uploadDocs',
  validate(ctx, { docId, changes = {} }) {
    const d = visible(ctx, docId);
    if (!d) return 'not_found';
    for (const k of Object.keys(changes)) if (!META.includes(k)) return 'invalid_field';
    if ('kind' in changes && !ctx.can(docCap(changes.kind))) return 'forbidden';
    return validateMeta(normMeta(changes));
  },
  apply(ctx, { docId, changes }) {
    const d = ctx.repo.get('documents', docId);
    const next = normMeta(changes);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(next)) if (JSON.stringify(d[k] ?? null) !== JSON.stringify(v ?? null)) { before[k] = d[k] ?? null; after[k] = v; }
    return {
      noop: !Object.keys(after).length,
      writes: seriesOf(ctx.repo, d).map((x) => ({ collection: 'documents', record: { ...x, ...after, updatedAt: ctx.now, updatedBy: ctx.actor.id } })),
      ...docAudit(d, 'audit.doc.update', { fields: Object.keys(after).join(', ') }), ...where(ctx.repo, d.ownerType, d.ownerId), before, after,
    };
  },
};

// Deletes one version; when it was current, the newest remaining version becomes current.
export const remove = {
  cap: 'delete',
  validate(ctx, { docId }) {
    const d = visible(ctx, docId);
    return d && DOC_OWNERS[d.ownerType] ? null : 'not_found';
  },
  apply(ctx, { docId }) {
    const d = ctx.repo.get('documents', docId);
    const rest = seriesOf(ctx.repo, d).filter((x) => x.id !== d.id);
    const writes = d.current !== false && rest.length ? [{ collection: 'documents', record: { ...rest[0], current: true } }] : [];
    return {
      writes, deletes: [{ collection: 'documents', id: d.id }], ...docAudit(d, 'audit.doc.remove', { version: d.version || 1 }), ...where(ctx.repo, d.ownerType, d.ownerId),
      before: { name: d.name, kind: d.kind, version: d.version || 1 }, result: { promoted: writes[0]?.record.id || null },
    };
  },
};

// V2.18: link a document (the whole series) to further assets without moving it; versions keep the links.
const label = (o, id) => (o && (o.assetCode || o.code || o.name || o.number)) || id;
const sameLink = (a, b) => a.type === b.type && a.id === b.id;
export const link = {
  cap: 'uploadDocs',
  validate(ctx, { docId, ownerType, ownerId }) {
    const d = visible(ctx, docId);
    if (!d) return 'not_found';
    if (!owner(ctx.repo, ownerType, ownerId)) return 'not_found';
    if ((d.ownerType === ownerType && d.ownerId === ownerId) || (d.links || []).some((l) => sameLink(l, { type: ownerType, id: ownerId }))) return 'already_linked';
    return null;
  },
  apply(ctx, { docId, ownerType, ownerId }) {
    const d = ctx.repo.get('documents', docId);
    const links = [...(d.links || []), { type: ownerType, id: ownerId }];
    return {
      writes: seriesOf(ctx.repo, d).map((x) => ({ collection: 'documents', record: { ...x, links, updatedAt: ctx.now, updatedBy: ctx.actor.id } })),
      ...docAudit(d, 'audit.doc.link', { target: label(owner(ctx.repo, ownerType, ownerId), ownerId) }),
      ...where(ctx.repo, d.ownerType, d.ownerId), after: { links },
    };
  },
};

export const unlink = {
  cap: 'uploadDocs',
  validate(ctx, { docId, ownerType, ownerId }) {
    const d = visible(ctx, docId);
    if (!d) return 'not_found';
    return (d.links || []).some((l) => sameLink(l, { type: ownerType, id: ownerId })) ? null : 'not_found';
  },
  apply(ctx, { docId, ownerType, ownerId }) {
    const d = ctx.repo.get('documents', docId);
    const links = (d.links || []).filter((l) => !sameLink(l, { type: ownerType, id: ownerId }));
    return {
      writes: seriesOf(ctx.repo, d).map((x) => ({ collection: 'documents', record: { ...x, links, updatedAt: ctx.now, updatedBy: ctx.actor.id } })),
      ...docAudit(d, 'audit.doc.unlink', { target: label(owner(ctx.repo, ownerType, ownerId), ownerId) }), ...where(ctx.repo, d.ownerType, d.ownerId), after: { links },
    };
  },
};
