import { reviewsOnComplete } from '../reviews.js';
import { ACTIVE, PERMIT_ITEMS, isActive, needsPermit, permitComplete, completionGaps, buildWorkOrder, suggestPriority, reservedQty } from '../workorders.js';
import { normaliseDoc } from '../documents.js';
import { runningTimer } from '../workbench.js';
import { PRIORITIES, SLA_DAYS } from '../priority.js';
import { WARRANTY_REMEDIES } from '../taxonomy.js';
import { currentEquipment, currentPosition } from '../hierarchy.js';
import { partQty, defaultIssueWarehouse, isCompatible, netIssued } from '../inventory.js';
import { movement, lowNotify } from './inventory.js';
import { addDays, isoDate } from '../../core/dates.js';
import { isOccOpen } from '../pm.js';

export const IMAGE = /^data:image\/(png|jpeg|webp);base64,/;
export const MAX_DATA_URL = 1_500_000;

import { dispatchers } from '../permissions.js';
import { recipientsFor } from '../notifications.js';

// Alert recipients: everyone who dispatches work (admin, manager, coordinator by default).
export const admins = (repo) => dispatchers(repo.all('users'), repo.all('orgs')[0]?.settings);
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
const photoDoc = (ctx, wo, ph) => normaliseDoc({
  id: ctx.newId('doc'), orgId: wo.orgId, ownerType: 'workOrder', ownerId: wo.id, kind: 'photo', siteId: wo.siteId ?? null,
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
    const notify = recipientsFor(ctx.repo, 'woStatus').map((u) => ({ userId: u.id, event: 'wo.created', title: { key: 'notify.woCreated', params: { number: wo.number } }, link: link(wo) }));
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
    // Reassigning before work started asks the new assignee to accept again.
    const next = stamp(ctx, { ...wo, assigneeId, status: ['open', 'assigned', 'accepted'].includes(wo.status) ? 'assigned' : wo.status, assignedAt: ctx.now, acceptedAt: ['open', 'assigned', 'accepted'].includes(wo.status) ? null : wo.acceptedAt || null });
    return {
      writes: [{ collection: 'workOrders', record: next }],
      ...woAudit(wo, 'audit.wo.assign', { name: ctx.repo.get('users', assigneeId).name }),
      before: { assigneeId: wo.assigneeId, status: wo.status }, after: { assigneeId, status: next.status },
      notify: [{ userId: assigneeId, event: 'wo.assigned', title: { key: 'notify.woAssigned', params: { number: wo.number } }, link: link(wo) }],
    };
  },
};

// waiting_approval is entered and left only through approvals; accept / decline / verify / reject have their own actions.
const T = {
  in_progress: { from: ['accepted', 'paused', 'waiting_parts'], cap: 'updateWO' },
  waiting_parts: { from: ['in_progress'], cap: 'updateWO', reason: true },
  paused: { from: ['in_progress'], cap: 'updateWO', reason: true },
  completed: { from: ['in_progress'], cap: 'completeWO' },
  cancelled: { from: ACTIVE, cap: 'cancelWO', reason: true },
};

