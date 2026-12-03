# M3 Part 1 — Domain (Tasks 1–5)

### Task 1: Dates, settings and work-order changes

**Edit `js/core/dates.js`.** Add after `monthKey`:

```js
// Calendar months, clamped to the last day of the target month (Jan 31 + 1 month = Feb 28).
export function addMonths(d, n) {
  const x = new Date(d);
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return x;
}
```

**Edit `js/domain/settings.js`.** After `pmLeadDays: 7,` add `pmGraceDays: 7, // PM compliance: done within due date + grace`.

**Edit `js/domain/workorders.js`:**
- After `export const PERMIT_ITEMS` add `export const PERMIT_TYPES = ['corrective', 'preventive', 'inspection_followup'];`
- `needsPermit` becomes:
  ```js
  // Field work needs a permit; a WO can carry its own flag (from the PM template) that overrides the type default.
  export const needsPermit = (wo, settings) => !!settings.requirePermit && (wo.permitRequired ?? PERMIT_TYPES.includes(wo.type));
  ```
- `completionGaps` becomes:
  ```js
  export function completionGaps(repo, wo, note = wo.completionNote) {
    const gaps = [];
    if (wo.type === 'preventive') {
      if ((wo.tasks || []).some((x) => !x.done)) gaps.push('tasks');
    } else {
      if (!wo.problemCode || !wo.causeCode || !wo.remedyCode) gaps.push('codes');
      if (!String(wo.findings || '').trim()) gaps.push('findings');
    }
    if (!costLinesOf(repo, wo.id).some((c) => c.kind === 'labour')) gaps.push('labour');
    if (String(note || '').trim().length < MIN_NOTE) gaps.push('note');
    return gaps;
  }
  ```
- In `buildWorkOrder`:
  - Replace `const s = suggestPriority(repo, settings, p.positionId, now);` with:
    ```js
    const type = p.type || 'corrective';
    const s = type === 'preventive' ? { kwh: 0, value: 0, priority: 'low' } : suggestPriority(repo, settings, p.positionId, now);
    ```
  - In the WO literal, replace `type: p.type || 'corrective'` with `type`.
  - Replace the `dueDate:` line with `dueDate: p.dueDate || isoDate(addDays(now, SLA_DAYS[priority])),`.
  - Replace `pmOccurrenceId: p.pmOccurrenceId || null, inspectionId: p.inspectionId || null, comments: [],` with:
    ```js
    pmOccurrenceId: p.pmOccurrenceId || null, inspectionId: p.inspectionId || null, comments: [],
    tasks: p.tasks || [], permitRequired: p.permitRequired ?? null,
    ```

**Edit `js/domain/actions/workorders.js`:**
- Imports: add `import { isOccOpen } from '../pm.js';`.
- Export the image rules: `const IMAGE` → `export const IMAGE`, `const MAX_DATA_URL` → `export const MAX_DATA_URL`.
- In `transition.apply`, after the `if (to === 'completed') { … }` block and before `writes.unshift(...)`, add:
  ```js
  const occ = wo.pmOccurrenceId && repo.get('pmOccurrences', wo.pmOccurrenceId);
  if (occ && isOccOpen(occ) && (to === 'completed' || to === 'cancelled')) {
    writes.push({ collection: 'pmOccurrences', record: { ...occ, status: to === 'completed' ? 'done' : 'skipped', doneAt: to === 'completed' ? ctx.now : null,
      skipReason: to === 'cancelled' ? String(reason).trim() : null, updatedAt: ctx.now, updatedBy: ctx.actor.id } });
  }
  ```
- Add a `task` action after `permit`:
  ```js
  export const task = {
    cap: 'updateWO',
    validate(ctx, { woId, taskId }) {
      const e = activeWo(ctx, woId);
      if (e) return e;
      return (ctx.repo.get('workOrders', woId).tasks || []).some((x) => x.id === taskId) ? null : 'invalid_field';
    },
    apply(ctx, { woId, taskId, done }) {
      const wo = ctx.repo.get('workOrders', woId);
      const tk = wo.tasks.find((x) => x.id === taskId);
      return {
        writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, tasks: wo.tasks.map((x) => (x.id === taskId ? { ...x, done: !!done } : x)) }) }],
        ...woAudit(wo, 'audit.wo.task', { task: tk.text, state: { t: done ? 'permit.done' : 'permit.undone' } }), after: { [taskId]: !!done },
      };
    },
  };
  ```

**Edit `js/domain/actions/equipment.js`:** in `setStatus.apply` change the open-WO lookup to ignore preventive work:
```js
const openWo = repo.where('workOrders', (w) => w.positionId === pos.id && isActive(w) && w.type !== 'preventive')[0];
```

- [ ] Apply the edits and run `npm test`; the existing suites must stay green.

### Task 2: PM domain

**File:** `js/domain/pm.js`

