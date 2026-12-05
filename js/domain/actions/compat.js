import { STATUSES, compatId } from '../compat.js';

// Owner (manageInventory) manages compatibility. Technicians read only.
const audit = (part, key, params = {}) => ({ entityType: 'part', entityId: part.id, siteId: null, positionId: null, summary: { key, params: { part: part.name, ...params } } });
const sync = (part, modelId, status) => {
  const set = new Set(part.compatibleModelIds || []);
  if (status === 'incompatible') set.delete(modelId); else set.add(modelId);
  return [...set];
};
export const set = {
  cap: 'manageInventory',
  validate(ctx, { partId, modelId, status, source } = {}) {
    if (!ctx.repo.get('parts', partId) || !ctx.repo.get('models', modelId)) return 'not_found';
    if (!STATUSES.includes(status)) return 'invalid_field';
    if (status !== 'unverified' && String(source || '').trim().length < 3) return 'source_required';
    return null;
  },
  apply(ctx, { partId, modelId, status, source, note }) {
    const part = ctx.repo.get('parts', partId);
    const id = compatId(partId, modelId);
    const cur = ctx.repo.get('partCompat', id);
    const model = ctx.repo.get('models', modelId);
    const rec = { id, orgId: ctx.actor.orgId, partId, modelId, status, source: String(source || '').trim().slice(0, 200), note: String(note || '').trim().slice(0, 300), decidedBy: ctx.actor.id, decidedAt: ctx.now, history: [...(cur?.history || []), { at: ctx.now, by: ctx.actor.id, status, source: String(source || '').trim().slice(0, 200) }] };
    return { writes: [{ collection: 'partCompat', record: rec }, { collection: 'parts', record: { ...part, compatibleModelIds: sync(part, modelId, status), updatedAt: ctx.now, updatedBy: ctx.actor.id } }], ...audit(part, 'audit.compat.set', { model: `${model.manufacturer} ${model.model}`, status }), result: { id } };
  },
};
export const remove = {
  cap: 'manageInventory',
  validate(ctx, { partId, modelId } = {}) { return ctx.repo.get('parts', partId) && ctx.repo.get('models', modelId) ? null : 'not_found'; },
  apply(ctx, { partId, modelId }) {
    const part = ctx.repo.get('parts', partId);
    const model = ctx.repo.get('models', modelId);
    return { writes: [{ collection: 'parts', record: { ...part, compatibleModelIds: (part.compatibleModelIds || []).filter((x) => x !== modelId), updatedAt: ctx.now, updatedBy: ctx.actor.id } }], deletes: ctx.repo.get('partCompat', compatId(partId, modelId)) ? [{ collection: 'partCompat', id: compatId(partId, modelId) }] : [], ...audit(part, 'audit.compat.remove', { model: `${model.manufacturer} ${model.model}` }) };
  },
};