export const transition = {
  cap: 'updateWO',
  validate(ctx, { woId, to, reason, completionNote, partId }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    const t = T[to];
    if (!t || !t.from.includes(wo.status)) return wo.status === 'assigned' && to === 'in_progress' ? 'needs_accept' : 'invalid_transition';
    if (!ctx.can(t.cap)) return 'forbidden';
    if (t.reason && !String(reason || '').trim()) return 'reason_required';
    if (to === 'waiting_parts' && partId && !ctx.repo.get('parts', partId)) return 'not_found';
    if (to === 'in_progress') {
      if (!wo.assigneeId) return 'needs_assignee';
      if (wo.status === 'accepted' && needsPermit(wo, ctx.settings) && !permitComplete(wo)) return 'permit_incomplete';
    }
    if (to === 'completed') {
      const gaps = completionGaps(ctx.repo, wo, completionNote);
      if (gaps.length) return { code: 'wo_incomplete', details: gaps };
    }
    return null;
  },
  apply(ctx, { woId, to, reason, completionNote, restoreOperational, partId }) {
    const { repo } = ctx;
    const wo = repo.get('workOrders', woId);
    const next = { ...wo, status: to };
    const writes = [], extraAudits = [], notify = [];
    const result = {};
    if (to === 'in_progress') { if (!wo.startedAt) next.startedAt = ctx.now; next.waitReason = null; next.waitPartId = null; }
    if (to === 'waiting_parts' || to === 'paused') { next.waitReason = String(reason).trim(); next.waitPartId = to === 'waiting_parts' ? partId || null : null; }
    if (to === 'completed' || to === 'cancelled') next.timers = {};
    if (to === 'cancelled') {
      next.cancelReason = String(reason).trim();
      for (const f of repo.where('faults', (x) => x.woId === wo.id && x.status === 'wo_created')) writes.push({ collection: 'faults', record: stamp(ctx, { ...f, status: 'triaged', woId: null }) });
    }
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
      { const rv = reviewsOnComplete(ctx, { ...wo, ...next }); writes.push(...rv.writes); notify.push(...rv.notify); extraAudits.push(...rv.extraAudits); }
      const recipients = new Set([...recipientsFor(repo, 'woStatus').map((u) => u.id), wo.reportedBy]);
      for (const userId of recipients) notify.push({ userId, event: 'wo.completed', title: { key: 'notify.woCompleted', params: { number: wo.number } }, link: link(wo) });
    }
    // V2.15: status changes reach the people involved in the work (the actor is filtered out on delivery).
    if (['in_progress', 'waiting_parts', 'paused', 'cancelled'].includes(to)) {
      for (const userId of new Set([wo.assigneeId, wo.reportedBy, wo.createdBy])) {
        if (userId) notify.push({ userId, event: 'wo.status', title: { key: 'notify.woStatus', params: { number: wo.number, status: { t: `wo.status.${to}` } } }, link: link(wo) });
      }
    }
    const occ = wo.pmOccurrenceId && repo.get('pmOccurrences', wo.pmOccurrenceId);
    if (occ && isOccOpen(occ) && (to === 'completed' || to === 'cancelled')) {
      writes.push({ collection: 'pmOccurrences', record: { ...occ, status: to === 'completed' ? 'done' : 'skipped', doneAt: to === 'completed' ? ctx.now : null,
        skipReason: to === 'cancelled' ? String(reason).trim() : null, updatedAt: ctx.now, updatedBy: ctx.actor.id } });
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

// ---- Work timer (V2.11): one running timer per person; stopping proposes labour hours ----
const mayTime = (ctx, wo) => wo.assigneeId === ctx.actor.id || ctx.can('assignWO');
export const timerStart = {
  cap: 'updateWO',
  validate(ctx, { woId }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    if (wo.status !== 'in_progress') return 'invalid_transition';
    if (!mayTime(ctx, wo)) return 'forbidden';
    if (wo.timers?.[ctx.actor.id]) return 'no_change';
    const other = runningTimer(ctx.repo, ctx.actor.id);
    return other ? { code: 'timer_running', details: other.wo.id } : null;
  },
  apply(ctx, { woId }) {
    const wo = ctx.repo.get('workOrders', woId);
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, timers: { ...(wo.timers || {}), [ctx.actor.id]: ctx.now } }) }],
      ...woAudit(wo, 'audit.wo.timerStart'), after: { startedAt: ctx.now },
    };
  },
};

