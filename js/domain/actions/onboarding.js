import { recordId, stepsFor, progress } from '../onboarding.js';

// Self-service: a person only ever changes their own onboarding record (the id is derived from the actor, never from the payload).
const base = (ctx) => ctx.repo.get('onboarding', recordId(ctx.actor.id)) || { id: recordId(ctx.actor.id), userId: ctx.actor.id, orgId: ctx.actor.orgId, role: ctx.actor.role, steps: {}, startedAt: null, completedAt: null, dismissedAt: null, restarts: 0, history: [], lastStepId: null, createdAt: ctx.now };
const audit = (rec, key, params = {}) => ({ entityType: 'onboarding', entityId: rec.id, siteId: null, positionId: null, summary: { key, params } });

export const start = {
  cap: 'view',
  validate: (ctx) => (ctx.repo.get('onboarding', recordId(ctx.actor.id))?.startedAt ? 'no_change' : null),
  apply(ctx) {
    const rec = { ...base(ctx), role: ctx.actor.role, startedAt: ctx.now, updatedAt: ctx.now };
    return { writes: [{ collection: 'onboarding', record: rec }], ...audit(rec, 'audit.onboarding.start') };
  },
};

export const step = {
  cap: 'view',
  validate(ctx, { stepId }) { return stepsFor(ctx.actor.role).some((s) => s.id === stepId) ? null : 'not_found'; },
  apply(ctx, { stepId, done = true }) {
    const cur = base(ctx);
    const steps = { ...cur.steps };
    if (done) steps[stepId] = { doneAt: ctx.now }; else delete steps[stepId];
    const rec = { ...cur, role: ctx.actor.role, steps, startedAt: cur.startedAt || ctx.now, lastStepId: stepId, updatedAt: ctx.now };
    const p = progress(rec, ctx.actor.role);
    rec.completedAt = p.state === 'completed' ? cur.completedAt || ctx.now : null;
    return { writes: [{ collection: 'onboarding', record: rec }], ...audit(rec, done ? 'audit.onboarding.step' : 'audit.onboarding.unstep', { step: stepId }), result: { state: p.state, done: p.done, total: p.total } };
  },
};

export const dismiss = {
  cap: 'view',
  apply(ctx) {
    const rec = { ...base(ctx), role: ctx.actor.role, dismissedAt: ctx.now, updatedAt: ctx.now };
    return { writes: [{ collection: 'onboarding', record: rec }], ...audit(rec, 'audit.onboarding.dismiss') };
  },
};

// Restart keeps the earlier completion in `history`, so completion dates are never lost.
export const restart = {
  cap: 'view',
  apply(ctx) {
    const cur = base(ctx);
    const past = progress(cur, ctx.actor.role);
    const history = past.done ? [...(cur.history || []), { startedAt: cur.startedAt, completedAt: cur.completedAt, done: past.done, total: past.total, role: cur.role }] : cur.history || [];
    const rec = { ...cur, role: ctx.actor.role, steps: {}, startedAt: ctx.now, completedAt: null, dismissedAt: null, restarts: (cur.restarts || 0) + 1, history, lastStepId: null, updatedAt: ctx.now };
    return { writes: [{ collection: 'onboarding', record: rec }], ...audit(rec, 'audit.onboarding.restart') };
  },
};
