# M2 Part 1 — Work-order domain (Tasks 1–4)

### Task 1: Dispatcher and permission upgrades

The dispatcher gains four things:
- Validation can return structured errors `{code, details}`.
- One action can write extra audit entries (`extraAudits`), e.g. a work-order completion that also restores the equipment status.
- Notification records (`notify`). The actor is never notified of their own action.
- `ctx.can` and `ctx.today`.

**File:** `js/domain/dispatch.js`

```js
import { can } from './permissions.js';

// Single write path. Handler shape:
// { cap, validate(ctx, payload) -> null | code | {code, details},
//   apply(ctx, payload) -> { writes:[{collection, record}], entityType, entityId, siteId, positionId,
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
      const err = h.validate ? h.validate(ctx, payload) : null;
      if (err) return typeof err === 'string' ? { ok: false, error: err } : { ok: false, error: err.code, details: err.details || [] };
      const out = h.apply(ctx, payload);
      if (out.noop) return { ok: true, result: out.result, noop: true };
      for (const w of out.writes) repo.put(w.collection, w.record);
      const main = audit(ctx, name, out);
      repo.put('audit', main);
      for (const x of out.extraAudits || []) repo.put('audit', audit(ctx, name, x));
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
```

**File:** `js/domain/permissions.js`

```js
export const ADMIN_ONLY = ['delete', 'manageEmployees', 'configure', 'cancelWO', 'approveEquipment'];
export const EMPLOYEE_BASE = ['view', 'editRecords', 'createWO', 'updateWO', 'completeWO'];

// Resolution order for employees: admin-only → base → setting-driven → user override → org default.
export function can(user, cap, settings) {
  if (!user || !user.active) return false;
  if (user.role === 'admin') return true;
  if (ADMIN_ONLY.includes(cap)) return false;
  if (EMPLOYEE_BASE.includes(cap)) return true;
  if (cap === 'directEquipment') return !!settings?.employeeDirectEquipment;
  const override = user.permOverrides?.[cap];
  if (override !== undefined) return !!override;
  return !!settings?.employeePerms?.[cap];
}
```

**File:** `tests/domain/permissions-m2.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { can } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';

const emp = { id: 'e', role: 'employee', active: true, permOverrides: { cancelWO: true, approveEquipment: true } };

test('cancelWO and approveEquipment are admin-only even with overrides', () => {
  assert.equal(can(emp, 'cancelWO', S), false);
  assert.equal(can(emp, 'approveEquipment', S), false);
  assert.equal(can({ ...emp, role: 'admin' }, 'cancelWO', S), true);
});

test('assignWO and woAttachments follow org defaults', () => {
  const e = { ...emp, permOverrides: {} };
  assert.equal(can(e, 'assignWO', S), false);
  assert.equal(can(e, 'woAttachments', S), true);
  assert.equal(can({ ...e, permOverrides: { assignWO: true } }, 'assignWO', S), true);
});
```

- [ ] Write the test (expect FAIL on `cancelWO`) → replace the two files → run `npm test`, which must PASS, including all M1 tests.
- [ ] Commit: `feat(domain): structured errors, extra audits, notifications, admin-only WO caps`.

### Task 2: Taxonomy and priority

**File:** `js/domain/taxonomy.js`

```js
// Failure taxonomy (ISO 14224 / EN 13306 vocabulary). Labels in both UI languages.
export const FAILURE_CODES = [
  ['problem', 'P01', 'Inverter offline', 'Инверторот е исклучен'],
  ['problem', 'P02', 'Inverter derating', 'Намалена моќност на инверторот'],
  ['problem', 'P03', 'Isolation fault', 'Грешка во изолацијата'],
  ['problem', 'P04', 'Overtemperature', 'Прегревање'],
  ['problem', 'P05', 'String low current', 'Ниска струја на стринг'],
  ['problem', 'P06', 'String zero current', 'Нулта струја на стринг'],
  ['problem', 'P07', 'Grid fault trip', 'Исклучување поради мрежна грешка'],
  ['problem', 'P08', 'Communication loss', 'Прекин на комуникација'],
  ['problem', 'P09', 'Physical damage', 'Физичко оштетување'],
  ['problem', 'P10', 'Hot spot / thermal anomaly', 'Топла точка / термичка аномалија'],
  ['problem', 'P11', 'Fan noise', 'Бучава од вентилатор'],
  ['problem', 'P12', 'SPD indicator tripped', 'Активиран индикатор на пренапонска заштита'],
  ['cause', 'C01', 'Fan failure', 'Дефект на вентилатор'],
  ['cause', 'C02', 'Clogged filter', 'Затнат филтер'],
  ['cause', 'C03', 'Connector burn (MC4)', 'Изгорен конектор (MC4)'],
  ['cause', 'C04', 'Cable damage (rodents)', 'Оштетен кабел (глодари)'],
  ['cause', 'C05', 'PID', 'PID деградација'],
  ['cause', 'C06', 'Soiling', 'Нечистотија'],
  ['cause', 'C07', 'Shading / vegetation', 'Засенчување / вегетација'],
  ['cause', 'C08', 'SPD end of life', 'Истрошена пренапонска заштита'],
  ['cause', 'C09', 'Fuse blown', 'Прегорен осигурувач'],
  ['cause', 'C10', 'Firmware bug', 'Грешка во фирмверот'],
  ['cause', 'C11', 'Grid disturbance', 'Пречки во мрежата'],
  ['cause', 'C12', 'IGBT / power stage failure', 'Дефект на IGBT / енергетски степен'],
  ['cause', 'C13', 'Water ingress', 'Продор на вода'],
  ['cause', 'C14', 'Unknown', 'Непознато'],
  ['remedy', 'R01', 'Replace component', 'Замена на компонента'],
  ['remedy', 'R02', 'Replace unit', 'Замена на уредот'],
  ['remedy', 'R03', 'Repair', 'Поправка'],
  ['remedy', 'R04', 'Reset / restart', 'Ресетирање / рестарт'],
  ['remedy', 'R05', 'Clean', 'Чистење'],
  ['remedy', 'R06', 'Retorque / reterminate', 'Затегнување / повторно поврзување'],
  ['remedy', 'R07', 'Firmware update', 'Ажурирање на фирмверот'],
  ['remedy', 'R08', 'Warranty RMA', 'Гаранциско враќање (RMA)'],
  ['remedy', 'R09', 'Vegetation control', 'Контрола на вегетација'],
  ['remedy', 'R10', 'No fault found', 'Не е пронајден дефект'],
];

export const WARRANTY_REMEDIES = ['R02', 'R08'];

export const failureCodeRecords = (orgId) => FAILURE_CODES.map(([kind, code, en, mk]) => ({ id: code, orgId, kind, code, label: { en, mk } }));

export function codeLabel(repo, id, lang) {
  const c = id && repo.get('failureCodes', id);
  return c ? `${c.code} · ${c.label[lang] || c.label.en}` : '—';
}
```

