import { lessonAccess, progressId, lessonContent, gradeQuiz, pathAccess, pathProgress, activeCertificate, certNumber, quizAttemptsOf } from '../academy.js';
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

// V3.10: the result of a practical exercise run in the training sandbox. The sandbox is judged in the browser, so the result is
// the person's own record of the attempt (it measures learning, it is not proof of competence): the action checks that it is
// well formed, that it covers every check of the exercise, and that "passed" matches the checks.
export const exerciseResult = {
  cap: 'view',
  validate(ctx, { lessonId, checks, seconds } = {}) {
    const l = ctx.repo.get('lrnLessons', lessonId);
    if (!l) return 'not_found';
    if (l.kind !== 'exercise') return 'not_exercise';
    const err = lessonAccess(ctx.repo, ctx.actor, l);
    if (err) return err;
    const ex = lessonContent(ctx.repo, ctx.actor, l).exercise;
    const ids = ex.checks.map((c) => c.id);
    if (!Array.isArray(checks) || checks.length !== ids.length || !ids.every((id) => checks.some((c) => c && c.id === id && typeof c.ok === 'boolean'))) return 'invalid_field';
    if (seconds !== undefined && !(Number.isInteger(seconds) && seconds >= 0 && seconds < 86400)) return 'invalid_number';
    return null;
  },
  apply(ctx, { lessonId, checks, seconds = 0 }) {
    const l = ctx.repo.get('lrnLessons', lessonId);
    const passed = checks.every((c) => c.ok);
    const attempt = { id: ctx.newId('lat'), orgId: ctx.actor.orgId, userId: ctx.actor.id, lessonId, exerciseId: l.ref, pathId: l.pathId, passed, checks: checks.map((c) => ({ id: c.id, ok: c.ok })), seconds, finishedAt: ctx.now };
    const writes = [{ collection: 'lrnAttempts', record: attempt }];
    const pid = progressId(ctx.actor.id, lessonId);
    if (passed && !ctx.repo.get('lrnProgress', pid)) writes.push({ collection: 'lrnProgress', record: { id: pid, orgId: ctx.actor.orgId, userId: ctx.actor.id, lessonId, pathId: l.pathId, completedAt: ctx.now, source: 'exercise' } });
    return { writes, ...audit('lesson', lessonId, passed ? 'audit.academy.exercisePassed' : 'audit.academy.exerciseTried', { lesson: l.key }), result: { passed, attemptId: attempt.id } };
  },
};

// V3.11 assessments are graded here, in dispatch, from the questions stored in the data (not from a result the screen sends).
export const quizSubmit = {
  cap: 'view',
  validate(ctx, { assessmentId, answers } = {}) {
    const a = ctx.repo.get('lrnAssessments', assessmentId);
    if (!a || !a.active) return 'not_found';
    const lesson = ctx.repo.where('lrnLessons', (l) => l.kind === 'quiz' && l.ref === assessmentId && l.active)[0];
    if (!lesson) return 'not_found';
    const err = lessonAccess(ctx.repo, ctx.actor, lesson);
    if (err) return err;
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return 'invalid_field';
    for (const [qid, picked] of Object.entries(answers)) {
      const q = a.questions.find((x) => x.id === qid);
      if (!q || !Array.isArray(picked) || picked.length > q.options.length || picked.some((o) => !q.options.some((x) => x.id === o))) return 'invalid_field';
      if (q.type === 'single' && picked.length > 1) return 'invalid_field';
    }
    return null;
  },
  apply(ctx, { assessmentId, answers }) {
    const a = ctx.repo.get('lrnAssessments', assessmentId);
    const lesson = ctx.repo.where('lrnLessons', (l) => l.kind === 'quiz' && l.ref === assessmentId && l.active)[0];
    const g = gradeQuiz(a, answers);
    const attempt = { id: ctx.newId('lqa'), orgId: ctx.actor.orgId, userId: ctx.actor.id, assessmentId, lessonId: lesson.id, pathId: a.pathId, answers, correct: g.correct, total: g.total, pct: g.pct, wrong: g.wrong, passed: g.passed, number: quizAttemptsOf(ctx.repo, ctx.actor.id, assessmentId).length + 1, takenAt: ctx.now };
    const writes = [{ collection: 'lrnQuizAttempts', record: attempt }];
    const pid = progressId(ctx.actor.id, lesson.id);
    if (g.passed && !ctx.repo.get('lrnProgress', pid)) writes.push({ collection: 'lrnProgress', record: { id: pid, orgId: ctx.actor.orgId, userId: ctx.actor.id, lessonId: lesson.id, pathId: a.pathId, completedAt: ctx.now, source: 'quiz', pct: g.pct } });
    return { writes, ...audit('assessment', assessmentId, g.passed ? 'audit.academy.quizPassed' : 'audit.academy.quizFailed', { assessment: a.key, pct: g.pct }), result: { ...g, attemptId: attempt.id } };
  },
};

// A certificate records that a path was completed. It is an internal training record, not a qualification.
export const certificateIssue = {
  cap: 'view',
  validate(ctx, { pathId } = {}) {
    const p = ctx.repo.get('lrnPaths', pathId);
    if (!p || !p.active) return 'not_found';
    if (!pathAccess(ctx.repo, ctx.actor, p)) return 'forbidden';
    if (pathProgress(ctx.repo, ctx.actor.id, p).state !== 'completed') return 'path_incomplete';
    return activeCertificate(ctx.repo, ctx.actor.id, pathId) ? 'already_issued' : null;
  },
  apply(ctx, { pathId }) {
    const p = ctx.repo.get('lrnPaths', pathId);
    const pr = pathProgress(ctx.repo, ctx.actor.id, p);
    const a = ctx.repo.where('lrnAssessments', (x) => x.pathId === pathId)[0];
    const best = a ? Math.max(0, ...ctx.repo.where('lrnQuizAttempts', (x) => x.userId === ctx.actor.id && x.assessmentId === a.id && x.passed).map((x) => x.pct)) : 0;
    const rec = { id: ctx.newId('crt'), orgId: ctx.actor.orgId, number: certNumber(ctx.repo), userId: ctx.actor.id, userName: ctx.actor.name, role: ctx.actor.role, pathId, pathTitle: p.title, lessons: pr.total, minutes: pr.minutes, quizPct: best || null, issuedAt: ctx.now, revokedAt: null };
    return { writes: [{ collection: 'lrnCertificates', record: rec }], ...audit('certificate', rec.id, 'audit.academy.certificate', { number: rec.number, path: p.key }), result: { id: rec.id, number: rec.number } };
  },
};

export const certificateRevoke = {
  cap: 'manageKnowledge',
  validate(ctx, { certificateId, reason } = {}) {
    const c = ctx.repo.get('lrnCertificates', certificateId);
    if (!c) return 'not_found';
    if (c.revokedAt) return 'already_revoked';
    return String(reason || '').trim().length < 3 ? 'reason_required' : null;
  },
  apply(ctx, { certificateId, reason }) {
    const c = ctx.repo.get('lrnCertificates', certificateId);
    return { writes: [{ collection: 'lrnCertificates', record: { ...c, revokedAt: ctx.now, revokedBy: ctx.actor.id, revokeReason: String(reason).trim().slice(0, 300) } }], ...audit('certificate', c.id, 'audit.academy.certificateRevoke', { number: c.number }), reason: String(reason).trim() };
  },
};
