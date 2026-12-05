import { lessonAccess, progressId } from '../academy.js';
import { check, rules } from '../../core/validate.js';

const audit = (type, id, key, params = {}) => ({ entityType: type, entityId: id, siteId: null, positionId: null, summary: { key, params } });

// Self-service: the progress record is derived from the actor and the lesson. Tour lessons complete by finishing the tour;
// practical exercises and assessments (later phases) write the same record from their own actions.
export const complete = {
  cap: 'view',
  validate(ctx, { lessonId, done = true } = {}) {
    const l = ctx.repo.get('lrnLessons', lessonId);
    if (!l) return 'not_found';
    if (l.kind !== 'read') return 'not_manual';
    if (typeof done !== 'boolean') return 'invalid_field';
    return lessonAccess(ctx.repo, ctx.actor, l);
  },
  apply(ctx, { lessonId, done = true }) {
    const l = ctx.repo.get('lrnLessons', lessonId);
    const id = progressId(ctx.actor.id, lessonId);
    const had = ctx.repo.get('lrnProgress', id);
    if (done && had) return { noop: true, result: { done: true } };
    if (!done && !had) return { noop: true, result: { done: false } };
    const out = done
      ? { writes: [{ collection: 'lrnProgress', record: { id, orgId: ctx.actor.orgId, userId: ctx.actor.id, lessonId, pathId: l.pathId, completedAt: ctx.now, source: 'manual' } }], deletes: [] }
      : { writes: [], deletes: [{ collection: 'lrnProgress', id }] };
    const after = (() => { const p = ctx.repo.get('lrnPaths', l.pathId); return p ? { path: p.key } : {}; })();
    return { ...out, ...audit('lesson', lessonId, done ? 'audit.academy.complete' : 'audit.academy.reopen', { lesson: l.key, ...after }), result: { done } };
  },
};

export const assign = {
  cap: 'manageKnowledge',
  validate(ctx, { userId, pathId, dueDate } = {}) {
    const u = ctx.repo.get('users', userId);
    if (!u || !u.active) return 'not_found';
    const p = ctx.repo.get('lrnPaths', pathId);
    if (!p || !p.active) return 'not_found';
    if (dueDate && check(dueDate, [rules.date()])) return 'invalid_date';
    if (dueDate && dueDate < ctx.today) return 'date_in_past';
    if (p.roles.includes(u.role)) return 'already_recommended';
    return ctx.repo.where('lrnAssignments', (a) => a.userId === userId && a.pathId === pathId).length ? 'already_assigned' : null;
  },
  apply(ctx, { userId, pathId, dueDate }) {
    const rec = { id: ctx.newId('lra'), orgId: ctx.actor.orgId, userId, pathId, dueDate: dueDate || null, assignedBy: ctx.actor.id, assignedAt: ctx.now };
    const u = ctx.repo.get('users', userId), p = ctx.repo.get('lrnPaths', pathId);
    return { writes: [{ collection: 'lrnAssignments', record: rec }], ...audit('assignment', rec.id, 'audit.academy.assign', { user: u.name, path: p.key }), result: { id: rec.id } };
  },
};

export const unassign = {
  cap: 'manageKnowledge',
  validate(ctx, { assignmentId } = {}) { return ctx.repo.get('lrnAssignments', assignmentId) ? null : 'not_found'; },
  apply(ctx, { assignmentId }) {
    const a = ctx.repo.get('lrnAssignments', assignmentId);
    const u = ctx.repo.get('users', a.userId), p = ctx.repo.get('lrnPaths', a.pathId);
    return { writes: [], deletes: [{ collection: 'lrnAssignments', id: assignmentId }], ...audit('assignment', assignmentId, 'audit.academy.unassign', { user: u?.name || a.userId, path: p?.key || a.pathId }) };
  },
};

// The Owner tunes a lesson: duration, goal text, and whether it is part of the path. Structure ships with the product.
export const lessonSave = {
  cap: 'manageKnowledge',
  validate(ctx, { lessonId, minutes, goal, active } = {}) {
    if (!ctx.repo.get('lrnLessons', lessonId)) return 'not_found';
    if (minutes !== undefined && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 180)) return 'invalid_number';
    if (goal !== undefined && (typeof goal !== 'object' || goal === null || !String(goal.mk || '').trim() || !String(goal.en || '').trim() || String(goal.mk).length > 200 || String(goal.en).length > 200)) return 'title_required';
    if (active !== undefined && typeof active !== 'boolean') return 'invalid_field';
    return null;
  },
  apply(ctx, { lessonId, minutes, goal, active }) {
    const l = ctx.repo.get('lrnLessons', lessonId);
    const rec = { ...l, ...(minutes !== undefined ? { minutes } : {}), ...(goal ? { goal: { mk: String(goal.mk).trim(), en: String(goal.en).trim() } } : {}), ...(active !== undefined ? { active } : {}), updatedAt: ctx.now };
    return { writes: [{ collection: 'lrnLessons', record: rec }], ...audit('lesson', lessonId, 'audit.academy.lessonSave', { lesson: l.key }) };
  },
};