**File:** `js/domain/priority.js`

```js
// Consequence-based priority. Approximate daily specific yield for North Macedonia (kWh/kWp/day, Jan..Dec).
export const DAILY_YIELD = [1.6, 2.4, 3.6, 4.4, 5.2, 5.8, 6.1, 5.6, 4.4, 3.2, 1.9, 1.4];
export const DEFAULT_DOWN_DAYS = 3;
export const PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const SLA_DAYS = { critical: 1, high: 3, medium: 7, low: 14 };

export function estimateLoss({ kwp, date, tariff, downDays = DEFAULT_DOWN_DAYS }) {
  const month = new Date(date).getUTCMonth();
  const kwh = kwp * DAILY_YIELD[month] * downDays;
  return { kwh: Math.round(kwh), value: Math.round((kwh / 1000) * tariff) };
}

export function priorityFor(value, th) {
  if (value >= th.critical) return 'critical';
  if (value >= th.high) return 'high';
  if (value >= th.medium) return 'medium';
  return 'low';
}
```

**File:** `tests/domain/priority.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLoss, priorityFor } from '../../js/domain/priority.js';
import { FAILURE_CODES, failureCodeRecords } from '../../js/domain/taxonomy.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';

test('loss estimate uses monthly yield, down days and tariff', () => {
  assert.deepEqual(estimateLoss({ kwp: 120, date: '2026-12-03', tariff: 5500 }), { kwh: 504, value: 2772 });
  assert.deepEqual(estimateLoss({ kwp: 120, date: '2026-06-15', tariff: 5500 }), { kwh: 2088, value: 11484 });
});

test('priority bands from thresholds', () => {
  const th = S.priorityThresholds;
  assert.equal(priorityFor(500, th), 'low');
  assert.equal(priorityFor(2772, th), 'medium');
  assert.equal(priorityFor(11484, th), 'high');
  assert.equal(priorityFor(57000, th), 'critical');
});

test('taxonomy: 12 problems, 14 causes, 10 remedies, unique codes, both languages', () => {
  const count = (k) => FAILURE_CODES.filter(([kind]) => kind === k).length;
  assert.deepEqual([count('problem'), count('cause'), count('remedy')], [12, 14, 10]);
  const recs = failureCodeRecords('org');
  assert.equal(new Set(recs.map((r) => r.id)).size, recs.length);
  assert.ok(recs.every((r) => r.label.en && r.label.mk));
});
```

- [ ] Test (FAIL) → implement → test (PASS).
- [ ] Commit: `feat(domain): failure taxonomy and consequence-based priority`.

### Task 3: Work-order domain and inventory helpers

**File:** `js/domain/inventory.js`

```js
// Quantity is always derived from the movement ledger (receive +, issue −, adjust ±).
export const partQty = (repo, partId) => repo.where('stockMovements', (m) => m.partId === partId).reduce((s, m) => s + m.qty, 0);
export const isLowStock = (repo, part) => partQty(repo, part.id) <= part.minQty;
```

**File:** `js/domain/workorders.js`