export const timerStop = {
  cap: 'updateWO',
  validate(ctx, { woId, hours, save }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    if (!wo.timers?.[ctx.actor.id]) return 'no_timer';
    if (save) {
      if (!isActive(wo)) return 'wo_locked';
      const h = Number(hours);
      if (!(h > 0 && h <= 24)) return 'invalid_hours';
    }
    return null;
  },
  apply(ctx, { woId, hours, save, note }) {
    const wo = ctx.repo.get('workOrders', woId);
    const timers = { ...wo.timers };
    const startedAt = timers[ctx.actor.id];
    delete timers[ctx.actor.id];
    const writes = [{ collection: 'workOrders', record: stamp(ctx, { ...wo, timers }) }];
    let h = 0;
    if (save) {
      h = Math.round(Number(hours) * 4) / 4;
      const rate = ctx.settings.labourRate;
      writes.push({ collection: 'costLines', record: costLine(ctx, wo, { kind: 'labour', userId: ctx.actor.id, hours: h, quantity: h, unitCost: rate, amount: Math.round(h * rate), date: ctx.today, note: String(note || '').trim() }) });
    }
    return {
      writes, ...woAudit(wo, save ? 'audit.wo.timerSaved' : 'audit.wo.timerDiscarded', { hours: h, name: ctx.actor.name }),
      before: { startedAt }, after: { hours: h }, result: { hours: h },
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
  validate(ctx, { woId, partId, qty, warehouseId }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    const q = Number(qty);
    if (!Number.isInteger(q) || q <= 0) return 'invalid_qty';
    const wo = ctx.repo.get('workOrders', woId);
    const wh = warehouseId || defaultIssueWarehouse(ctx.repo, partId, wo.siteId, q);
    const w = ctx.repo.get('warehouses', wh);
    if (!w || !w.active) return 'invalid_warehouse';
    const onHand = partQty(ctx.repo, partId);
    if (q > partQty(ctx.repo, partId, wh) || q > onHand) return 'insufficient_stock';
    // Stock reserved for other active WOs cannot be taken.
    return q > onHand - reservedQty(ctx.repo, partId, woId) ? 'stock_reserved' : null;
  },
  apply(ctx, { woId, partId, qty, warehouseId }) {
    const { repo } = ctx;
    const wo = repo.get('workOrders', woId);
    const part = repo.get('parts', partId);
    const q = Number(qty);
    const wh = warehouseId || defaultIssueWarehouse(repo, partId, wo.siteId, q);
    const before = partQty(repo, partId);
    const qtyAfter = before - q;
    // Traceability (V2.12): the WO, unit, position and plant at the moment of issue.
    const mv = movement(ctx, part, { kind: 'issue', qty: -q, workOrderId: wo.id, warehouseId: wh, equipmentId: wo.equipmentId || null, positionId: wo.positionId, siteId: wo.siteId, reason: wo.number });
    const line = costLine(ctx, wo, { kind: 'part', partId, quantity: q, unitCost: part.unitCost, amount: q * part.unitCost, note: part.name });
    const eq = wo.equipmentId && repo.get('equipment', wo.equipmentId);
    return {
      writes: [{ collection: 'stockMovements', record: mv }, { collection: 'costLines', record: line }],
      ...woAudit(wo, 'audit.wo.part', { qty: q, part: part.name }), after: { qtyAfter, warehouseId: wh },
      notify: lowNotify(ctx, part, qtyAfter, before),
      result: { qtyAfter, lowStock: qtyAfter <= part.minQty, warehouseId: wh, incompatible: !!eq && !isCompatible(part, eq.modelId) },
    };
  },
};

// Unused parts back to a warehouse; the WO's part cost goes down (V2.12).
export const returnPart = {
  cap: 'updateWO',
  validate(ctx, { woId, partId, qty, warehouseId, reason }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    if (!ctx.repo.get('parts', partId)) return 'not_found';
    const w = ctx.repo.get('warehouses', warehouseId);
    if (!w || !w.active) return 'invalid_warehouse';
    const q = Number(qty);
    if (!Number.isInteger(q) || q <= 0) return 'invalid_qty';
    if (q > netIssued(ctx.repo, woId, partId)) return 'return_exceeds_issued';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { woId, partId, qty, warehouseId, reason }) {
    const { repo } = ctx;
    const wo = repo.get('workOrders', woId);
    const part = repo.get('parts', partId);
    const q = Number(qty);
    const mv = movement(ctx, part, { kind: 'return', qty: q, workOrderId: wo.id, warehouseId, equipmentId: wo.equipmentId || null, positionId: wo.positionId, siteId: wo.siteId, reason: String(reason).trim() });
    const line = costLine(ctx, wo, { kind: 'part', partId, quantity: -q, unitCost: part.unitCost, amount: -q * part.unitCost, note: `${part.name} (${String(reason).trim()})` });
    return {
      writes: [{ collection: 'stockMovements', record: mv }, { collection: 'costLines', record: line }],
      ...woAudit(wo, 'audit.wo.partReturn', { qty: q, part: part.name }), after: { qty: q, warehouseId }, reason: String(reason).trim(),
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


// ---- V2.9: accept / decline, verification, scheduling, required parts ----
const isAssignee = (ctx, wo) => wo.assigneeId === ctx.actor.id;

export const accept = {
  cap: 'updateWO',
  validate(ctx, { woId }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    if (wo.status !== 'assigned') return 'invalid_transition';
    return isAssignee(ctx, wo) ? null : 'not_assignee';
  },
  apply(ctx, { woId }) {
    const wo = ctx.repo.get('workOrders', woId);
    return { writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, status: 'accepted', acceptedAt: ctx.now }) }], ...woAudit(wo, 'audit.wo.accepted'), before: { status: wo.status }, after: { status: 'accepted' } };
  },
};

export const decline = {
  cap: 'updateWO',
  validate(ctx, { woId, reason }) {
    const wo = ctx.repo.get('workOrders', woId);
    if (!wo) return 'not_found';
    if (wo.status !== 'assigned') return 'invalid_transition';
    if (!isAssignee(ctx, wo)) return 'not_assignee';
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { woId, reason }) {
    const wo = ctx.repo.get('workOrders', woId);
    const r = String(reason).trim();
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, status: 'open', assigneeId: null, assignedAt: null, declineReason: r }) }],
      ...woAudit(wo, 'audit.wo.declined', { name: ctx.actor.name }), before: { status: wo.status, assigneeId: wo.assigneeId }, after: { status: 'open', assigneeId: null }, reason: r,
      notify: recipientsFor(ctx.repo, 'woStatus').map((u) => ({ userId: u.id, event: 'wo.declined', title: { key: 'notify.woDeclined', params: { number: wo.number } }, link: link(wo) })),
    };
  },
};

