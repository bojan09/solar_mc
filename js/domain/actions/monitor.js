import { KINDS, MAX_EVENTS, clean } from '../monitoring.js';

// Anyone signed in (or the person trying to sign in) can leave an event about what happened on their own device. Silent: no audit row.
export const log = {
  cap: 'view',
  validate(ctx, { kind, message } = {}) { return !KINDS.includes(kind) ? 'invalid_field' : clean(message, 400).length < 1 ? 'message_required' : null; },
  apply(ctx, { kind, message, route, ms }) {
    const rec = { id: ctx.newId('mon'), orgId: ctx.actor.orgId, at: ctx.now, kind, message: clean(message, 400), route: clean(route, 120), ms: Number.isFinite(ms) ? Math.round(ms) : null, userId: ctx.actor.id };
    const all = ctx.repo.all('monitoringEvents').sort((a, b) => a.at.localeCompare(b.at));
    const drop = all.length + 1 > MAX_EVENTS ? all.slice(0, all.length + 1 - MAX_EVENTS) : [];
    return { writes: [{ collection: 'monitoringEvents', record: rec }], deletes: drop.map((e) => ({ collection: 'monitoringEvents', id: e.id })), silent: true, entityType: 'monitor', entityId: rec.id, siteId: null, positionId: null, summary: { key: 'audit.monitor.log', params: {} } };
  },
};
export const clear = {
  cap: 'configure',
  validate() { return null; },
  apply(ctx) { const all = ctx.repo.all('monitoringEvents'); return { noop: !all.length, writes: [], deletes: all.map((e) => ({ collection: 'monitoringEvents', id: e.id })), entityType: 'monitor', entityId: 'all', siteId: null, positionId: null, summary: { key: 'audit.monitor.clear', params: { n: all.length } } }; },
};