```js
import { addDays, addMonths, isoDate } from '../core/dates.js';
import { buildWorkOrder } from './workorders.js';
import { siteOf } from './hierarchy.js';

export const OCC_STATUSES = ['upcoming', 'due', 'overdue', 'wo_created', 'done', 'skipped'];
export const OCC_OPEN = ['upcoming', 'due', 'overdue', 'wo_created'];
export const PM_TARGET_KINDS = ['site', 'block', 'inverter', 'string'];
export const INTERVALS = {
  weekly: { n: 1, unit: 'week' }, monthly: { n: 1, unit: 'month' }, quarterly: { n: 3, unit: 'month' },
  semiannual: { n: 6, unit: 'month' }, annual: { n: 12, unit: 'month' },
};
// Internal actor for the evaluator at boot; audit shows it as "System".
export const SYSTEM_ACTOR = (orgId) => ({ id: 'system', name: 'System', role: 'admin', active: true, orgId });

const D = (iso) => new Date(`${iso}T00:00:00Z`);
export const intervalKey = (iv) => Object.keys(INTERVALS).find((k) => INTERVALS[k].n === iv?.n && INTERVALS[k].unit === iv?.unit) || null;
export const isOccOpen = (o) => OCC_OPEN.includes(o.status);
export const isOccOverdue = (o, today) => isOccOpen(o) && o.dueDate < today;
export const taskList = (tpl) => tpl.tasks.map((text, i) => ({ id: `t${i + 1}`, text, done: false }));

// k-th due date, always computed from the anchor so month-end clamping never drifts.
export function dueAt(anchor, iv, k) {
  return isoDate(iv.unit === 'week' ? addDays(D(anchor), 7 * iv.n * k) : addMonths(D(anchor), iv.n * k));
}

// First due date strictly after `after`; the anchor itself when nothing came before it.
export function nextDueAfter(anchor, iv, after) {
  if (!after || after < anchor) return anchor;
  for (let k = 1; k < 10000; k++) {
    const d = dueAt(anchor, iv, k);
    if (d > after) return d;
  }
  throw new Error('interval too small');
}

// upcoming → due (within lead days) → overdue (after the due date).
export function dateStatus(dueDate, today, leadDays) {
  if (dueDate < today) return 'overdue';
  return isoDate(addDays(D(dueDate), -leadDays)) <= today ? 'due' : 'upcoming';
}
export const isOccDueSoon = (o, today, leadDays) => isOccOpen(o) && !isOccOverdue(o, today) && dateStatus(o.dueDate, today, leadDays) === 'due';

export const openOccurrence = (repo, scheduleId) => repo.where('pmOccurrences', (o) => o.scheduleId === scheduleId && isOccOpen(o))[0] || null;

// PM compliance (spec §6): occurrences due in [from, to] that are settled (done, skipped, or past due + grace)
// and how many of them were done by due + grace.
export function pmCompliance(repo, from, to, graceDays) {
  let due = 0, onTime = 0;
  for (const o of repo.all('pmOccurrences')) {
    if (o.dueDate < from || o.dueDate > to) continue;
    const deadline = isoDate(addDays(D(o.dueDate), graceDays));
    if (!(o.status === 'done' || o.status === 'skipped' || deadline < to)) continue;
    due++;
    if (o.status === 'done' && o.doneAt && o.doneAt.slice(0, 10) <= deadline) onTime++;
  }
  return { due, onTime, rate: due ? onTime / due : null };
}

export function preventiveWo(ctx, tpl, pos, occ) {
  return buildWorkOrder(ctx, {
    type: 'preventive', positionId: pos.id, title: tpl.name, description: '', dueDate: occ.dueDate,
    tasks: taskList(tpl), pmOccurrenceId: occ.id, permitRequired: tpl.requiresPermit,
  });
}

// Evaluator planner (spec §3.4). Pure: reads the repo and returns what to write for `today`.
// 1. Every active schedule of an active template without an open occurrence gets its next one.
// 2. Open occurrences without a WO move upcoming → due → overdue by date.
// 3. When an occurrence leaves `upcoming`, settings.pmRule applies once: create_wo | remind | none.
export function planPm(ctx, today) {
  const { repo, settings } = ctx;
  const at = today === ctx.today ? ctx.now : `${today}T06:00:00.000Z`;
  const c = { ...ctx, now: at, today };
  const writes = [], extraAudits = [], created = [], reminders = [];
  let changed = 0;
  const templates = new Map(repo.all('pmTemplates').map((x) => [x.id, x]));
  const open = new Map(), lastDue = new Map();
  for (const o of repo.all('pmOccurrences')) {
    if (isOccOpen(o)) open.set(o.scheduleId, o);
    if (!lastDue.has(o.scheduleId) || o.dueDate > lastDue.get(o.scheduleId)) lastDue.set(o.scheduleId, o.dueDate);
  }
  for (const s of repo.all('pmSchedules')) {
    const tpl = templates.get(s.templateId);
    const pos = repo.get('positions', s.positionId);
    if (!s.active || !tpl?.active || !pos || pos.decommissioned) continue;
    const prev = open.get(s.id);
    let occ = prev || {
      id: c.newId('pmo'), orgId: s.orgId, scheduleId: s.id, templateId: tpl.id, positionId: pos.id, siteId: siteOf(repo, pos.id)?.id ?? null,
      dueDate: nextDueAfter(s.anchorDate, tpl.interval, lastDue.get(s.id)), status: 'upcoming', workOrderId: null, doneAt: null, skipReason: null,
      createdAt: at, createdBy: c.actor.id, updatedAt: at, updatedBy: c.actor.id,
    };
    if (occ.status !== 'wo_created') {
      const st = dateStatus(occ.dueDate, today, settings.pmLeadDays);
      const entering = occ.status === 'upcoming' && st !== 'upcoming';
      if (st !== occ.status) occ = { ...occ, status: st, updatedAt: at, updatedBy: c.actor.id };
      if (entering && settings.pmRule === 'create_wo') {
        const { wo } = preventiveWo(c, tpl, pos, occ);
        occ = { ...occ, status: 'wo_created', workOrderId: wo.id };
        writes.push({ collection: 'workOrders', record: wo });
        created.push(wo);
        extraAudits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.pm.wo', params: { number: wo.number, template: tpl.name } } });
      }
      if (entering && settings.pmRule === 'remind') reminders.push(occ);
    }
    if (occ !== prev) { writes.push({ collection: 'pmOccurrences', record: occ }); changed++; }
  }
  if (created.length) writes.push({ collection: 'orgs', record: c.org });
  return { writes, extraAudits, created, reminders, changed };
}
```

- [ ] Run `node -e "import('./js/domain/pm.js')"` to confirm the module loads with no circular-import error.

### Task 3: PM actions

**File:** `js/domain/actions/pm.js`