```js
import { currentEquipment, siteOf, kwp } from './hierarchy.js';
import { estimateLoss, priorityFor, SLA_DAYS } from './priority.js';
import { addDays, isoDate } from '../core/dates.js';

export const WO_STATUSES = ['open', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'];
export const ACTIVE = ['open', 'assigned', 'in_progress', 'on_hold'];
export const WO_TYPES = ['corrective', 'preventive', 'inspection_followup', 'warranty'];
export const PERMIT_ITEMS = ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured'];
export const COST_KINDS = ['labour', 'part', 'external', 'replacement', 'warranty_credit'];
export const MIN_NOTE = 40;

export const isActive = (wo) => ACTIVE.includes(wo.status);
export const isOverdue = (wo, today) => isActive(wo) && !!wo.dueDate && wo.dueDate < today;
export const permitComplete = (wo) => PERMIT_ITEMS.every((k) => wo.permit?.[k]);
export const needsPermit = (wo, settings) => !!settings.requirePermit && wo.type === 'corrective';
export const costLinesOf = (repo, woId) => repo.where('costLines', (c) => c.workOrderId === woId);

export function woCost(repo, woId) {
  const r = { labour: 0, part: 0, external: 0, replacement: 0, warranty_credit: 0, total: 0 };
  for (const c of costLinesOf(repo, woId)) { r[c.kind] += c.amount; r.total += c.amount; }
  return r;
}

export function completionGaps(repo, wo, note = wo.completionNote) {
  const gaps = [];
  if (!wo.problemCode || !wo.causeCode || !wo.remedyCode) gaps.push('codes');
  if (!String(wo.findings || '').trim()) gaps.push('findings');
  if (!costLinesOf(repo, wo.id).some((c) => c.kind === 'labour')) gaps.push('labour');
  if (String(note || '').trim().length < MIN_NOTE) gaps.push('note');
  return gaps;
}

export function suggestPriority(repo, settings, positionId, date) {
  const loss = estimateLoss({ kwp: kwp(repo, positionId), date, tariff: settings.tariff });
  return { ...loss, priority: priorityFor(loss.value, settings.priorityThresholds) };
}

// Builds a new WO record and the org record with the incremented counter.
export function buildWorkOrder(ctx, p) {
  const { repo, settings, actor, now } = ctx;
  const eq = currentEquipment(repo, p.positionId);
  const site = siteOf(repo, p.positionId);
  const s = suggestPriority(repo, settings, p.positionId, now);
  const priority = p.priority || s.priority;
  const n = (ctx.org.counters?.wo || 0) + 1;
  const wo = {
    id: ctx.newId('wo'), orgId: actor.orgId, number: `WO-${String(n).padStart(6, '0')}`, type: p.type || 'corrective',
    positionId: p.positionId, equipmentId: eq?.id ?? null, siteId: site?.id ?? null,
    title: String(p.title).trim(), description: String(p.description || '').trim(),
    priority, suggestedPriority: s.priority,
    priorityOverrideReason: priority !== s.priority ? String(p.priorityOverrideReason || '').trim() : null,
    status: p.assigneeId ? 'assigned' : 'open', assigneeId: p.assigneeId || null,
    reportedAt: now, reportedBy: actor.id, assignedAt: p.assigneeId ? now : null, startedAt: null, completedAt: null,
    dueDate: isoDate(addDays(now, SLA_DAYS[priority])),
    problemCode: p.problemCode || null, causeCode: null, remedyCode: null, findings: '', completionNote: '',
    permit: {}, holdReason: null, cancelReason: null, estLostKWh: s.kwh, estLostValue: s.value,
    pmOccurrenceId: p.pmOccurrenceId || null, inspectionId: p.inspectionId || null, comments: [],
    createdAt: now, createdBy: actor.id, updatedAt: now, updatedBy: actor.id,
  };
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), wo: n } };
  return { wo, org: ctx.org };
}
```

- [ ] Covered by the Task 4 tests.

### Task 4: Work-order actions

**File:** `tests/domain/fixture.js`

```js
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import { createDispatcher } from '../../js/domain/dispatch.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { createClock } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';
import { failureCodeRecords } from '../../js/domain/taxonomy.js';
import * as H from '../../js/domain/hierarchy.js';

// Fresh repo from the seed plus a dedicated test part, independent of seed history.
export async function fixture({ settings = {}, today = '2026-12-03' } = {}) {
  const repo = createRepo();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  const org = repo.all('orgs')[0];
  repo.put('orgs', { ...org, settings: { ...org.settings, ...settings } });
  if (!repo.count('failureCodes')) await repo.bulkPut('failureCodes', failureCodeRecords(org.id));
  repo.put('parts', { id: 'part_test_fan', orgId: org.id, partNumber: 'TEST-FAN', name: 'Test fan', category: 'fans', minQty: 2, unitCost: 4500, supplierId: null, location: 'A1', leadTimeDays: 10, criticality: 'A' });
  repo.put('stockMovements', { id: 'mv_test_0', orgId: org.id, partId: 'part_test_fan', kind: 'receive', qty: 3, unitCost: 4500, at: '2026-01-01T00:00:00Z' });
  const bus = createBus();
  let n = 0;
  const d = createDispatcher({ repo, clock: createClock(() => today), newId: (p) => `${p}_t${++n}`, bus });
  registerCoreActions(d);
  const U = (id) => repo.get('users', id);
  const inv = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01') && H.currentEquipment(repo, p.id)?.status === 'operational');
  return { repo, d, bus, admin: U('usr_admin'), emp: U('usr_e1'), emp2: U('usr_e2'), inv };
}

// Drives a fresh WO to in_progress with everything needed for completion except the note.
export function readyToComplete(f, woId) {
  const { d, admin, emp } = f;
  d.dispatch('wo.assign', { woId, assigneeId: emp.id }, admin);
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) d.dispatch('wo.permit', { woId, item, done: true }, emp);
  d.dispatch('wo.transition', { woId, to: 'in_progress' }, emp);
  d.dispatch('wo.update', { woId, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn, replaced fan.' } }, emp);
  d.dispatch('wo.addLabour', { woId, userId: emp.id, hours: 2 }, emp);
}
```