function verifyCheck(ctx, woId) {
  const wo = ctx.repo.get('workOrders', woId);
  if (!wo) return 'not_found';
  if (wo.status !== 'completed') return 'invalid_transition';
  return wo.assigneeId === ctx.actor.id ? 'own_work' : null;
}

export const verify = {
  cap: 'verifyWO',
  validate: (ctx, { woId }) => verifyCheck(ctx, woId),
  apply(ctx, { woId, note }) {
    const wo = ctx.repo.get('workOrders', woId);
    const n = String(note || '').trim() || null;
    const next = { ...wo, status: 'closed', verifiedBy: ctx.actor.id, verifiedAt: ctx.now, verificationNote: n, closedAt: ctx.now };
    // Faults handled by this WO are resolved when it closes (V2.10).
    const faults = ctx.repo.where('faults', (f) => f.woId === wo.id && f.status === 'wo_created').map((f) => ({ collection: 'faults', record: stamp(ctx, { ...f, status: 'resolved', resolvedAt: ctx.now }) }));
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, next) }, ...faults], ...woAudit(wo, 'audit.wo.closed'), before: { status: wo.status }, after: { status: 'closed' }, reason: n,
      notify: wo.assigneeId ? [{ userId: wo.assigneeId, event: 'wo.closed', title: { key: 'notify.woClosed', params: { number: wo.number } }, link: link(wo) }] : [],
    };
  },
};

export const reject = {
  cap: 'verifyWO',
  validate(ctx, { woId, reason }) {
    const e = verifyCheck(ctx, woId);
    if (e) return e;
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { woId, reason }) {
    const wo = ctx.repo.get('workOrders', woId);
    const r = String(reason).trim();
    const next = { ...wo, status: 'in_progress', completedAt: null, reworkCount: (wo.reworkCount || 0) + 1, reworkReason: r };
    return {
      writes: [{ collection: 'workOrders', record: stamp(ctx, next) }], ...woAudit(wo, 'audit.wo.rework'), before: { status: wo.status }, after: { status: 'in_progress', reworkCount: next.reworkCount }, reason: r,
      notify: wo.assigneeId ? [{ userId: wo.assigneeId, event: 'wo.rework', title: { key: 'notify.woRework', params: { number: wo.number } }, link: link(wo) }] : [],
    };
  },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const schedule = {
  cap: 'assignWO',
  validate(ctx, { woId, plannedStart, dueDate, reason }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    const wo = ctx.repo.get('workOrders', woId);
    if (plannedStart && !DATE.test(plannedStart)) return 'invalid_date';
    if (!DATE.test(String(dueDate || ''))) return 'invalid_date';
    if (plannedStart && plannedStart > dueDate) return 'start_after_due';
    return dueDate !== wo.dueDate && !String(reason || '').trim() ? 'reason_required' : null;
  },
  apply(ctx, { woId, plannedStart, dueDate, reason }) {
    const wo = ctx.repo.get('workOrders', woId);
    const before = {}, after = {};
    if ((wo.plannedStart || null) !== (plannedStart || null)) { before.plannedStart = wo.plannedStart || null; after.plannedStart = plannedStart || null; }
    if (wo.dueDate !== dueDate) { before.dueDate = wo.dueDate; after.dueDate = dueDate; }
    return {
      noop: !Object.keys(after).length, writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, ...after }) }],
      ...woAudit(wo, 'audit.wo.schedule', { fields: Object.keys(after).join(', ') }), before, after, reason: String(reason || '').trim() || null,
    };
  },
};

export const requireParts = {
  cap: 'updateWO',
  validate(ctx, { woId, parts }) {
    const e = activeWo(ctx, woId);
    if (e) return e;
    if (!Array.isArray(parts) || parts.length > 30) return 'invalid_field';
    const seen = new Set();
    for (const r of parts) {
      if (!ctx.repo.get('parts', r.partId)) return 'not_found';
      if (seen.has(r.partId)) return 'duplicate';
      seen.add(r.partId);
      if (!Number.isInteger(Number(r.qty)) || Number(r.qty) <= 0) return 'invalid_qty';
    }
    return null;
  },
  apply(ctx, { woId, parts }) {
    const wo = ctx.repo.get('workOrders', woId);
    const list = parts.map((r) => ({ partId: r.partId, qty: Number(r.qty) }));
    return {
      noop: JSON.stringify(list) === JSON.stringify(wo.requiredParts || []),
      writes: [{ collection: 'workOrders', record: stamp(ctx, { ...wo, requiredParts: list }) }],
      ...woAudit(wo, 'audit.wo.requiredParts', { n: list.length }), before: { requiredParts: wo.requiredParts || [] }, after: { requiredParts: list },
    };
  },
};