```js
import { INTERVALS, PM_TARGET_KINDS, planPm, isOccOpen, openOccurrence, preventiveWo } from '../pm.js';
import { siteOf } from '../hierarchy.js';
import { admins } from './workorders.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TPL_FIELDS = ['name', 'targetKind', 'interval', 'tasks', 'estHours', 'requiresPermit', 'active'];
const PM_LINK = '#/maintenance?filter=due';

function validateTpl(f) {
  if ('name' in f && String(f.name || '').trim().length < 3) return 'name_required';
  if ('targetKind' in f && !PM_TARGET_KINDS.includes(f.targetKind)) return 'invalid_kind';
  if ('interval' in f && !Object.values(INTERVALS).some((iv) => iv.n === Number(f.interval?.n) && iv.unit === f.interval?.unit)) return 'invalid_interval';
  if ('tasks' in f && (!Array.isArray(f.tasks) || !f.tasks.some((x) => String(x).trim()))) return 'tasks_required';
  if ('estHours' in f && !(Number(f.estHours) > 0 && Number(f.estHours) <= 200)) return 'invalid_hours';
  return null;
}
function normTpl(f) {
  const out = {};
  for (const k of TPL_FIELDS) if (k in f) out[k] = f[k];
  if ('name' in out) out.name = String(out.name).trim();
  if ('tasks' in out) out.tasks = out.tasks.map((x) => String(x).trim()).filter(Boolean);
  if ('estHours' in out) out.estHours = Number(out.estHours);
  if ('requiresPermit' in out) out.requiresPermit = !!out.requiresPermit;
  if ('active' in out) out.active = !!out.active;
  if ('interval' in out) out.interval = { n: Number(out.interval.n), unit: out.interval.unit };
  return out;
}
const tplAudit = (t, key, params = {}) => ({ entityType: 'pmTemplate', entityId: t.id, summary: { key, params: { template: t.name, ...params } } });
const occLabel = (ctx, occ) => ({ template: ctx.repo.get('pmTemplates', occ.templateId)?.name || '', code: ctx.repo.get('positions', occ.positionId)?.code || '', date: occ.dueDate });
const occAudit = (ctx, occ, key) => ({ entityType: 'pmOccurrence', entityId: occ.id, siteId: occ.siteId, positionId: occ.positionId, summary: { key, params: occLabel(ctx, occ) } });
const skipOpen = (ctx, occs) => occs.filter((o) => isOccOpen(o) && !o.workOrderId)
  .map((o) => ({ collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'skipped', skipReason: null }) }));

export const templateCreate = {
  cap: 'configure',
  validate(ctx, p) {
    if (!('name' in p)) return 'name_required';
    if (!('targetKind' in p)) return 'invalid_kind';
    if (!('interval' in p)) return 'invalid_interval';
    if (!('tasks' in p)) return 'tasks_required';
    if (!('estHours' in p)) return 'invalid_hours';
    return validateTpl(p);
  },
  apply(ctx, p) {
    const t = { id: ctx.newId('pmt'), requiresPermit: true, active: true, ...normTpl(p), ...meta(ctx) };
    return { writes: [{ collection: 'pmTemplates', record: t }], ...tplAudit(t, 'audit.pmTemplate.create'), after: normTpl(p), result: { id: t.id } };
  },
};

export const templateUpdate = {
  cap: 'configure',
  validate(ctx, { templateId, changes = {} }) {
    const t = ctx.repo.get('pmTemplates', templateId);
    if (!t) return 'not_found';
    for (const k of Object.keys(changes)) if (!TPL_FIELDS.includes(k)) return 'invalid_field';
    if ('targetKind' in changes && changes.targetKind !== t.targetKind && ctx.repo.where('pmSchedules', (s) => s.templateId === t.id).length) return 'template_in_use';
    return validateTpl(changes);
  },
  apply(ctx, { templateId, changes }) {
    const t = ctx.repo.get('pmTemplates', templateId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(normTpl(changes))) {
      if (JSON.stringify(t[k]) !== JSON.stringify(v)) { before[k] = t[k]; after[k] = v; }
    }
    const writes = [{ collection: 'pmTemplates', record: stamp(ctx, { ...t, ...after }) }];
    if (after.active === false) writes.push(...skipOpen(ctx, ctx.repo.where('pmOccurrences', (o) => o.templateId === t.id)));
    return {
      noop: Object.keys(after).length === 0, writes, before, after,
      ...tplAudit(t, 'audit.pmTemplate.update', { fields: Object.keys(after).join(', ') }),
    };
  },
};

export const apply = {
  cap: 'configure',
  validate(ctx, { templateId, positionIds, anchorDate }) {
    const tpl = ctx.repo.get('pmTemplates', templateId);
    if (!tpl) return 'not_found';
    if (!tpl.active) return 'template_inactive';
    if (!Array.isArray(positionIds) || !positionIds.length) return 'nothing_selected';
    if (!DATE.test(String(anchorDate || ''))) return 'invalid_date';
    for (const id of positionIds) {
      const p = ctx.repo.get('positions', id);
      if (!p || p.decommissioned) return 'not_found';
      if (p.kind !== tpl.targetKind) return 'kind_mismatch';
    }
    const existing = new Set(ctx.repo.where('pmSchedules', (s) => s.templateId === tpl.id && s.active).map((s) => s.positionId));
    return positionIds.every((id) => existing.has(id)) ? 'already_scheduled' : null;
  },
  apply(ctx, { templateId, positionIds, anchorDate }) {
    const { repo } = ctx;
    const tpl = repo.get('pmTemplates', templateId);
    const existing = new Set(repo.where('pmSchedules', (s) => s.templateId === tpl.id && s.active).map((s) => s.positionId));
    const ids = [...new Set(positionIds)].filter((id) => !existing.has(id));
    const writes = ids.map((positionId) => ({ collection: 'pmSchedules', record: {
      id: ctx.newId('pms'), templateId, positionId, siteId: siteOf(repo, positionId)?.id ?? null, anchorDate, active: true, ...meta(ctx),
    } }));
    return {
      writes, ...tplAudit(tpl, 'audit.pm.apply', { count: ids.length }), after: { anchorDate, positions: ids.length },
      result: { created: ids.length, skipped: positionIds.length - ids.length },
    };
  },
};

export const scheduleSet = {
  cap: 'configure',
  validate(ctx, { scheduleId, active }) {
    const s = ctx.repo.get('pmSchedules', scheduleId);
    if (!s) return 'not_found';
    return s.active === !!active ? 'no_change' : null;
  },
  apply(ctx, { scheduleId, active }) {
    const { repo } = ctx;
    const s = repo.get('pmSchedules', scheduleId);
    const writes = [{ collection: 'pmSchedules', record: stamp(ctx, { ...s, active: !!active }) }];
    if (!active) writes.push(...skipOpen(ctx, repo.where('pmOccurrences', (o) => o.scheduleId === s.id)));
    return {
      writes, entityType: 'pmSchedule', entityId: s.id, siteId: s.siteId, positionId: s.positionId, before: { active: s.active }, after: { active: !!active },
      summary: { key: 'audit.pm.schedule', params: { template: repo.get('pmTemplates', s.templateId)?.name || '', code: repo.get('positions', s.positionId)?.code || '', state: { t: active ? 'pm.active' : 'pm.inactive' } } },
    };
  },
};

function openWithoutWo(ctx, occurrenceId) {
  const o = ctx.repo.get('pmOccurrences', occurrenceId);
  if (!o) return 'not_found';
  if (!isOccOpen(o)) return 'occurrence_closed';
  return o.workOrderId ? 'occurrence_has_wo' : null;
}

export const skip = {
  cap: 'configure',
  validate(ctx, { occurrenceId, reason }) {
    const e = openWithoutWo(ctx, occurrenceId);
    if (e) return e;
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { occurrenceId, reason }) {
    const o = ctx.repo.get('pmOccurrences', occurrenceId);
    return {
      writes: [{ collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'skipped', skipReason: String(reason).trim() }) }],
      ...occAudit(ctx, o, 'audit.pm.skip'), before: { status: o.status }, after: { status: 'skipped' }, reason: String(reason).trim(),
    };
  },
};

export const createWo = {
  cap: 'createWO',
  validate(ctx, { occurrenceId }) {
    const e = openWithoutWo(ctx, occurrenceId);
    if (e) return e;
    const o = ctx.repo.get('pmOccurrences', occurrenceId);
    return ctx.repo.get('pmTemplates', o.templateId) && ctx.repo.get('positions', o.positionId) ? null : 'not_found';
  },
  apply(ctx, { occurrenceId }) {
    const { repo } = ctx;
    const o = repo.get('pmOccurrences', occurrenceId);
    const tpl = repo.get('pmTemplates', o.templateId);
    const { wo, org } = preventiveWo(ctx, tpl, repo.get('positions', o.positionId), o);
    return {
      writes: [{ collection: 'orgs', record: org }, { collection: 'workOrders', record: wo },
        { collection: 'pmOccurrences', record: stamp(ctx, { ...o, status: 'wo_created', workOrderId: wo.id }) }],
      entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId,
      summary: { key: 'audit.pm.wo', params: { number: wo.number, template: tpl.name } }, after: { status: wo.status },
      result: { id: wo.id, number: wo.number },
    };
  },
};

export const evaluate = {
  cap: 'view',
  apply(ctx) {
    const plan = planPm(ctx, ctx.today);
    const result = { created: plan.created.length, changed: plan.changed, reminders: plan.reminders.length };
    if (!plan.writes.length) return { noop: true, result };
    const notify = [];
    for (const u of admins(ctx.repo)) {
      if (plan.created.length) notify.push({ userId: u.id, event: 'pm.woCreated', title: { key: 'notify.pmWos', params: { count: plan.created.length } }, link: PM_LINK });
      if (plan.reminders.length) notify.push({ userId: u.id, event: 'pm.due', title: { key: 'notify.pmDue', params: { count: plan.reminders.length } }, link: PM_LINK });
    }
    return {
      writes: plan.writes, extraAudits: plan.extraAudits, notify, result, entityType: 'org', entityId: ctx.org.id,
      summary: { key: 'audit.pm.evaluate', params: { occ: plan.changed, wos: plan.created.length } },
    };
  },
};

// Simulated "today" for demos: moves forward only; null returns to the real date.
export const simSetDate = {
  cap: 'configure',
  validate(ctx, { date }) {
    const cur = ctx.repo.get('meta', 'simToday')?.value || null;
    if (!date) return cur ? null : 'no_change';
    if (!DATE.test(String(date))) return 'invalid_date';
    if (date === cur) return 'no_change';
    return date < ctx.today ? 'date_in_past' : null;
  },
  apply(ctx, { date }) {
    const cur = ctx.repo.get('meta', 'simToday')?.value || null;
    return {
      writes: [{ collection: 'meta', record: { id: 'simToday', value: date || null } }],
      entityType: 'org', entityId: ctx.org.id, before: { simToday: cur }, after: { simToday: date || null },
      summary: date ? { key: 'audit.sim.set', params: { date } } : { key: 'audit.sim.clear', params: {} },
    };
  },
};
```

