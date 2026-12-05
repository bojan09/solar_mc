import { canRead } from './knowledge.js';
import { tourById, tourStatus } from './tours.js';
import { exerciseFor } from '../training/exercises.js';

// V3.9 Training Academy. Structure is data (paths > modules > lessons); progress is one record per person and lesson.
export const progressId = (userId, lessonId) => `lrn_${userId}_${lessonId}`;
export const LESSON_KINDS = ['read', 'tour', 'exercise', 'quiz'];

const byOrder = (a, b) => a.order - b.order;
export const allPaths = (repo) => repo.all('lrnPaths').filter((p) => p.active).sort(byOrder);
export const modulesOf = (repo, pathId) => repo.where('lrnModules', (m) => m.pathId === pathId).sort(byOrder);
export const lessonsOf = (repo, moduleId) => repo.where('lrnLessons', (l) => l.moduleId === moduleId && l.active).sort(byOrder);
export const assignmentsOf = (repo, userId) => repo.where('lrnAssignments', (a) => a.userId === userId);

// Recommended for the person's role, assigned by the Owner, or (Owner only) anything for review.
export function pathAccess(repo, user, path) {
  if (!user || !path || !path.active) return null;
  if (path.roles.includes(user.role)) return 'role';
  if (assignmentsOf(repo, user.id).some((a) => a.pathId === path.id)) return 'assigned';
  return user.role === 'admin' ? 'owner' : null;
}
export const pathsFor = (repo, user) => allPaths(repo).map((p) => ({ path: p, via: pathAccess(repo, user, p) })).filter((x) => x.via);

export function lessonDone(repo, userId, lesson) {
  if (lesson.kind === 'tour') return tourStatus(repo, userId, lesson.ref).completions > 0;
  return !!repo.get('lrnProgress', progressId(userId, lesson.id));
}
export const doneAt = (repo, userId, lesson) => (lesson.kind === 'tour' ? tourStatus(repo, userId, lesson.ref).completedAt : repo.get('lrnProgress', progressId(userId, lesson.id))?.completedAt || null);

export function moduleState(repo, userId, mod) {
  const ls = lessonsOf(repo, mod.id);
  const done = ls.filter((l) => lessonDone(repo, userId, l)).length;
  return { total: ls.length, done, complete: ls.length > 0 && done === ls.length, minutes: ls.reduce((s, l) => s + l.minutes, 0), minutesLeft: ls.filter((l) => !lessonDone(repo, userId, l)).reduce((s, l) => s + l.minutes, 0) };
}
// A module opens when every module it requires is complete.
export function moduleLocked(repo, userId, mod) {
  return (mod.requires || []).some((id) => { const r = repo.get('lrnModules', id); return r && !moduleState(repo, userId, r).complete; });
}
export function pathProgress(repo, userId, path) {
  const mods = modulesOf(repo, path.id);
  let done = 0, total = 0, minutes = 0, minutesLeft = 0, next = null;
  for (const m of mods) {
    const locked = moduleLocked(repo, userId, m);
    for (const l of lessonsOf(repo, m.id)) {
      total += 1; minutes += l.minutes;
      if (lessonDone(repo, userId, l)) done += 1; else { minutesLeft += l.minutes; if (!next && !locked) next = l; }
    }
  }
  return { done, total, minutes, minutesLeft, pct: total ? Math.round((done / total) * 100) : 0, state: !total ? 'empty' : done === total ? 'completed' : done ? 'in_progress' : 'not_started', next };
}
// What a lesson shows: the documentation article (must be readable by the person) or the tour.
export function lessonContent(repo, user, lesson) {
  if (lesson.kind === 'read') {
    const a = repo.get('kbArticles', lesson.ref);
    return a && canRead(user, a, false) ? { article: a } : null;
  }
  if (lesson.kind === 'tour') { const t = tourById(lesson.ref); return t && t.roles.includes(user.role) ? { tour: t } : null; }
  if (lesson.kind === 'quiz') { const a = repo.get('lrnAssessments', lesson.ref); return a && a.active ? { assessment: a } : null; }
  if (lesson.kind === 'exercise') { const e = exerciseFor(lesson.ref, user); return e ? { exercise: e } : null; }
  return null;
}
// Can this person open and complete the lesson now?
export function lessonAccess(repo, user, lesson) {
  if (!lesson || !lesson.active) return 'not_found';
  const path = repo.get('lrnPaths', lesson.pathId);
  if (!pathAccess(repo, user, path)) return 'forbidden';
  if (moduleLocked(repo, user.id, repo.get('lrnModules', lesson.moduleId))) return 'locked';
  if (!lessonContent(repo, user, lesson)) return 'content_unavailable';
  return null;
}
export const fmtMinutes = (n) => (n >= 60 ? `${Math.floor(n / 60)} h ${n % 60 ? `${n % 60} min` : ''}`.trim() : `${n} min`);

// ---- V3.11 assessments and certificates ----
export const quizAttemptsOf = (repo, userId, assessmentId) => repo.where('lrnQuizAttempts', (a) => a.userId === userId && a.assessmentId === assessmentId).sort((a, b) => b.takenAt.localeCompare(a.takenAt) || b.number - a.number);
export const certificatesOf = (repo, userId) => repo.where('lrnCertificates', (c) => c.userId === userId).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || b.number.localeCompare(a.number));
export const activeCertificate = (repo, userId, pathId) => repo.where('lrnCertificates', (c) => c.userId === userId && c.pathId === pathId && !c.revokedAt)[0] || null;
export const certNumber = (repo) => `CRT-${String(1 + Math.max(0, ...repo.all('lrnCertificates').map((c) => Number(String(c.number).replace(/\D/g, '')) || 0))).padStart(6, '0')}`;

// Grades one attempt. A question is right only when the chosen options are exactly the correct ones.
export function gradeQuiz(assessment, answers) {
  const wrong = [];
  for (const q of assessment.questions) {
    const given = [...new Set(answers?.[q.id] || [])].sort().join('|');
    if (given !== [...q.correct].sort().join('|')) wrong.push(q.id);
  }
  const total = assessment.questions.length, correct = total - wrong.length;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  return { wrong, correct, total, pct, passed: pct >= assessment.passPct };
}