**File:** `tests/domain/workorders.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import { woCost, completionGaps } from '../../js/domain/workorders.js';
import { partQty } from '../../js/domain/inventory.js';
import * as H from '../../js/domain/hierarchy.js';

const NOTE = 'Replaced worn inverter fan; ran 30 min test, temperatures normal.';
const create = (f, actor, extra = {}) => f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan noise', description: 'Loud fan', ...extra }, actor);

test('create: numbering, suggested priority, due date, equipment link, audit, notifications', async () => {
  const f = await fixture();
  const base = f.repo.all('orgs')[0].counters?.wo || 0;
  const num = (k) => `WO-${String(base + k).padStart(6, '0')}`;
  const r = create(f, f.emp);
  assert.equal(r.ok, true);
  const wo = f.repo.get('workOrders', r.result.id);
  assert.equal(wo.number, num(1));
  assert.equal(wo.status, 'open');
  assert.equal(wo.priority, 'medium');
  assert.equal(wo.suggestedPriority, 'medium');
  assert.equal(wo.dueDate, '2026-12-10');
  assert.equal(wo.equipmentId, H.currentEquipment(f.repo, f.inv.id).id);
  assert.equal(wo.siteId, H.siteOf(f.repo, f.inv.id).id);
  assert.equal(wo.reportedBy, 'usr_e1');
  assert.ok(f.repo.all('audit').some((a) => a.action === 'wo.create' && a.entityId === wo.id));
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'wo.created'));
  assert.equal(create(f, f.emp).result.number, num(2));
});

test('create: priority override needs a reason; bad code rejected', async () => {
  const f = await fixture();
  assert.equal(create(f, f.emp, { priority: 'critical' }).error, 'priority_reason_required');
  const r = create(f, f.emp, { priority: 'critical', priorityOverrideReason: 'Whole block down' });
  assert.equal(f.repo.get('workOrders', r.result.id).priorityOverrideReason, 'Whole block down');
  assert.equal(create(f, f.emp, { problemCode: 'C01' }).error, 'invalid_code');
  assert.equal(create(f, f.emp, { title: 'x' }).error, 'title_required');
});

test('create: markNotWorking sets equipment status with its own audit', async () => {
  const f = await fixture();
  const r = create(f, f.emp, { markNotWorking: true });
  const eq = H.currentEquipment(f.repo, f.inv.id);
  assert.equal(eq.status, 'not_working');
  assert.ok(f.repo.all('audit').some((a) => a.action === 'equipment.setStatus' && a.entityId === eq.id && a.reason === r.result.number));
});

test('assign: employee forbidden by default, admin assigns and assignee is notified', async () => {
  const f = await fixture();
  assert.equal(create(f, f.emp, { assigneeId: f.emp2.id }).error, 'forbidden');
  const id = create(f, f.emp).result.id;
  assert.equal(f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp2.id }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp2.id }, f.admin).ok, true);
  const wo = f.repo.get('workOrders', id);
  assert.equal(wo.status, 'assigned');
  assert.equal(wo.assigneeId, 'usr_e2');
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_e2' && n.event === 'wo.assigned'));
});

test('start requires assignee and complete permit (when required)', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).error, 'invalid_transition');
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp.id }, f.admin);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).error, 'permit_incomplete');
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) f.d.dispatch('wo.permit', { woId: id, item, done: true }, f.emp);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).ok, true);
  assert.ok(f.repo.get('workOrders', id).startedAt);

  const g = await fixture({ settings: { requirePermit: false } });
  const id2 = create(g, g.emp).result.id;
  g.d.dispatch('wo.assign', { woId: id2, assigneeId: g.emp.id }, g.admin);
  assert.equal(g.d.dispatch('wo.transition', { woId: id2, to: 'in_progress' }, g.emp).ok, true);
});

test('complete: reports gaps, then completes and restores equipment status', async () => {
  const f = await fixture();
  const id = create(f, f.emp, { markNotWorking: true }).result.id;
  f.d.dispatch('wo.assign', { woId: id, assigneeId: f.emp.id }, f.admin);
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) f.d.dispatch('wo.permit', { woId: id, item, done: true }, f.emp);
  f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp);
  const bad = f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: 'short' }, f.emp);
  assert.equal(bad.error, 'wo_incomplete');
  assert.deepEqual(bad.details, ['codes', 'findings', 'labour', 'note']);
  f.d.dispatch('wo.update', { woId: id, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn.' } }, f.emp);
  f.d.dispatch('wo.addLabour', { woId: id, userId: f.emp.id, hours: 2 }, f.emp);
  assert.deepEqual(completionGaps(f.repo, f.repo.get('workOrders', id), NOTE), []);
  const ok = f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE, restoreOperational: true }, f.emp);
  assert.equal(ok.ok, true);
  const wo = f.repo.get('workOrders', id);
  assert.equal(wo.status, 'completed');
  assert.equal(wo.completionNote, NOTE);
  assert.ok(wo.completedAt);
  assert.equal(H.currentEquipment(f.repo, f.inv.id).status, 'operational');
});

test('completed WO is locked except for comments', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  readyToComplete(f, id);
  f.d.dispatch('wo.transition', { woId: id, to: 'completed', completionNote: NOTE }, f.emp);
  assert.equal(f.d.dispatch('wo.update', { woId: id, changes: { findings: 'x' } }, f.emp).error, 'wo_locked');
  assert.equal(f.d.dispatch('wo.addLabour', { woId: id, userId: f.emp.id, hours: 1 }, f.emp).error, 'wo_locked');
  assert.equal(f.d.dispatch('wo.comment', { woId: id, text: 'Follow-up photo next visit' }, f.emp).ok, true);
  assert.equal(f.repo.get('workOrders', id).comments.length, 1);
});

test('hold needs reason; resume; cancel is admin-only with reason', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  readyToComplete(f, id);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'on_hold' }, f.emp).error, 'reason_required');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'on_hold', reason: 'Waiting for part' }, f.emp).ok, true);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'in_progress' }, f.emp).ok, true);
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'cancelled', reason: 'dup' }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('wo.transition', { woId: id, to: 'cancelled', reason: 'Duplicate' }, f.admin).ok, true);
  assert.equal(f.repo.get('workOrders', id).cancelReason, 'Duplicate');
});

test('issuing parts decreases stock, adds cost, flags low stock, blocks overdraw', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  const r = f.d.dispatch('wo.issuePart', { woId: id, partId: 'part_test_fan', qty: 1 }, f.emp);
  assert.equal(r.ok, true);
  assert.equal(partQty(f.repo, 'part_test_fan'), 2);
  assert.equal(r.result.lowStock, true);
  assert.ok(f.repo.all('notifications').some((n) => n.event === 'stock.low' && n.userId === 'usr_admin'));
  assert.equal(f.d.dispatch('wo.issuePart', { woId: id, partId: 'part_test_fan', qty: 5 }, f.emp).error, 'insufficient_stock');
  assert.equal(f.d.dispatch('wo.issuePart', { woId: id, partId: 'part_test_fan', qty: 0 }, f.emp).error, 'invalid_qty');
  f.d.dispatch('wo.addLabour', { woId: id, userId: f.emp.id, hours: 1.5 }, f.emp);
  f.d.dispatch('wo.addExternal', { woId: id, description: 'Crane rental', vendor: 'Kran DOO', amount: 9000 }, f.emp);
  assert.deepEqual(woCost(f.repo, id), { labour: 1800, part: 4500, external: 9000, replacement: 0, warranty_credit: 0, total: 15300 });
});

test('attachments: image data only, permission respected', async () => {
  const f = await fixture();
  const id = create(f, f.emp).result.id;
  assert.equal(f.d.dispatch('wo.attach', { woId: id, name: 'x.txt', dataUrl: 'data:text/plain;base64,AA==' }, f.emp).error, 'invalid_file');
  assert.equal(f.d.dispatch('wo.attach', { woId: id, name: 'p.jpg', dataUrl: 'data:image/jpeg;base64,AA==' }, f.emp).ok, true);
  const g = await fixture({ settings: { employeePerms: { woAttachments: false } } });
  const id2 = create(g, g.emp).result.id;
  assert.equal(g.d.dispatch('wo.attach', { woId: id2, name: 'p.jpg', dataUrl: 'data:image/jpeg;base64,AA==' }, g.emp).error, 'forbidden');
});
```