### Task 4: Inspection domain and actions

**File:** `js/domain/inspections.js`

```js
export const INS_STATUSES = ['assigned', 'in_progress', 'submitted', 'reviewed'];
export const INS_OPEN = ['assigned', 'in_progress'];
export const RESULTS = ['pass', 'fail', 'na'];
export const INS_TARGET_KINDS = ['site', 'block', 'inverter', 'string'];

const ans = (ins, item) => ins.answers?.[item.id] || {};
export const failedItems = (ins) => ins.items.filter((i) => ans(ins, i).result === 'fail');
export const isInsOverdue = (ins, today) => INS_OPEN.includes(ins.status) && ins.dueDate < today;

export function inspectionGaps(ins) {
  const gaps = [];
  if (ins.items.some((i) => !ans(ins, i).result)) gaps.push('unanswered');
  if (failedItems(ins).some((i) => !String(ans(ins, i).comment || '').trim())) gaps.push('fail_comment');
  return gaps;
}

export function inspectionSummary(ins) {
  const s = { pass: 0, fail: 0, na: 0, answered: 0, total: ins.items.length };
  for (const i of ins.items) { const r = ans(ins, i).result; if (r) { s[r]++; s.answered++; } }
  return s;
}
```

**File:** `js/domain/actions/inspections.js`

```js
import { INS_OPEN, INS_TARGET_KINDS, RESULTS, inspectionGaps, failedItems } from '../inspections.js';
import { buildWorkOrder } from '../workorders.js';
import { siteOf } from '../hierarchy.js';
import { admins, IMAGE, MAX_DATA_URL } from './workorders.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const link = (ins) => `#/inspections/${ins.id}`;
const insAudit = (ins, key, params = {}) => ({ entityType: 'inspection', entityId: ins.id, siteId: ins.siteId, positionId: ins.positionId, summary: { key, params: { number: ins.number, ...params } } });
const tplAudit = (t, key, params = {}) => ({ entityType: 'inspectionTemplate', entityId: t.id, summary: { key, params: { template: t.name, ...params } } });
const problemOk = (repo, id) => { const c = repo.get('failureCodes', id); return !!c && c.kind === 'problem'; };
const isMine = (ctx, ins) => ctx.actor.role === 'admin' || ins.assigneeId === ctx.actor.id;

// ---------- Templates ----------
export const templateCreate = {
  cap: 'configure',
  validate(ctx, { name, targetKind }) {
    if (String(name || '').trim().length < 3) return 'name_required';
    return INS_TARGET_KINDS.includes(targetKind) ? null : 'invalid_kind';
  },
  apply(ctx, { name, targetKind }) {
    const t = { id: ctx.newId('ist'), name: String(name).trim(), targetKind, items: [], active: true, ...meta(ctx) };
    return { writes: [{ collection: 'inspectionTemplates', record: t }], ...tplAudit(t, 'audit.insTemplate.create'), after: { name: t.name, targetKind }, result: { id: t.id } };
  },
};

export const templateUpdate = {
  cap: 'configure',
  validate(ctx, { templateId, changes = {} }) {
    if (!ctx.repo.get('inspectionTemplates', templateId)) return 'not_found';
    for (const k of Object.keys(changes)) if (!['name', 'targetKind', 'active'].includes(k)) return 'invalid_field';
    if ('name' in changes && String(changes.name || '').trim().length < 3) return 'name_required';
    if ('targetKind' in changes && !INS_TARGET_KINDS.includes(changes.targetKind)) return 'invalid_kind';
    return null;
  },
  apply(ctx, { templateId, changes }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const before = {}, after = {};
    for (const [k, v0] of Object.entries(changes)) {
      const v = k === 'active' ? !!v0 : String(v0).trim();
      if (t[k] !== v) { before[k] = t[k]; after[k] = v; }
    }
    return {
      noop: Object.keys(after).length === 0, writes: [{ collection: 'inspectionTemplates', record: stamp(ctx, { ...t, ...after }) }],
      before, after, ...tplAudit(t, 'audit.insTemplate.update', { fields: Object.keys(after).join(', ') }),
    };
  },
};

export const addItem = {
  cap: 'configure',
  validate(ctx, { templateId, text, failProblemCode }) {
    if (!ctx.repo.get('inspectionTemplates', templateId)) return 'not_found';
    if (String(text || '').trim().length < 3) return 'text_required';
    return failProblemCode && !problemOk(ctx.repo, failProblemCode) ? 'invalid_code' : null;
  },
  apply(ctx, { templateId, text, ref, failProblemCode }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const item = { id: ctx.newId('iti'), text: String(text).trim(), ref: String(ref || '').trim(), failProblemCode: failProblemCode || null };
    return {
      writes: [{ collection: 'inspectionTemplates', record: stamp(ctx, { ...t, items: [...t.items, item] }) }],
      ...tplAudit(t, 'audit.insTemplate.addItem', { text: item.text }), after: item, result: { id: item.id },
    };
  },
};

export const removeItem = {
  cap: 'configure',
  validate(ctx, { templateId, itemId }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    return t && t.items.some((i) => i.id === itemId) ? null : 'not_found';
  },
  apply(ctx, { templateId, itemId }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const item = t.items.find((i) => i.id === itemId);
    return {
      writes: [{ collection: 'inspectionTemplates', record: stamp(ctx, { ...t, items: t.items.filter((i) => i.id !== itemId) }) }],
      ...tplAudit(t, 'audit.insTemplate.removeItem', { text: item.text }), before: item,
    };
  },
};

// ---------- Inspections ----------
function insOpen(ctx, inspectionId) {
  const ins = ctx.repo.get('inspections', inspectionId);
  if (!ins) return 'not_found';
  if (!INS_OPEN.includes(ins.status)) return 'inspection_locked';
  return isMine(ctx, ins) ? null : 'not_assignee';
}

