import { siteOf } from '../hierarchy.js';

export const EDITABLE = {
  site: ['name', 'city', 'address', 'description'],
  block: ['name', 'notes'],
  inverter: ['name', 'notes'],
  mppt: ['name', 'notes'],
  string: ['name', 'notes'],
  module: ['notes'],
  device: ['name', 'notes'],
};

export const update = {
  cap: 'editRecords',
  validate(ctx, { positionId, changes }) {
    const p = ctx.repo.get('positions', positionId);
    if (!p) return 'not_found';
    const allowed = EDITABLE[p.kind] || [];
    for (const k of Object.keys(changes || {})) if (!allowed.includes(k)) return 'invalid_field';
    if ('name' in changes && !String(changes.name).trim()) return 'name_required';
    return null;
  },
  apply(ctx, { positionId, changes }) {
    const p = ctx.repo.get('positions', positionId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(changes)) {
      const val = typeof v === 'string' ? v.trim() : v;
      if ((p[k] ?? '') !== val) { before[k] = p[k] ?? ''; after[k] = val; }
    }
    const fields = Object.keys(after);
    return {
      noop: fields.length === 0,
      writes: [{ collection: 'positions', record: { ...p, ...after, updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      entityType: 'position', entityId: p.id, siteId: siteOf(ctx.repo, p.id)?.id ?? null, positionId: p.id,
      before, after,
      summary: { key: 'audit.position.update', params: { code: p.code, fields: fields.join(', ') } },
    };
  },
};
