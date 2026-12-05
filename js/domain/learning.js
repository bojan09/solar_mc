import { pathsFor, pathProgress, assignmentsOf, activeCertificate, lessonsOf, modulesOf, lessonDone } from './academy.js';
import { statusOf } from './onboarding.js';
import { tourStatus } from './tours.js';

// V3.12 learning dashboards. They show who has learned what: status, progress, dates, certificates. They deliberately hold no
// performance measure: no per-person quiz scores, no time-taken, no ranking, and the default order is by name.
export const STATES = ['not_started', 'in_progress', 'completed'];
export const FILTER_STATES = [...STATES, 'overdue'];

const lastActivity = (repo, user, path) => {
  const stamps = [];
  for (const m of modulesOf(repo, path.id)) for (const l of lessonsOf(repo, m.id)) {
    if (!lessonDone(repo, user.id, l)) continue;
    stamps.push(l.kind === 'tour' ? tourStatus(repo, user.id, l.ref).completedAt : repo.get('lrnProgress', `lrn_${user.id}_${l.id}`)?.completedAt);
  }
  return stamps.filter(Boolean).sort().at(-1) || null;
};

// One row per person and path (recommended for their role, or assigned). Owner "preview" access is not learning and is left out.
export function learningRows(repo, { role = '', pathKey = '', status = '', departmentId = '', today = '' } = {}) {
  const rows = [];
  for (const user of repo.where('users', (u) => u.active)) {
    if (role && user.role !== role) continue;
    if (departmentId && user.departmentId !== departmentId) continue;
    for (const { path, via } of pathsFor(repo, user)) {
      if (via === 'owner') continue;
      if (pathKey && path.key !== pathKey) continue;
      const p = pathProgress(repo, user.id, path);
      const asg = assignmentsOf(repo, user.id).find((a) => a.pathId === path.id);
      const dueDate = asg?.dueDate || null;
      const overdue = !!dueDate && !!today && dueDate < today && p.state !== 'completed';
      const cert = activeCertificate(repo, user.id, path.id);
      const row = { userId: user.id, name: user.name, role: user.role, departmentId: user.departmentId || null, pathId: path.id, pathKey: path.key, via, done: p.done, total: p.total, pct: p.pct, state: p.state, overdue, dueDate, lastActivity: lastActivity(repo, user, path), certificate: cert?.number || null, onboarding: statusOf(repo, user).state };
      if (status && (status === 'overdue' ? !overdue : row.state !== status)) continue;
      rows.push(row);
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'mk') || a.pathKey.localeCompare(b.pathKey));
}

export function summary(repo, rows) {
  const by = { not_started: 0, in_progress: 0, completed: 0 };
  for (const r of rows) by[r.state] += 1;
  const attempts = repo.all('lrnQuizAttempts');
  return {
    people: new Set(rows.map((r) => r.userId)).size, rows: rows.length, ...by,
    overdue: rows.filter((r) => r.overdue).length,
    certificates: rows.filter((r) => r.certificate).length,
    // an organisation-wide figure about the quizzes, never per person
    quizPassRate: attempts.length ? Math.round((attempts.filter((a) => a.passed).length / attempts.length) * 100) : null,
    avgProgress: rows.length ? Math.round(rows.reduce((s, r) => s + r.pct, 0) / rows.length) : 0,
  };
}

export function pathBreakdown(repo, rows) {
  return repo.all('lrnPaths').filter((p) => p.active).sort((a, b) => a.order - b.order).map((p) => {
    const rs = rows.filter((r) => r.pathId === p.id);
    return { path: p, total: rs.length, not_started: rs.filter((r) => r.state === 'not_started').length, in_progress: rs.filter((r) => r.state === 'in_progress').length, completed: rs.filter((r) => r.state === 'completed').length };
  });
}

// Where learning stops: how many eligible people finished each lesson. This describes the content, not the people.
export function lessonStats(repo, rows) {
  const out = [];
  for (const p of repo.all('lrnPaths').filter((x) => x.active).sort((a, b) => a.order - b.order)) {
    const people = rows.filter((r) => r.pathId === p.id);
    for (const m of modulesOf(repo, p.id)) for (const l of lessonsOf(repo, m.id)) out.push({ pathId: p.id, moduleId: m.id, lesson: l, eligible: people.length, done: people.filter((r) => lessonDone(repo, r.userId, l)).length });
  }
  return out;
}

// Columns for CSV / Excel. Names and dates, no scores.
export const EXPORT_COLUMNS = ['person', 'role', 'department', 'path', 'source', 'lessonsDone', 'lessonsTotal', 'progressPct', 'state', 'overdue', 'dueDate', 'lastActivity', 'certificate', 'onboarding'];
export function exportRows(repo, rows, x) {
  const dep = (id) => repo.get('departments', id)?.name || '';
  return rows.map((r) => ({
    person: r.name, role: x.role(r.role), department: dep(r.departmentId), path: x.path(repo.get('lrnPaths', r.pathId)), source: x.via(r.via),
    lessonsDone: r.done, lessonsTotal: r.total, progressPct: r.pct, state: x.state(r.state), overdue: r.overdue ? x.yes : x.no, dueDate: r.dueDate || '',
    lastActivity: r.lastActivity ? r.lastActivity.slice(0, 10) : '', certificate: r.certificate || '', onboarding: x.state(r.onboarding),
  }));
}