**File:** `js/domain/actions/workorders.js`

```js
import { ACTIVE, PERMIT_ITEMS, isActive, needsPermit, permitComplete, completionGaps, buildWorkOrder, suggestPriority } from '../workorders.js';
import { PRIORITIES, SLA_DAYS } from '../priority.js';
import { WARRANTY_REMEDIES } from '../taxonomy.js';
import { currentEquipment, currentPosition } from '../hierarchy.js';
import { partQty } from '../inventory.js';
import { addDays, isoDate } from '../../core/dates.js';

const IMAGE = /^data:image\/(png|jpeg|webp);base64,/;
const MAX_DATA_URL = 1_500_000;

export const admins = (repo) => repo.where('users', (u) => u.role === 'admin' && u.active);
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const link = (wo) => `#/work-orders/${wo.id}`;
const woAudit = (wo, key, params = {}) => ({
  entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
  summary: { key, params: { number: wo.number, ...params } },
});
const codeOk = (repo, kind, id) => { const c = repo.get('failureCodes', id); return !!c && c.kind === kind; };
function activeWo(ctx, woId) {
  const wo = ctx.repo.get('workOrders', woId);
  if (!wo) return 'not_found';
  if (!isActive(wo)) return 'wo_locked';
  return null;
}
function statusAudit(ctx, eq, wo, to) {
  const pos = ctx.repo.get('positions', wo.positionId);
  return {
    action: 'equipment.setStatus', entityType: 'equipment', entityId: eq.id, siteId: wo.siteId, positionId: wo.positionId,
    before: { status: eq.status }, after: { status: to }, reason: wo.number,
    summary: { key: 'audit.equipment.setStatus', params: { code: pos?.code || eq.serial, from: { t: `status.${eq.status}` }, to: { t: `status.${to}` } } },
  };
}
const photoDoc = (ctx, wo, ph) => ({
  id: ctx.newId('doc'), orgId: wo.orgId, ownerType: 'workOrder', ownerId: wo.id, kind: 'photo',
  name: String(ph.name || 'photo').slice(0, 120), dataUrl: ph.dataUrl, createdAt: ctx.now, createdBy: ctx.actor.id,
});
const validPhoto = (ph) => IMAGE.test(String(ph?.dataUrl)) && String(ph.dataUrl).length <= MAX_DATA_URL;

