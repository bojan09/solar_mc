import { createRepo } from '../store/repo.js';
import { generateSeed } from '../seed/generate.js';
import { createDispatcher } from '../domain/dispatch.js';
import { registerCoreActions } from '../domain/actions/index.js';
import { createClock } from '../core/dates.js';
import { createBus } from '../core/events.js';
import { createIdGen } from '../core/ids.js';
import { failureCodeRecords } from '../domain/taxonomy.js';
import { exerciseFor } from './exercises.js';

// V3.10 training sandbox: a complete, separate, in-memory copy of the synthetic data. It has no persistence adapter, so nothing
// written here can reach IndexedDB; it has its own dispatcher and bus. Leaving training simply drops it.
export async function createSandbox({ user, exerciseId, forwardBus = null }) {
  const exercise = exerciseFor(exerciseId, user);
  if (!exercise) throw Object.assign(new Error('not_found'), { code: 'not_found' });
  const repo = createRepo();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  const org = repo.all('orgs')[0];
  if (!repo.count('failureCodes')) await repo.bulkPut('failureCodes', failureCodeRecords(org.id));
  // The trainee keeps their identity and role but gets the default role permissions: training teaches the standard role.
  repo.put('users', { ...user, orgId: org.id, active: true, permOverrides: {}, siteIds: [] });
  const clock = createClock(() => repo.get('meta', 'simToday')?.value || null);
  const bus = createBus();
  const dispatcher = createDispatcher({ repo, clock, newId: createIdGen(), bus });
  registerCoreActions(dispatcher);
  if (forwardBus) bus.on('change', (e) => forwardBus.emit('change', { ...e, sandbox: true }));
  const sb = { repo, clock, dispatcher, bus, exercise, traineeId: user.id, training: null };
  const as = (actor, name, payload) => {
    const r = dispatcher.dispatch(name, payload, actor);
    if (!r.ok) throw Object.assign(new Error(`${name}: ${r.error}`), { code: r.error });
    return r;
  };
  const trainee = repo.get('users', user.id);
  const data = exercise.setup({ repo, user: trainee, as, today: clock.todayIso(), now: clock.nowIso() }) || {};
  sb.training = { exerciseId, startedAt: clock.nowIso(), data, answers: {}, startedMs: Date.now() };
  return sb;
}

export const traineeOf = (sb) => sb.repo.get('users', sb.traineeId);
export function evaluate(sb) {
  const t = sb.training;
  const ctx = { repo: sb.repo, user: traineeOf(sb), startedAt: t.startedAt, today: sb.clock.todayIso(), data: t.data, answers: t.answers };
  const checks = sb.exercise.checks.map((c) => ({ id: c.id, label: c.label, ok: !!safe(() => c.test(ctx)) }));
  return { checks, passed: checks.every((c) => c.ok) };
}
const safe = (fn) => { try { return fn(); } catch { return false; } };
export const elapsedSeconds = (sb) => Math.round((Date.now() - sb.training.startedMs) / 1000);