// One follow-up WO per failed item, prefilled with the item's problem code. Mutates ctx.org (counter) like buildWorkOrder.
function followUps(ctx, ins, items) {
  const writes = [], audits = [], links = [];
  for (const item of items) {
    const { wo } = buildWorkOrder(ctx, {
      type: 'inspection_followup', positionId: ins.positionId, title: item.text,
      description: String(ins.answers[item.id]?.comment || ''), problemCode: item.failProblemCode, inspectionId: ins.id,
    });
    writes.push({ collection: 'workOrders', record: wo });
    links.push({ itemId: item.id, woId: wo.id });
    audits.push({ action: 'wo.create', entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.ins.followUp', params: { number: wo.number, ins: ins.number } } });
  }
  if (links.length) writes.push({ collection: 'orgs', record: ctx.org });
  return { writes, audits, links };
}

export const create = {
  cap: 'assignWO',
  validate(ctx, { templateId, positionId, assigneeId, dueDate }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    if (!t) return 'not_found';
    if (!t.active) return 'template_inactive';
    if (!t.items.length) return 'template_empty';
    const p = ctx.repo.get('positions', positionId);
    if (!p || p.decommissioned) return 'not_found';
    if (p.kind !== t.targetKind) return 'kind_mismatch';
    const u = ctx.repo.get('users', assigneeId);
    if (!u || !u.active) return 'invalid_assignee';
    return DATE.test(String(dueDate || '')) ? null : 'invalid_date';
  },
  apply(ctx, { templateId, positionId, assigneeId, dueDate }) {
    const t = ctx.repo.get('inspectionTemplates', templateId);
    const n = (ctx.org.counters?.ins || 0) + 1;
    const org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), ins: n } };
    const ins = {
      id: ctx.newId('isp'), number: `INS-${String(n).padStart(4, '0')}`, templateId, templateName: t.name, positionId,
      siteId: siteOf(ctx.repo, positionId)?.id ?? null, assigneeId, dueDate, status: 'assigned', items: t.items.map((i) => ({ ...i })),
      answers: {}, proposals: [], dismissed: [], followUps: [], startedAt: null, submittedAt: null, submittedBy: null,
      reviewedAt: null, reviewedBy: null, reviewNote: '', ...meta(ctx),
    };
    return {
      writes: [{ collection: 'orgs', record: org }, { collection: 'inspections', record: ins }],
      ...insAudit(ins, 'audit.ins.create', { template: t.name }), after: { status: 'assigned', assigneeId },
      notify: [{ userId: assigneeId, event: 'inspection.assigned', title: { key: 'notify.insAssigned', params: { number: ins.number } }, link: link(ins) }],
      result: { id: ins.id, number: ins.number },
    };
  },
};

export const answer = {
  cap: 'updateWO',
  validate(ctx, { inspectionId, itemId, result }) {
    const e = insOpen(ctx, inspectionId);
    if (e) return e;
    if (!ctx.repo.get('inspections', inspectionId).items.some((i) => i.id === itemId)) return 'invalid_field';
    return result && !RESULTS.includes(result) ? 'invalid_result' : null;
  },
  apply(ctx, { inspectionId, itemId, result, comment }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const prev = ins.answers[itemId] || {};
    const a = {
      result: result === undefined ? prev.result || null : result || null,
      comment: comment === undefined ? prev.comment || '' : String(comment).trim(), at: ctx.now, by: ctx.actor.id,
    };
    const next = { ...ins, answers: { ...ins.answers, [itemId]: a } };
    if (ins.status === 'assigned') Object.assign(next, { status: 'in_progress', startedAt: ctx.now });
    const item = ins.items.find((i) => i.id === itemId);
    return {
      noop: prev.result === a.result && (prev.comment || '') === a.comment,
      writes: [{ collection: 'inspections', record: stamp(ctx, next) }],
      ...insAudit(ins, 'audit.ins.answer', { item: item.text, result: { t: a.result ? `ins.results.${a.result}` : 'ins.results.none' } }),
      before: { result: prev.result || null }, after: { result: a.result },
    };
  },
};

export const submit = {
  cap: 'updateWO',
  validate(ctx, { inspectionId }) {
    const e = insOpen(ctx, inspectionId);
    if (e) return e;
    const gaps = inspectionGaps(ctx.repo.get('inspections', inspectionId));
    return gaps.length ? { code: 'inspection_incomplete', details: gaps } : null;
  },
  apply(ctx, { inspectionId }) {
    const { repo, settings } = ctx;
    const ins = repo.get('inspections', inspectionId);
    const failed = failedItems(ins);
    const next = { ...ins, status: 'submitted', submittedAt: ctx.now, submittedBy: ctx.actor.id, startedAt: ins.startedAt || ctx.now };
    const writes = [], extraAudits = [];
    let created = 0;
    if (failed.length && settings.failedInspectionRule === 'auto_wo') {
      const r = followUps(ctx, ins, failed);
      writes.push(...r.writes);
      extraAudits.push(...r.audits);
      next.followUps = [...ins.followUps, ...r.links];
      created = r.links.length;
    }
    if (failed.length && settings.failedInspectionRule === 'propose_wo') next.proposals = failed.map((i) => i.id);
    writes.unshift({ collection: 'inspections', record: stamp(ctx, next) });
    const notify = admins(repo).map((u) => ({
      userId: u.id, event: 'inspection.submitted', link: link(ins),
      title: { key: failed.length ? 'notify.insFailed' : 'notify.insSubmitted', params: { number: ins.number, count: failed.length } },
    }));
    return {
      writes, extraAudits, notify, ...insAudit(ins, 'audit.ins.submit', { failed: failed.length }),
      before: { status: ins.status }, after: { status: 'submitted', failed: failed.length },
      result: { failed: failed.length, created, proposed: next.proposals.length },
    };
  },
};

export const createWos = {
  cap: 'createWO',
  validate(ctx, { inspectionId, itemIds }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    if (!ins) return 'not_found';
    if (ins.status !== 'submitted') return 'invalid_transition';
    if (!Array.isArray(itemIds) || !itemIds.length) return 'nothing_selected';
    return itemIds.every((id) => ins.proposals.includes(id)) ? null : 'invalid_field';
  },
  apply(ctx, { inspectionId, itemIds }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const r = followUps(ctx, ins, ins.items.filter((i) => itemIds.includes(i.id)));
    const next = { ...ins, proposals: ins.proposals.filter((id) => !itemIds.includes(id)), followUps: [...ins.followUps, ...r.links] };
    return {
      writes: [{ collection: 'inspections', record: stamp(ctx, next) }, ...r.writes], extraAudits: r.audits,
      ...insAudit(ins, 'audit.ins.createWos', { count: r.links.length }), after: { followUps: r.links.length },
      result: { ids: r.links.map((l) => l.woId) },
    };
  },
};

export const review = {
  cap: 'assignWO',
  validate(ctx, { inspectionId }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    if (!ins) return 'not_found';
    return ins.status === 'submitted' ? null : 'invalid_transition';
  },
  apply(ctx, { inspectionId, note }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const next = { ...ins, status: 'reviewed', reviewedAt: ctx.now, reviewedBy: ctx.actor.id, reviewNote: String(note || '').trim(), dismissed: [...ins.dismissed, ...ins.proposals], proposals: [] };
    return {
      writes: [{ collection: 'inspections', record: stamp(ctx, next) }], ...insAudit(ins, 'audit.ins.review'),
      before: { status: 'submitted' }, after: { status: 'reviewed', dismissed: ins.proposals.length }, reason: next.reviewNote || null,
      notify: ins.submittedBy ? [{ userId: ins.submittedBy, event: 'inspection.reviewed', title: { key: 'notify.insReviewed', params: { number: ins.number } }, link: link(ins) }] : [],
    };
  },
};

