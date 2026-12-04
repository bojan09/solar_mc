import { DOC_KINDS, DOC_OWNERS, DOC_MIME, MAX_DOC_BYTES, docCap, dataUrlBytes } from '../documents.js';
import { siteOf, currentPosition } from '../hierarchy.js';

const owner = (repo, type, id) => (DOC_OWNERS[type] ? repo.get(DOC_OWNERS[type], id) : null);
const where = (repo, type, id) => {
  if (type === 'fault' || type === 'condition') { const r = repo.get(type === 'fault' ? 'faults' : 'conditionReports', id); return { siteId: r?.siteId ?? null, positionId: r?.positionId ?? null }; }
  const pos = type === 'position' ? repo.get('positions', id) : currentPosition(repo, id);
  return { siteId: pos ? siteOf(repo, pos.id)?.id ?? null : null, positionId: pos?.id ?? null };
};

// Cap is checked per kind: photos follow uploadPhotos, every other kind uploadDocs.
export const upload = {
  cap: 'view',
  validate(ctx, { ownerType, ownerId, kind, name, dataUrl }) {
    if (!owner(ctx.repo, ownerType, ownerId)) return 'not_found';
    if (!DOC_KINDS.includes(kind)) return 'invalid_kind';
    if (!ctx.can(docCap(kind))) return 'forbidden';
    if (!String(name || '').trim()) return 'name_required';
    if (!DOC_MIME.test(String(dataUrl))) return 'invalid_doc';
    return dataUrlBytes(dataUrl) > MAX_DOC_BYTES ? 'file_too_large' : null;
  },
  apply(ctx, { ownerType, ownerId, kind, name, dataUrl, note }) {
    const loc = where(ctx.repo, ownerType, ownerId);
    const doc = {
      id: ctx.newId('doc'), orgId: ctx.actor.orgId, ownerType, ownerId, kind, name: String(name).trim().slice(0, 160),
      mime: String(dataUrl).slice(5, String(dataUrl).indexOf(';')), size: dataUrlBytes(dataUrl), note: String(note || '').trim(),
      dataUrl, siteId: loc.siteId, createdAt: ctx.now, createdBy: ctx.actor.id,
    };
    return {
      writes: [{ collection: 'documents', record: doc }], entityType: ownerType, entityId: ownerId, ...loc,
      summary: { key: 'audit.doc.upload', params: { name: doc.name, kind: { t: `docs.kinds.${kind}` } } }, after: { name: doc.name, kind },
      result: { id: doc.id },
    };
  },
};

export const remove = {
  cap: 'delete',
  validate(ctx, { docId }) {
    const d = ctx.repo.get('documents', docId);
    return d && DOC_OWNERS[d.ownerType] ? null : 'not_found';
  },
  apply(ctx, { docId }) {
    const d = ctx.repo.get('documents', docId);
    return {
      writes: [], deletes: [{ collection: 'documents', id: d.id }], entityType: d.ownerType, entityId: d.ownerId, ...where(ctx.repo, d.ownerType, d.ownerId),
      summary: { key: 'audit.doc.remove', params: { name: d.name } }, before: { name: d.name, kind: d.kind },
    };
  },
};
