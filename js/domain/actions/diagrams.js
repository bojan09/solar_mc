import { canSee, docCap } from '../documents.js';
import { markable, referencable, validPoint, roundPoint, targetRecord, MARKER_TARGETS, MAX_MARKERS } from '../diagrams.js';

// Markers belong to one version of a diagram (they are not copied to other versions by edits).
const visible = (ctx, id) => { const d = ctx.repo.get('documents', id); return d && canSee(d, ctx.actor) ? d : null; };
const audit = (d, key, params = {}) => ({ entityType: d.ownerType, entityId: d.ownerId, summary: { key, params: { name: d.title || d.name, ...params } } });
const label = (s) => String(s || '').trim().slice(0, 80);

function common(ctx, d) {
  if (!d) return 'not_found';
  if (!ctx.can(docCap(d.kind))) return 'forbidden';
  if (d.current === false) return 'not_current';
  return referencable(d) ? null : 'not_viewable';
}
function target(ctx, p) {
  if (!MARKER_TARGETS.includes(p.targetType)) return 'invalid_field';
  return targetRecord(ctx.repo, p.targetType, p.targetId) ? null : 'not_found';
}

export const add = {
  cap: 'uploadDocs',
  validate(ctx, p) {
    const d = visible(ctx, p.docId);
    return common(ctx, d) || (markable(d) ? (validPoint(p.x, p.y) ? null : 'invalid_point') : null) || target(ctx, p) || ((d.hotspots || []).length >= MAX_MARKERS ? 'too_many_markers' : null);
  },
  apply(ctx, p) {
    const d = ctx.repo.get('documents', p.docId);
    const placed = markable(d);
    const m = { id: ctx.newId('hs'), x: placed ? roundPoint(p.x) : null, y: placed ? roundPoint(p.y) : null, label: label(p.label), targetType: p.targetType, targetId: p.targetId, note: label(p.note), carried: false };
    const rec = targetRecord(ctx.repo, p.targetType, p.targetId);
    return {
      writes: [{ collection: 'documents', record: { ...d, hotspots: [...(d.hotspots || []), m], updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      ...audit(d, 'audit.doc.markerAdd', { target: rec.assetCode || rec.code || p.targetId, version: d.version || 1 }), after: { marker: m }, result: { id: m.id },
    };
  },
};

export const update = {
  cap: 'uploadDocs',
  validate(ctx, p) {
    const d = visible(ctx, p.docId);
    const e = common(ctx, d);
    if (e) return e;
    const m = (d.hotspots || []).find((x) => x.id === p.markerId);
    if (!m) return 'not_found';
    const c = p.changes || {};
    for (const k of Object.keys(c)) if (!['x', 'y', 'label', 'note', 'targetType', 'targetId'].includes(k)) return 'invalid_field';
    if (('x' in c || 'y' in c) && (!markable(d) || !validPoint(c.x ?? m.x, c.y ?? m.y))) return 'invalid_point';
    if ('targetType' in c || 'targetId' in c) return target(ctx, { targetType: c.targetType ?? m.targetType, targetId: c.targetId ?? m.targetId });
    return null;
  },
  apply(ctx, p) {
    const d = ctx.repo.get('documents', p.docId);
    const before = d.hotspots.find((x) => x.id === p.markerId);
    const c = p.changes;
    const next = { ...before, ...('x' in c ? { x: roundPoint(c.x) } : {}), ...('y' in c ? { y: roundPoint(c.y) } : {}), ...('label' in c ? { label: label(c.label) } : {}), ...('note' in c ? { note: label(c.note) } : {}),
      ...('targetType' in c ? { targetType: c.targetType } : {}), ...('targetId' in c ? { targetId: c.targetId } : {}), carried: false };
    const rec = targetRecord(ctx.repo, next.targetType, next.targetId);
    return {
      noop: JSON.stringify(before) === JSON.stringify(next),
      writes: [{ collection: 'documents', record: { ...d, hotspots: d.hotspots.map((x) => (x.id === before.id ? next : x)), updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      ...audit(d, 'audit.doc.markerUpdate', { target: rec.assetCode || rec.code || next.targetId, version: d.version || 1 }), before: { marker: before }, after: { marker: next },
    };
  },
};

export const remove = {
  cap: 'uploadDocs',
  validate(ctx, p) {
    const d = visible(ctx, p.docId);
    return common(ctx, d) || ((d.hotspots || []).some((x) => x.id === p.markerId) ? null : 'not_found');
  },
  apply(ctx, p) {
    const d = ctx.repo.get('documents', p.docId);
    const m = d.hotspots.find((x) => x.id === p.markerId);
    const rec = targetRecord(ctx.repo, m.targetType, m.targetId);
    return {
      writes: [{ collection: 'documents', record: { ...d, hotspots: d.hotspots.filter((x) => x.id !== m.id), updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      ...audit(d, 'audit.doc.markerRemove', { target: rec ? rec.assetCode || rec.code : m.targetId, version: d.version || 1 }), before: { marker: m },
    };
  },
};

// Markers of the previous version, offered as copies on a new version.
export const carry = (prev) => (prev.hotspots || []).map((h) => ({ ...h, carried: true }));
