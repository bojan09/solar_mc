import { tourById, tourRecordId } from '../tours.js';

// Self-service: the record id is derived from the actor, never from the payload. Only start, finish and skip are recorded.
const EVENTS = ['start', 'complete', 'skip'];
const mine = (ctx, tourId) => ctx.repo.get('tourProgress', tourRecordId(ctx.actor.id, tourId));

export const progress = {
  cap: 'view',
  validate(ctx, { tourId, event, step } = {}) {
    const tour = tourById(tourId);
    if (!tour || !tour.roles.includes(ctx.actor.role)) return 'not_found';
    if (!EVENTS.includes(event)) return 'invalid_event';
    if (step != null && !(Number.isInteger(step) && step >= 0 && step < tour.steps.length)) return 'invalid_step';
    return null;
  },
  apply(ctx, { tourId, event, step = 0 }) {
    const cur = mine(ctx, tourId) || { id: tourRecordId(ctx.actor.id, tourId), userId: ctx.actor.id, orgId: ctx.actor.orgId, tourId, status: 'not_started', runs: 0, completions: 0, startedAt: null, completedAt: null, skippedAt: null, lastStep: 0, createdAt: ctx.now };
    const rec = { ...cur, updatedAt: ctx.now };
    if (event === 'start') { rec.status = 'in_progress'; rec.runs = (cur.runs || 0) + 1; rec.startedAt = ctx.now; rec.lastStep = 0; }
    else if (event === 'complete') { rec.status = 'completed'; rec.completions = (cur.completions || 0) + 1; rec.completedAt = ctx.now; rec.lastStep = Math.max(0, tourById(tourId).steps.length - 1); }
    else { rec.status = cur.completions ? 'completed' : 'skipped'; rec.skippedAt = ctx.now; rec.lastStep = step; }
    return { writes: [{ collection: 'tourProgress', record: rec }], entityType: 'tour', entityId: rec.id, siteId: null, positionId: null, summary: { key: `audit.tour.${event}`, params: { tour: tourId } } };
  },
};