export const attach = {
  cap: 'uploadInspectionReports',
  validate(ctx, { inspectionId, dataUrl }) {
    if (!ctx.repo.get('inspections', inspectionId)) return 'not_found';
    if (!IMAGE.test(String(dataUrl))) return 'invalid_file';
    return String(dataUrl).length > MAX_DATA_URL ? 'file_too_large' : null;
  },
  apply(ctx, { inspectionId, name, dataUrl }) {
    const ins = ctx.repo.get('inspections', inspectionId);
    const doc = { id: ctx.newId('doc'), orgId: ins.orgId, ownerType: 'inspection', ownerId: ins.id, kind: 'photo', name: String(name || 'photo').slice(0, 120), dataUrl, createdAt: ctx.now, createdBy: ctx.actor.id };
    return { writes: [{ collection: 'documents', record: doc }], ...insAudit(ins, 'audit.ins.attach', { name: doc.name }) };
  },
};
```

**Edit `js/domain/actions/index.js`.** Import `* as pm from './pm.js'` and `* as ins from './inspections.js'`, then register:

```js
  d.register('wo.task', wo.task);
  d.register('pmTemplate.create', pm.templateCreate);
  d.register('pmTemplate.update', pm.templateUpdate);
  d.register('pm.apply', pm.apply);
  d.register('pm.scheduleSet', pm.scheduleSet);
  d.register('pm.skip', pm.skip);
  d.register('pm.createWo', pm.createWo);
  d.register('pm.evaluate', pm.evaluate);
  d.register('sim.setDate', pm.simSetDate);
  d.register('insTemplate.create', ins.templateCreate);
  d.register('insTemplate.update', ins.templateUpdate);
  d.register('insTemplate.addItem', ins.addItem);
  d.register('insTemplate.removeItem', ins.removeItem);
  d.register('inspection.create', ins.create);
  d.register('inspection.answer', ins.answer);
  d.register('inspection.submit', ins.submit);
  d.register('inspection.createWos', ins.createWos);
  d.register('inspection.review', ins.review);
  d.register('inspection.attach', ins.attach);
```

### Task 5: Unit tests

**Edit `tests/domain/fixture.js`.** The clock honours the simulated date: `createClock(() => repo.get('meta', 'simToday')?.value || today)`.

**Edit `tests/domain/i18n.test.js`.** Add `'js/domain/actions/pm.js'` and `'js/domain/actions/inspections.js'` to the scanned files.

**File:** `tests/domain/pm.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, addDays, isoDate } from '../../js/core/dates.js';
import { dueAt, nextDueAfter, dateStatus, pmCompliance, INTERVALS, isOccOpen, SYSTEM_ACTOR } from '../../js/domain/pm.js';
import { completionGaps, needsPermit, PERMIT_ITEMS, ACTIVE } from '../../js/domain/workorders.js';
import { createRepo } from '../../js/store/repo.js';
import * as H from '../../js/domain/hierarchy.js';
import { fixture } from './fixture.js';

const SYS = (f) => SYSTEM_ACTOR(f.admin.orgId);
const earliestUpcoming = (f) => f.repo.all('pmOccurrences').filter((o) => o.status === 'upcoming').sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

test('addMonths clamps to month end; dueAt never drifts', () => {
  assert.equal(isoDate(addMonths(new Date('2026-01-31T00:00:00Z'), 1)), '2026-02-28');
  assert.equal(dueAt('2026-01-31', INTERVALS.monthly, 1), '2026-02-28');
  assert.equal(dueAt('2026-01-31', INTERVALS.monthly, 2), '2026-03-31');
  assert.equal(dueAt('2026-01-05', INTERVALS.weekly, 2), '2026-01-19');
});

test('nextDueAfter: anchor first, then strictly after the last due date', () => {
  const q = INTERVALS.quarterly;
  assert.equal(nextDueAfter('2026-01-10', q, null), '2026-01-10');
  assert.equal(nextDueAfter('2026-01-10', q, '2026-01-10'), '2026-04-10');
  assert.equal(nextDueAfter('2026-01-10', q, '2026-05-01'), '2026-07-10');
});

test('dateStatus uses lead days', () => {
  assert.equal(dateStatus('2026-12-20', '2026-12-03', 7), 'upcoming');
  assert.equal(dateStatus('2026-12-10', '2026-12-03', 7), 'due');
  assert.equal(dateStatus('2026-12-03', '2026-12-03', 7), 'due');
  assert.equal(dateStatus('2026-12-02', '2026-12-03', 7), 'overdue');
});

test('pmCompliance counts settled occurrences and on-time completions', () => {
  const repo = createRepo();
  const o = (id, dueDate, status, doneAt = null) => repo.put('pmOccurrences', { id, dueDate, status, doneAt });
  o('a', '2026-10-01', 'done', '2026-10-05T10:00:00Z');
  o('b', '2026-10-01', 'done', '2026-10-20T10:00:00Z');
  o('c', '2026-10-01', 'skipped');
  o('d', '2026-11-30', 'wo_created');
  o('e', '2026-11-01', 'wo_created');
  assert.deepEqual(pmCompliance(repo, '2026-01-01', '2026-12-03', 7), { due: 4, onTime: 1, rate: 0.25 });
});

test('preventive completion needs ticked tasks instead of codes; permit follows the template flag', () => {
  const wo = { id: 'x', type: 'preventive', tasks: [{ id: 't1', text: 'a', done: true }, { id: 't2', text: 'b', done: false }], completionNote: 'x'.repeat(40) };
  const repo = { where: () => [{ kind: 'labour' }] };
  assert.deepEqual(completionGaps(repo, wo), ['tasks']);
  const s = { requirePermit: true };
  assert.equal(needsPermit({ type: 'preventive', permitRequired: false }, s), false);
  assert.equal(needsPermit({ type: 'preventive', permitRequired: null }, s), true);
  assert.equal(needsPermit({ type: 'inspection_followup' }, s), true);
  assert.equal(needsPermit({ type: 'warranty' }, s), false);
  assert.equal(needsPermit({ type: 'corrective' }, { requirePermit: false }), false);
});

test('evaluator is a no-op on the seed', async () => {
  const f = await fixture();
  const r = f.d.dispatch('pm.evaluate', {}, SYS(f));
  assert.equal(r.ok, true);
  assert.equal(r.noop, true);
});

test('scenario 9: advancing the simulated date makes PM due and creates preventive WOs', async () => {
  const f = await fixture();
  const next = earliestUpcoming(f);
  const target = isoDate(addDays(new Date(`${next.dueDate}T00:00:00Z`), -7));
  const before = f.repo.count('workOrders');
  assert.equal(f.d.dispatch('sim.setDate', { date: target }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('sim.setDate', { date: target }, f.admin).ok, true);
  assert.equal(f.d.dispatch('sim.setDate', { date: '2026-12-01' }, f.admin).error, 'date_in_past');
  const r = f.d.dispatch('pm.evaluate', {}, SYS(f));
  assert.ok(r.result.created >= 1);
  const occ = f.repo.get('pmOccurrences', next.id);
  assert.equal(occ.status, 'wo_created');
  const wo = f.repo.get('workOrders', occ.workOrderId);
  assert.equal(wo.type, 'preventive');
  assert.equal(wo.dueDate, next.dueDate);
  assert.equal(wo.pmOccurrenceId, occ.id);
  assert.equal(wo.reportedAt.slice(0, 10), target);
  assert.ok(wo.tasks.length > 0 && wo.tasks.every((x) => x.done === false));
  assert.equal(f.repo.count('workOrders'), before + r.result.created);
  assert.equal(f.repo.all('orgs')[0].counters.wo, f.repo.count('workOrders'));
  assert.ok(f.repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'pm.woCreated'));
  assert.equal(f.d.dispatch('pm.evaluate', {}, SYS(f)).noop, true, 'idempotent');
  assert.equal(f.d.dispatch('sim.setDate', { date: null }, f.admin).ok, true);
});