export const create = {
  cap: 'createWO',
  validate(ctx, p) {
    if (!ctx.repo.get('positions', p.positionId)) return 'not_found';
    if (!p.title || String(p.title).trim().length < 3) return 'title_required';
    if (p.priority) {
      if (!PRIORITIES.includes(p.priority)) return 'invalid_priority';
      const s = suggestPriority(ctx.repo, ctx.settings, p.positionId, ctx.now);
      if (p.priority !== s.priority && !String(p.priorityOverrideReason || '').trim()) return 'priority_reason_required';
    }
    if (p.problemCode && !codeOk(ctx.repo, 'problem', p.problemCode)) return 'invalid_code';
    if (p.assigneeId) {
      if (!ctx.can('assignWO')) return 'forbidden';
      const u = ctx.repo.get('users', p.assigneeId);
      if (!u || !u.active) return 'invalid_assignee';
    }
    if (p.photos?.length) {
      if (!ctx.can('woAttachments')) return 'forbidden';
      if (!p.photos.every(validPhoto)) return 'invalid_file';
    }
    if (p.markNotWorking && !currentEquipment(ctx.repo, p.positionId)) return 'no_equipment';
    return null;
  },
  apply(ctx, p) {
    const { wo, org } = buildWorkOrder(ctx, p);
    const writes = [{ collection: 'orgs', record: org }, { collection: 'workOrders', record: wo }];
    for (const ph of p.photos || []) writes.push({ collection: 'documents', record: photoDoc(ctx, wo, ph) });
    const extraAudits = [];
    if (p.markNotWorking) {
      const eq = currentEquipment(ctx.repo, p.positionId);
      if (eq.status !== 'not_working') {
        writes.push({ collection: 'equipment', record: stamp(ctx, { ...eq, status: 'not_working' }) });
        extraAudits.push(statusAudit(ctx, eq, wo, 'not_working'));
      }
    }
    const notify = admins(ctx.repo).map((u) => ({ userId: u.id, event: 'wo.created', title: { key: 'notify.woCreated', params: { number: wo.number } }, link: link(wo) }));
    if (wo.assigneeId) notify.push({ userId: wo.assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: link(wo) });
    return {
      writes, extraAudits, notify, ...woAudit(wo, 'audit.wo.create', { title: wo.title }),
      after: { status: wo.status, priority: wo.priority }, result: { id: wo.id, number: wo.number },
    };
  },
};

export const assign = {
  cap: 'assignWO',
  validate(ctx, { woId, assigneeId }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    const u = ctx.repo.get('users', assigneeId);
    if (!u || !u.active) return 'invalid_assignee';
    if (ctx.repo.get('workOrders', woId).assigneeId === assigneeId) return 'same_assignee';
    return null;
  },
  apply(ctx, { woId, assigneeId }) {
    const wo = ctx.repo.get('workOrders', woId);
    const next = stamp(ctx, { ...wo, assigneeId, status: wo.status === 'open' ? 'assigned' : wo.status, assignedAt: wo.assignedAt || ctx.now });
    return {
      writes: [{ collection: 'workOrders', record: next }],
      ...woAudit(wo, 'audit.wo.assign', { name: ctx.repo.get('users', assigneeId).name }),
      before: { assigneeId: wo.assigneeId, status: wo.status }, after: { assigneeId, status: next.status },
      notify: [{ userId: assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: link(wo) }],
    };
  },
};

const T = {
  in_progress: { from: ['assigned', 'on_hold'], cap: 'updateWO' },
  on_hold: { from: ['in_progress'], cap: 'updateWO', reason: true },
  completed: { from: ['in_progress'], cap: 'completeWO' },
  cancelled: { from: ACTIVE, cap: 'cancelWO', reason: true },
};

