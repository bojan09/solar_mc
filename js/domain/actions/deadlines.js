// V5.3 deadlines recorded by the Owner (insurance, grid contract, permits…). "Renew" moves the date and keeps the history.
import { DEADLINE_KINDS } from '../deadlines.js';

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const dateOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(v));

export const save = {
  cap: 'editRecords',
  validate(ctx, { id, kind, title, dueDate, siteId } = {}) {
    if (id && !ctx.repo.get('deadlines', id)) return 'not_found';
    if (!DEADLINE_KINDS.includes(kind)) return 'invalid_field';
    if (!str(title, 160)) return 'name_required';
    if (!dateOk(dueDate)) return 'invalid_date';
    if (siteId && ctx.repo.get('positions', siteId)?.kind !== 'site') return 'not_found';
    return null;
  },
  apply(ctx, p) {
    const before = p.id ? ctx.repo.get('deadlines', p.id) : null;
    const rec = { ...(before || {}), id: before?.id || ctx.newId('dl'), orgId: ctx.actor.orgId, kind: p.kind, title: str(p.title, 160), dueDate: p.dueDate, siteId: p.siteId || null, note: str(p.note, 500),
      archived: false, history: before?.history || [], createdAt: before?.createdAt || ctx.now, createdBy: before?.createdBy || ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'deadlines', record: rec }], entityType: 'deadline', entityId: rec.id, siteId: rec.siteId, before: before ? { dueDate: before.dueDate } : null, after: { dueDate: rec.dueDate },
      summary: { key: before ? 'audit.dl.update' : 'audit.dl.create', params: { title: rec.title, date: rec.dueDate } }, result: { id: rec.id } };
  },
};
export const renew = {
  cap: 'editRecords',
  validate(ctx, { id, dueDate } = {}) {
    const d = ctx.repo.get('deadlines', id);
    if (!d) return 'not_found';
    if (!dateOk(dueDate) || dueDate <= d.dueDate) return 'renew_later';
    return null;
  },
  apply(ctx, { id, dueDate, note }) {
    const d = ctx.repo.get('deadlines', id);
    const rec = { ...d, dueDate, history: [...(d.history || []), { from: d.dueDate, to: dueDate, at: ctx.now, by: ctx.actor.id, note: str(note, 300) }], updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'deadlines', record: rec }], entityType: 'deadline', entityId: id, siteId: d.siteId, before: { dueDate: d.dueDate }, after: { dueDate }, summary: { key: 'audit.dl.renew', params: { title: d.title, date: dueDate } } };
  },
};
export const remove = {
  cap: 'editRecords',
  validate(ctx, { id } = {}) { return ctx.repo.get('deadlines', id) ? null : 'not_found'; },
  apply(ctx, { id }) {
    const d = ctx.repo.get('deadlines', id);
    return { writes: [{ collection: 'deadlines', record: { ...d, archived: true, updatedAt: ctx.now } }], entityType: 'deadline', entityId: id, siteId: d.siteId, summary: { key: 'audit.dl.remove', params: { title: d.title } } };
  },
};
