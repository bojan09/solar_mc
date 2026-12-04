import { can } from './permissions.js';

// Single write path. Handler shape:
// { cap, validate(ctx, payload) -> null | code | {code, details},
//   apply(ctx, payload) -> { writes:[{collection, record}], deletes?:[{collection, id}], entityType, entityId, siteId, positionId,
//     before, after, reason, summary:{key, params}, extraAudits?:[sameShape + action?],
//     notify?:[{userId, event, title:{key, params}, link}], result?, noop? } }
export function createDispatcher({ repo, clock, newId, bus }) {
  const handlers = new Map();
  const audit = (ctx, name, x) => ({
    id: newId('aud'), orgId: ctx.actor.orgId, at: ctx.now, actorId: ctx.actor.id, action: x.action || name,
    entityType: x.entityType, entityId: x.entityId, siteId: x.siteId ?? null, positionId: x.positionId ?? null,
    before: x.before ?? null, after: x.after ?? null, reason: x.reason ?? null, summary: x.summary,
  });
  return {
    register(name, handler) { handlers.set(name, handler); },
    has: (name) => handlers.has(name),
    dispatch(name, payload = {}, actor) {
      const h = handlers.get(name);
      if (!h) return { ok: false, error: 'unknown_action' };
      const org = repo.get('orgs', actor?.orgId) || repo.all('orgs')[0];
      const settings = org?.settings || {};
      if (h.cap && !can(actor, h.cap, settings)) return { ok: false, error: 'forbidden' };
      const ctx = {
        repo, actor, settings, org, clock, newId, now: clock.nowIso(), today: clock.todayIso(),
        can: (cap) => can(actor, cap, settings),
      };
      let err, out;
      try {
        err = h.validate ? h.validate(ctx, payload) : null;
        if (!err) out = h.apply(ctx, payload);
      } catch (e) {
        // Nothing has been written yet: writes happen only after apply returns.
        console.error(`dispatch ${name} failed`, e);
        return { ok: false, error: 'internal_error' };
      }
      if (err) return typeof err === 'string' ? { ok: false, error: err } : { ok: false, error: err.code, details: err.details || [] };
      if (out.noop) return { ok: true, result: out.result, noop: true };
      // Grouped per collection: one persistence transaction each (imports write thousands of records).
      const groups = new Map();
      for (const w of out.writes) { if (!groups.has(w.collection)) groups.set(w.collection, []); groups.get(w.collection).push(w.record); }
      for (const [c, recs] of groups) if (recs.length === 1 || !repo.putMany) for (const r of recs) repo.put(c, r); else repo.putMany(c, recs);
      for (const x of out.deletes || []) repo.remove(x.collection, x.id);
      const main = audit(ctx, name, out);
      const audits = [main, ...(out.extraAudits || []).map((x) => audit(ctx, name, x))];
      if (audits.length > 1 && repo.putMany) repo.putMany('audit', audits); else repo.put('audit', main);
      for (const n of out.notify || []) {
        if (n.userId === actor.id) continue;
        repo.put('notifications', {
          id: newId('ntf'), orgId: actor.orgId, userId: n.userId, event: n.event, title: n.title,
          link: n.link || null, at: ctx.now, readAt: null, channel: 'inapp', actorId: actor.id,
        });
      }
      bus?.emit('change', { action: name, audit: main });
      return { ok: true, result: out.result, audit: main };
    },
  };
}