export const transition = {
  cap: 'updateWO',
  validate(ctx, { woId, to, reason, completionNote }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    const t = T[to];
    if (!t || !t.from.includes(wo.status)) return 'invalid_transition';
    if (!ctx.can(t.cap)) return 'forbidden';
    if (t.reason && !String(reason || '').trim()) return 'reason_required';
    if (to === 'in_progress') {
      if (!wo.assigneeId) return 'needs_assignee';
      if (wo.status === 'assigned' && needsPermit(wo, ctx.settings) && !permitComplete(wo)) return 'permit_incomplete';
    }
    if (to === 'completed') {
      const gaps = completionGaps(ctx.repo, wo, completionNote);
      if (gaps.length) return { code: 'wo_incomplete', details: gaps };
    }
    return null;
  },
  apply(ctx, { woId, to, reason, completionNote, restoreOperational }) {
    const { repo } = ctx;
    const wo = repo.get('workOrders', woId);
    const next = { ...wo, status: to };
    const writes = [], extraAudits = [], notify = [];
    const result = {};
    if (to === 'in_progress' && !wo.startedAt) next.startedAt = ctx.now;
    if (to === 'on_hold') next.holdReason = String(reason).trim();
    if (to === 'cancelled') next.cancelReason = String(reason).trim();
    if (to === 'completed') {
      next.completedAt = ctx.now;
      next.completionNote = String(completionNote).trim();
      const eq = wo.equipmentId && repo.get('equipment', wo.equipmentId);
      const stillThere = eq && currentPosition(repo, eq.id)?.id === wo.positionId;
      if (restoreOperational && stillThere && eq.status !== 'operational') {
        writes.push({ collection: 'equipment', record: stamp(ctx, { ...eq, status: 'operational' }) });
        extraAudits.push(statusAudit(ctx, eq, wo, 'operational'));
      }
      const hasClaim = repo.where('warrantyClaims', (c) => c.workOrderId === wo.id).length > 0;
      if (eq && eq.warrantyEnd >= ctx.today && WARRANTY_REMEDIES.includes(wo.remedyCode) && !hasClaim) result.warrantyEligible = true;
      const recipients = new Set([...admins(repo).map((u) => u.id), wo.reportedBy]);
      for (const userId of recipients) notify.push({ userId, event: 'wo.completed', title: { key: 'notify.woCompleted', params: { number: wo.number } }, link: link(wo) });
    }
    writes.unshift({ collection: 'workOrders', record: stamp(ctx, next) });
    return {
      writes, extraAudits, notify, result, ...woAudit(wo, `audit.wo.${to}`),
      before: { status: wo.status }, after: { status: to }, reason: reason ? String(reason).trim() : null,
    };
  },
};

const UPDATABLE = ['title', 'description', 'priority', 'priorityOverrideReason', 'problemCode', 'causeCode', 'remedyCode', 'findings'];
const CODE_FIELDS = [['problemCode', 'problem'], ['causeCode', 'cause'], ['remedyCode', 'remedy']];

export const update = {
  cap: 'updateWO',
  validate(ctx, { woId, changes = {} }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    const wo = ctx.repo.get('workOrders', woId);
    for (const k of Object.keys(changes)) if (!UPDATABLE.includes(k)) return 'invalid_field';
    if ('title' in changes && String(changes.title).trim().length < 3) return 'title_required';
    if ('priority' in changes) {
      if (!PRIORITIES.includes(changes.priority)) return 'invalid_priority';
      const reason = changes.priorityOverrideReason ?? wo.priorityOverrideReason ?? '';
      if (changes.priority !== wo.suggestedPriority && !String(reason).trim()) return 'priority_reason_required';
    }
    for (const [k, kind] of CODE_FIELDS) if (changes[k] && !codeOk(ctx.repo, kind, changes[k])) return 'invalid_code';
    return null;
  },
  apply(ctx, { woId, changes }) {
    const wo = ctx.repo.get('workOrders', woId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(changes)) {
      let val = typeof v === 'string' ? v.trim() : v;
      if (val === '' && k.endsWith('Code')) val = null;
      if ((wo[k] ?? '') !== (val ?? '')) { before[k] = wo[k] ?? null; after[k] = val; }
    }
    const next = { ...wo, ...after };
    if ('priority' in after) {
      next.dueDate = isoDate(addDays(wo.reportedAt, SLA_DAYS[after.priority]));
      if (after.priority === wo.suggestedPriority) next.priorityOverrideReason = null;
    }
    return {
      noop: Object.keys(after).length === 0,
      writes: [{ collection: 'workOrders', record: stamp(ctx, next) }],
      ...woAudit(wo, 'audit.wo.update', { fields: Object.keys(after).join(', ') }), before, after,
    };
  },
};

export const permit = {
  cap: 'updateWO',
  validate(ctx, { woId, item }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    return PERMIT_ITEMS.includes(item) ? null : 'invalid_field';
  },
  apply(ctx, { woId, item, done }) {
    const wo = ctx.repo.get('workOrders', woId);
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, permit: { ...wo.permit, [item]: !!done } }) }],
      ...woAudit(wo, 'audit.wo.permit', { item: { t: `permit.${item}` }, state: { t: done ? 'permit.done' : 'permit.undone' } }),
      after: { [item]: !!done },
    };
  },
};

export const comment = {
  cap: 'updateWO',
  validate(ctx, { woId, text }) {
    if (!ctx.repo.get('workOrders', woId)) return 'not_found';
    return String(text || '').trim() ? null : 'text_required';
  },
  apply(ctx, { woId, text }) {
    const wo = ctx.repo.get('workOrders', woId);
    const c = { id: ctx.newId('cmt'), at: ctx.now, userId: ctx.actor.id, text: String(text).trim() };
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, comments: [...(wo.comments || []), c] }) }],
      ...woAudit(wo, 'audit.wo.comment'), after: { text: c.text },
    };
  },
};

const costLine = (ctx, wo, fields) => ({
  id: ctx.newId('cost'), orgId: wo.orgId, workOrderId: wo.id, purchaseOrderId: null, warrantyClaimId: null,
  date: ctx.today, note: '', createdAt: ctx.now, createdBy: ctx.actor.id, ...fields,
});

