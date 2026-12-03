import { can } from './permissions.js';

// Single write path. Handler shape:
// { cap, validate(ctx, payload) -> errorCode|null, apply(ctx, payload) -> {
//     writes: [{collection, record}], entityType, entityId, siteId, positionId,
//     before, after, reason, summary: {key, params}, result, noop } }
export function createDispatcher({ repo, clock, newId, bus }) {
  const handlers = new Map();
  return {
    register(name, handler) { handlers.set(name, handler); },
    has: (name) => handlers.has(name),
    dispatch(name, payload, actor) {
      const h = handlers.get(name);
      if (!h) return { ok: false, error: 'unknown_action' };
      const org = repo.get('orgs', actor?.orgId) || repo.all('orgs')[0];
      const settings = org?.settings || {};
      if (h.cap && !can(actor, h.cap, settings)) return { ok: false, error: 'forbidden' };
      const ctx = { repo, actor, settings, org, now: clock.nowIso(), clock, newId };
      const err = h.validate ? h.validate(ctx, payload) : null;
      if (err) return { ok: false, error: err };
      const out = h.apply(ctx, payload);
      if (out.noop) return { ok: true, result: out.result, noop: true };
      for (const w of out.writes) repo.put(w.collection, w.record);
      const audit = {
        id: newId('aud'), orgId: actor.orgId, at: ctx.now, actorId: actor.id, action: name,
        entityType: out.entityType, entityId: out.entityId, siteId: out.siteId ?? null,
        positionId: out.positionId ?? null, before: out.before ?? null, after: out.after ?? null,
        reason: out.reason ?? null, summary: out.summary,
      };
      repo.put('audit', audit);
      bus?.emit('change', { action: name, audit });
      return { ok: true, result: out.result, audit };
    },
  };
}