test('pmRule remind notifies instead of creating WOs; none only moves the status', async () => {
  for (const rule of ['remind', 'none']) {
    const f = await fixture({ settings: { pmRule: rule } });
    const next = earliestUpcoming(f);
    f.d.dispatch('sim.setDate', { date: next.dueDate }, f.admin);
    const r = f.d.dispatch('pm.evaluate', {}, SYS(f));
    assert.equal(r.result.created, 0, rule);
    assert.equal(f.repo.get('pmOccurrences', next.id).status, 'due', rule);
    assert.equal(f.repo.all('notifications').some((n) => n.event === 'pm.due'), rule === 'remind', rule);
  }
});

test('completing a preventive WO closes the occurrence; the next check schedules the next one', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const occ = repo.all('pmOccurrences').find((o) => o.status === 'wo_created' && repo.get('workOrders', o.workOrderId).status === 'open');
  const wo = repo.get('workOrders', occ.workOrderId);
  assert.equal(d.dispatch('wo.assign', { woId: wo.id, assigneeId: emp.id }, admin).ok, true);
  if (needsPermit(wo, repo.all('orgs')[0].settings)) for (const item of PERMIT_ITEMS) d.dispatch('wo.permit', { woId: wo.id, item, done: true }, emp);
  assert.equal(d.dispatch('wo.transition', { woId: wo.id, to: 'in_progress' }, emp).ok, true);
  d.dispatch('wo.addLabour', { woId: wo.id, userId: emp.id, hours: 2 }, emp);
  const note = 'Service done as per checklist; no defects found and site left clean.';
  const r1 = d.dispatch('wo.transition', { woId: wo.id, to: 'completed', completionNote: note }, emp);
  assert.equal(r1.error, 'wo_incomplete');
  assert.deepEqual(r1.details, ['tasks']);
  assert.equal(d.dispatch('wo.task', { woId: wo.id, taskId: 'nope', done: true }, emp).error, 'invalid_field');
  for (const tk of wo.tasks) assert.equal(d.dispatch('wo.task', { woId: wo.id, taskId: tk.id, done: true }, emp).ok, true);
  assert.equal(d.dispatch('wo.transition', { woId: wo.id, to: 'completed', completionNote: note }, emp).ok, true);
  assert.equal(repo.get('pmOccurrences', occ.id).status, 'done');
  assert.ok(repo.get('pmOccurrences', occ.id).doneAt);
  d.dispatch('pm.evaluate', {}, SYS(f));
  const nextOcc = repo.all('pmOccurrences').find((o) => o.scheduleId === occ.scheduleId && isOccOpen(o));
  assert.ok(nextOcc && nextOcc.dueDate > occ.dueDate);
});

test('cancel skips the occurrence; skip and createWo guards', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const occ = repo.all('pmOccurrences').find((o) => o.status === 'wo_created');
  assert.equal(d.dispatch('wo.transition', { woId: occ.workOrderId, to: 'cancelled', reason: 'Plant shut down by the DSO' }, admin).ok, true);
  assert.equal(repo.get('pmOccurrences', occ.id).status, 'skipped');
  assert.equal(repo.get('pmOccurrences', occ.id).skipReason, 'Plant shut down by the DSO');
  const up = earliestUpcoming(f);
  assert.equal(d.dispatch('pm.skip', { occurrenceId: up.id }, admin).error, 'reason_required');
  assert.equal(d.dispatch('pm.skip', { occurrenceId: up.id, reason: 'x' }, emp).error, 'forbidden');
  const r = d.dispatch('pm.createWo', { occurrenceId: up.id }, emp);
  assert.equal(r.ok, true);
  assert.equal(repo.get('pmOccurrences', up.id).status, 'wo_created');
  assert.equal(repo.get('workOrders', r.result.id).dueDate, up.dueDate);
  assert.equal(d.dispatch('pm.skip', { occurrenceId: up.id, reason: 'x' }, admin).error, 'occurrence_has_wo');
  assert.equal(d.dispatch('pm.createWo', { occurrenceId: occ.id }, admin).error, 'occurrence_closed');
});

test('templates validate; apply schedules matching positions once; deactivating skips open occurrences', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const base = { name: 'Thermography', targetKind: 'inverter', interval: INTERVALS.semiannual, tasks: ['Thermal image of AC terminals', ' '], estHours: 1.5 };
  assert.equal(d.dispatch('pmTemplate.create', { ...base, name: 'X' }, admin).error, 'name_required');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, interval: { n: 5, unit: 'month' } }, admin).error, 'invalid_interval');
  assert.equal(d.dispatch('pmTemplate.create', { ...base, tasks: [' ', ''] }, admin).error, 'tasks_required');
  assert.equal(d.dispatch('pmTemplate.create', base, emp).error, 'forbidden');
  const tpl = repo.get('pmTemplates', d.dispatch('pmTemplate.create', base, admin).result.id);
  assert.deepEqual(tpl.tasks, ['Thermal image of AC terminals']);
  const invs = repo.all('positions').filter((p) => p.kind === 'inverter').slice(0, 3).map((p) => p.id);
  const site = repo.all('positions').find((p) => p.kind === 'site');
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: [site.id], anchorDate: '2026-12-20' }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: invs, anchorDate: '20-12-2026' }, admin).error, 'invalid_date');
  assert.deepEqual(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: invs, anchorDate: '2026-12-20' }, admin).result, { created: 3, skipped: 0 });
  assert.equal(d.dispatch('pm.apply', { templateId: tpl.id, positionIds: invs, anchorDate: '2026-12-20' }, admin).error, 'already_scheduled');
  d.dispatch('pm.evaluate', {}, SYS(f));
  const occs = repo.where('pmOccurrences', (o) => o.templateId === tpl.id);
  assert.equal(occs.length, 3);
  assert.ok(occs.every((o) => o.dueDate === '2026-12-20' && o.status === 'upcoming'));
  const sched = repo.where('pmSchedules', (s) => s.templateId === tpl.id)[0];
  assert.equal(d.dispatch('pm.scheduleSet', { scheduleId: sched.id, active: true }, admin).error, 'no_change');
  assert.equal(d.dispatch('pm.scheduleSet', { scheduleId: sched.id, active: false }, admin).ok, true);
  assert.equal(repo.where('pmOccurrences', (o) => o.scheduleId === sched.id)[0].status, 'skipped');
  assert.equal(d.dispatch('pmTemplate.update', { templateId: tpl.id, changes: { targetKind: 'site' } }, admin).error, 'template_in_use');
  assert.equal(d.dispatch('pmTemplate.update', { templateId: tpl.id, changes: { active: false } }, admin).ok, true);
  assert.ok(repo.where('pmOccurrences', (o) => o.templateId === tpl.id).every((o) => o.status === 'skipped'));
});

test('the fault rule ignores open preventive WOs on the position', async () => {
  const f = await fixture({ settings: { faultRule: 'auto' } });
  const { repo } = f;
  const active = repo.all('workOrders').filter((w) => ACTIVE.includes(w.status));
  const pmWo = active.find((w) => w.type === 'preventive' && repo.get('positions', w.positionId).kind === 'inverter'
    && !active.some((x) => x.positionId === w.positionId && x.type !== 'preventive') && H.currentEquipment(repo, w.positionId)?.status === 'operational');
  const eq = H.currentEquipment(repo, pmWo.positionId);
  const r = f.d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Inverter offline' }, f.admin);
  assert.equal(r.result.followUp, 'auto');
  assert.equal(repo.get('workOrders', r.result.woId).type, 'corrective');
});
```

**File:** `tests/domain/inspections.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectionGaps, inspectionSummary } from '../../js/domain/inspections.js';
import { fixture } from './fixture.js';