export const addLabour = {
  cap: 'updateWO',
  validate(ctx, { woId, userId, hours }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    if (!ctx.repo.get('users', userId)) return 'invalid_assignee';
    const h = Number(hours);
    return h > 0 && h <= 24 ? null : 'invalid_hours';
  },
  apply(ctx, { woId, userId, hours, date, note }) {
    const wo = ctx.repo.get('workOrders', woId);
    const h = Math.round(Number(hours) * 4) / 4;
    const rate = ctx.settings.labourRate;
    const line = costLine(ctx, wo, { kind: 'labour', userId, hours: h, quantity: h, unitCost: rate, amount: Math.round(h * rate), date: date || ctx.today, note: String(note || '').trim() });
    return {
      writes: [{ collection: 'costLines', record: line }],
      ...woAudit(wo, 'audit.wo.labour', { hours: h, name: ctx.repo.get('users', userId).name }), after: { amount: line.amount },
    };
  },
};

export const addExternal = {
  cap: 'updateWO',
  validate(ctx, { woId, description, amount }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    if (!String(description || '').trim()) return 'description_required';
    return Number(amount) > 0 ? null : 'invalid_amount';
  },
  apply(ctx, { woId, description, vendor, amount }) {
    const wo = ctx.repo.get('workOrders', woId);
    const a = Math.round(Number(amount));
    const line = costLine(ctx, wo, { kind: 'external', quantity: 1, unitCost: a, amount: a, vendor: String(vendor || '').trim(), note: String(description).trim() });
    return { writes: [{ collection: 'costLines', record: line }], ...woAudit(wo, 'audit.wo.external', { amount: a }), after: { amount: a } };
  },
};

export const issuePart = {
  cap: 'updateWO',
  validate(ctx, { woId, partId, qty }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    const q = Number(qty);
    if (!Number.isInteger(q) || q <= 0) return 'invalid_qty';
    return q > partQty(ctx.repo, partId) ? 'insufficient_stock' : null;
  },
  apply(ctx, { woId, partId, qty }) {
    const { repo } = ctx;
    const wo = repo.get('workOrders', woId);
    const part = repo.get('parts', partId);
    const q = Number(qty);
    const qtyAfter = partQty(repo, partId) - q;
    const mv = { id: ctx.newId('mv'), orgId: wo.orgId, partId, kind: 'issue', qty: -q, unitCost: part.unitCost, workOrderId: wo.id, purchaseOrderId: null, reason: wo.number, at: ctx.now, createdAt: ctx.now, createdBy: ctx.actor.id };
    const line = costLine(ctx, wo, { kind: 'part', partId, quantity: q, unitCost: part.unitCost, amount: q * part.unitCost, note: part.name });
    const lowStock = qtyAfter <= part.minQty;
    return {
      writes: [{ collection: 'stockMovements', record: mv }, { collection: 'costLines', record: line }],
      ...woAudit(wo, 'audit.wo.part', { qty: q, part: part.name }), after: { qtyAfter },
      notify: lowStock ? admins(repo).map((u) => ({ userId: u.id, event: 'stock.low', title: { key: 'notify.lowStock', params: { part: part.name, qty: qtyAfter } }, link: null })) : [],
      result: { qtyAfter, lowStock },
    };
  },
};

export const attach = {
  cap: 'woAttachments',
  validate(ctx, { woId, dataUrl }) {
    if (!ctx.repo.get('workOrders', woId)) return 'not_found';
    if (!IMAGE.test(String(dataUrl))) return 'invalid_file';
    return String(dataUrl).length > MAX_DATA_URL ? 'file_too_large' : null;
  },
  apply(ctx, { woId, name, dataUrl }) {
    const wo = ctx.repo.get('workOrders', woId);
    const doc = photoDoc(ctx, wo, { name, dataUrl });
    return { writes: [{ collection: 'documents', record: doc }], ...woAudit(wo, 'audit.wo.attach', { name: doc.name }) };
  },
};
```

**File:** `js/domain/actions/index.js`

```js
import * as equipment from './equipment.js';
import * as position from './position.js';
import * as wo from './workorders.js';
import * as approvals from './approvals.js';
import * as warranty from './warranty.js';

export function registerCoreActions(d) {
  d.register('equipment.setStatus', equipment.setStatus);
  d.register('equipment.replace', equipment.replace);
  d.register('equipment.transfer', equipment.transfer);
  d.register('equipment.create', equipment.create);
  d.register('position.update', position.update);
  d.register('wo.create', wo.create);
  d.register('wo.assign', wo.assign);
  d.register('wo.transition', wo.transition);
  d.register('wo.update', wo.update);
  d.register('wo.permit', wo.permit);
  d.register('wo.comment', wo.comment);
  d.register('wo.addLabour', wo.addLabour);
  d.register('wo.addExternal', wo.addExternal);
  d.register('wo.issuePart', wo.issuePart);
  d.register('wo.attach', wo.attach);
  d.register('approval.request', approvals.request);
  d.register('approval.decide', approvals.decide);
  d.register('warranty.create', warranty.create);
  d.register('warranty.advance', warranty.advance);
}
```

`actions/index.js` imports modules from Part 2, so Task 4's tests run green only once Tasks 5–7 exist. Execute Parts 1 and 2, then run the full suite.

- [ ] Write the tests (FAIL) → implement Task 4 and Part 2 → `npm test` PASS.
- [ ] Commit: `feat(domain): work-order actions (create, assign, transitions, permit, codes, labour, parts, external, comments, attachments)`.
