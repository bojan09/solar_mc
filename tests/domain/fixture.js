import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import { createDispatcher } from '../../js/domain/dispatch.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { createClock } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';
import { failureCodeRecords } from '../../js/domain/taxonomy.js';
import * as H from '../../js/domain/hierarchy.js';
import { DEFAULT_ROLES } from '../../js/domain/permissions.js';

// Roles with extra (or removed) capabilities, for settings overrides in tests.
export function roles(changes) {
  const r = structuredClone(DEFAULT_ROLES);
  for (const [role, { add = [], remove = [] }] of Object.entries(changes)) r[role].caps = [...new Set([...r[role].caps, ...add])].filter((c) => !remove.includes(c));
  return r;
}

// Fresh repo from the seed plus a dedicated test part, independent of seed history.
export async function fixture({ settings = {}, today = '2026-12-03' } = {}) {
  const repo = createRepo();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  const org = repo.all('orgs')[0];
  repo.put('orgs', { ...org, settings: { ...org.settings, ...settings } });
  if (!repo.count('failureCodes')) await repo.bulkPut('failureCodes', failureCodeRecords(org.id));
  repo.put('parts', { id: 'part_test_fan', orgId: org.id, partNumber: 'TEST-FAN', name: 'Test fan', category: 'fans', minQty: 2, unitCost: 4500, supplierId: null, location: 'A1', leadTimeDays: 10, criticality: 'A' });
  repo.put('stockMovements', { id: 'mv_test_0', orgId: org.id, partId: 'part_test_fan', kind: 'receive', qty: 3, unitCost: 4500, warehouseId: 'wh_main', at: '2026-01-01T00:00:00Z' });
  const bus = createBus();
  let n = 0;
  const d = createDispatcher({ repo, clock: (() => { const sim = () => repo.get('meta', 'simToday')?.value || today; const c = createClock(sim); let tick = 0; return { ...c, today: () => c.today(), todayIso: () => c.todayIso(), nowIso: () => new Date(Date.parse(`${sim()}T12:00:00.000Z`) + (tick += 1) * 1000).toISOString() }; })() /* fixed, increasing time of day: tests must not depend on the hour they run */, newId: (p) => `${p}_t${++n}`, bus });
  registerCoreActions(d);
  const U = (id) => repo.get('users', id);
  const inv = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01') && H.currentEquipment(repo, p.id)?.status === 'operational');
  return { repo, d, bus, admin: U('usr_admin'), emp: U('usr_e1'), emp2: U('usr_e2'), inv };
}

// Drives a fresh WO to in_progress with everything needed for completion except the note.
export function readyToComplete(f, woId) {
  const { d, admin, emp } = f;
  d.dispatch('wo.assign', { woId, assigneeId: emp.id }, admin);
  d.dispatch('wo.accept', { woId }, emp);
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) d.dispatch('wo.permit', { woId, item, done: true }, emp);
  d.dispatch('wo.transition', { woId, to: 'in_progress' }, emp);
  d.dispatch('wo.update', { woId, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn, replaced fan.' } }, emp);
  d.dispatch('wo.addLabour', { woId, userId: emp.id, hours: 2 }, emp);
}