const TPL = 'ist_inv_q';

async function newInspection(f) {
  const r = f.d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: f.emp.id, dueDate: '2026-12-10' }, f.admin);
  assert.equal(r.ok, true, r.error);
  return r.result.id;
}
// Answers every item: pass, except the first two which fail (with comments).
function fill(f, id) {
  const ins = f.repo.get('inspections', id);
  ins.items.forEach((it, i) => {
    const fail = i < 2;
    f.d.dispatch('inspection.answer', { inspectionId: id, itemId: it.id, result: fail ? 'fail' : 'pass', comment: fail ? 'Defect found during inspection.' : undefined }, f.emp);
  });
  return ins.items.slice(0, 2);
}

test('create: kind, permission and assignee checks; numbering; snapshot; notification', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const site = repo.all('positions').find((p) => p.kind === 'site');
  const base = repo.all('orgs')[0].counters.ins;
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: site.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).error, 'kind_mismatch');
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: emp.id, dueDate: '2026-12-10' }, emp).error, 'forbidden');
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: 'usr_e4', dueDate: '2026-12-10' }, admin).error, 'invalid_assignee');
  assert.equal(d.dispatch('inspection.create', { templateId: TPL, positionId: f.inv.id, assigneeId: emp.id, dueDate: 'soon' }, admin).error, 'invalid_date');
  const ins = repo.get('inspections', await newInspection(f));
  assert.equal(ins.number, `INS-${String(base + 1).padStart(4, '0')}`);
  assert.equal(ins.items.length, repo.get('inspectionTemplates', TPL).items.length);
  assert.equal(ins.status, 'assigned');
  assert.ok(repo.all('notifications').some((n) => n.userId === emp.id && n.event === 'inspection.assigned'));
});

test('answers: assignee or admin only; first answer starts; submit needs answers and fail comments', async () => {
  const f = await fixture();
  const { d, emp, emp2, repo } = f;
  const id = await newInspection(f);
  const items = repo.get('inspections', id).items;
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'pass' }, emp2).error, 'not_assignee');
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'maybe' }, emp).error, 'invalid_result');
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'pass' }, emp).ok, true);
  assert.equal(repo.get('inspections', id).status, 'in_progress');
  assert.deepEqual(d.dispatch('inspection.submit', { inspectionId: id }, emp).details, ['unanswered']);
  for (const it of items) d.dispatch('inspection.answer', { inspectionId: id, itemId: it.id, result: 'pass' }, emp);
  d.dispatch('inspection.answer', { inspectionId: id, itemId: items[1].id, result: 'fail' }, emp);
  assert.deepEqual(inspectionGaps(repo.get('inspections', id)), ['fail_comment']);
  d.dispatch('inspection.answer', { inspectionId: id, itemId: items[1].id, comment: 'Seal cracked at the bottom gland.' }, emp);
  assert.deepEqual(inspectionSummary(repo.get('inspections', id)), { pass: items.length - 1, fail: 1, na: 0, answered: items.length, total: items.length });
  assert.equal(d.dispatch('inspection.submit', { inspectionId: id }, emp).ok, true);
  assert.equal(d.dispatch('inspection.answer', { inspectionId: id, itemId: items[0].id, result: 'na' }, emp).error, 'inspection_locked');
});

test('scenario 6 (propose_wo default): proposals become follow-up WOs; review dismisses the rest', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const id = await newInspection(f);
  const failed = fill(f, id);
  const s = d.dispatch('inspection.submit', { inspectionId: id }, emp);
  assert.deepEqual(s.result, { failed: 2, created: 0, proposed: 2 });
  assert.ok(repo.all('notifications').some((n) => n.userId === 'usr_admin' && n.event === 'inspection.submitted'));
  assert.equal(d.dispatch('inspection.createWos', { inspectionId: id, itemIds: ['bogus'] }, admin).error, 'invalid_field');
  const r = d.dispatch('inspection.createWos', { inspectionId: id, itemIds: [failed[0].id] }, admin);
  const wo = repo.get('workOrders', r.result.ids[0]);
  assert.equal(wo.type, 'inspection_followup');
  assert.equal(wo.problemCode, failed[0].failProblemCode);
  assert.equal(wo.inspectionId, id);
  assert.equal(wo.title, failed[0].text);
  const ins = repo.get('inspections', id);
  assert.deepEqual(ins.proposals, [failed[1].id]);
  assert.deepEqual(ins.followUps, [{ itemId: failed[0].id, woId: wo.id }]);
  assert.equal(d.dispatch('inspection.review', { inspectionId: id }, emp).error, 'forbidden');
  assert.equal(d.dispatch('inspection.review', { inspectionId: id, note: 'Second item is cosmetic.' }, admin).ok, true);
  const done = repo.get('inspections', id);
  assert.equal(done.status, 'reviewed');
  assert.deepEqual(done.dismissed, [failed[1].id]);
  assert.deepEqual(done.proposals, []);
  assert.equal(d.dispatch('inspection.review', { inspectionId: id }, admin).error, 'invalid_transition');
});

test('failed rule auto_wo creates follow-ups on submit; none creates nothing', async () => {
  for (const [rule, expected] of [['auto_wo', 2], ['none', 0]]) {
    const f = await fixture({ settings: { failedInspectionRule: rule } });
    const id = await newInspection(f);
    fill(f, id);
    const before = f.repo.count('workOrders');
    const r = f.d.dispatch('inspection.submit', { inspectionId: id }, f.emp);
    assert.equal(r.result.created, expected, rule);
    assert.equal(f.repo.count('workOrders'), before + expected, rule);
    assert.equal(f.repo.get('inspections', id).proposals.length, 0, rule);
    assert.equal(f.repo.all('orgs')[0].counters.wo, f.repo.count('workOrders'), rule);
  }
});

test('templates: create, items with problem codes, remove; snapshot keeps old inspections intact', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  assert.equal(d.dispatch('insTemplate.create', { name: 'Tracker check', targetKind: 'module' }, admin).error, 'invalid_kind');
  assert.equal(d.dispatch('insTemplate.create', { name: 'Tracker check', targetKind: 'block' }, emp).error, 'forbidden');
  const t = d.dispatch('insTemplate.create', { name: 'Block thermography', targetKind: 'block' }, admin).result.id;
  const block = repo.all('positions').find((p) => p.kind === 'block');
  assert.equal(d.dispatch('inspection.create', { templateId: t, positionId: block.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).error, 'template_empty');
  assert.equal(d.dispatch('insTemplate.addItem', { templateId: t, text: 'No hot spots on thermal image', failProblemCode: 'C01' }, admin).error, 'invalid_code');
  const item = d.dispatch('insTemplate.addItem', { templateId: t, text: 'No hot spots on thermal image', ref: 'IEC TS 62446-3', failProblemCode: 'P10' }, admin).result.id;
  const insId = d.dispatch('inspection.create', { templateId: t, positionId: block.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).result.id;
  assert.equal(d.dispatch('insTemplate.removeItem', { templateId: t, itemId: item }, admin).ok, true);
  assert.equal(repo.get('inspectionTemplates', t).items.length, 0);
  assert.equal(repo.get('inspections', insId).items.length, 1);
});
```

- [ ] Run `npm test`. The new suites fail until the seed (Part 2) provides PM/inspection data. Run them again after Task 7.
- [ ] Commit after Part 2: `feat(domain): PM evaluator, inspections, preventive WOs`.
