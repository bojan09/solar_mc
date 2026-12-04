import { currentEquipment, siteOf, kwp } from './hierarchy.js';
import { estimateLoss, priorityFor, SLA_DAYS, PRIORITIES as PRI_ORDER } from './priority.js';
import { addDays, isoDate } from '../core/dates.js';

export const WO_STATUSES = ['open', 'assigned', 'accepted', 'in_progress', 'waiting_parts', 'waiting_approval', 'paused', 'completed', 'closed', 'cancelled'];
export const ACTIVE = ['open', 'assigned', 'accepted', 'in_progress', 'waiting_parts', 'waiting_approval', 'paused'];
export const WAITING = ['waiting_parts', 'waiting_approval', 'paused'];
export const DONE = ['completed', 'closed'];
export const FAULT_CATEGORIES = ['electrical', 'mechanical', 'communication', 'environmental', 'safety'];
export const WO_TYPES = ['corrective', 'preventive', 'inspection_followup', 'warranty'];
export const PERMIT_ITEMS = ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured'];
export const PERMIT_TYPES = ['corrective', 'preventive', 'inspection_followup'];
export const COST_KINDS = ['labour', 'part', 'external', 'replacement', 'warranty_credit'];
export const MIN_NOTE = 40;

export const isActive = (wo) => ACTIVE.includes(wo.status);
export const isDone = (wo) => DONE.includes(wo.status);
// Fault category is derived from the problem code, never stored separately.
export const faultCategory = (repo, wo) => (wo.problemCode ? repo.get('failureCodes', wo.problemCode)?.category || null : null);
export const isOverdue = (wo, today) => isActive(wo) && !!wo.dueDate && wo.dueDate < today;
export const permitComplete = (wo) => PERMIT_ITEMS.every((k) => wo.permit?.[k]);
// Field work needs a permit; a WO can carry its own flag (from the PM template) that overrides the type default.
export const needsPermit = (wo, settings) => !!settings.requirePermit && (wo.permitRequired ?? PERMIT_TYPES.includes(wo.type));
export const costLinesOf = (repo, woId) => repo.where('costLines', (c) => c.workOrderId === woId);

export function woCost(repo, woId) {
  const r = { labour: 0, part: 0, external: 0, replacement: 0, warranty_credit: 0, total: 0 };
  for (const c of costLinesOf(repo, woId)) { r[c.kind] += c.amount; r.total += c.amount; }
  return r;
}

export function completionGaps(repo, wo, note = wo.completionNote) {
  const gaps = [];
  // Plan checklists (preventive, and corrective plans since V2.8) must be ticked; corrective work also needs codes.
  if ((wo.tasks || []).some((x) => !x.done)) gaps.push('tasks');
  if (wo.type !== 'preventive') {
    if (!wo.problemCode || !wo.causeCode || !wo.remedyCode) gaps.push('codes');
    if (!String(wo.findings || '').trim()) gaps.push('findings');
  }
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
  const type = p.type || 'corrective';
  const s0 = type === 'preventive' ? { kwh: 0, value: 0, priority: 'low' } : suggestPriority(repo, settings, p.positionId, now);
  // A fault's severity sets a floor under the loss-based suggestion (V2.10).
  const s = p.minPriority && PRI_ORDER.indexOf(p.minPriority) > PRI_ORDER.indexOf(s0.priority) ? { ...s0, priority: p.minPriority } : s0;
  const priority = p.priority || s.priority;
  const n = (ctx.org.counters?.wo || 0) + 1;
  const wo = {
    id: ctx.newId('wo'), orgId: actor.orgId, number: `WO-${String(n).padStart(6, '0')}`, type,
    positionId: p.positionId, equipmentId: eq?.id ?? null, siteId: site?.id ?? null,
    title: String(p.title).trim(), description: String(p.description || '').trim(),
    priority, suggestedPriority: s.priority,
    priorityOverrideReason: priority !== s.priority ? String(p.priorityOverrideReason || '').trim() : null,
    status: p.assigneeId ? 'assigned' : 'open', assigneeId: p.assigneeId || null,
    reportedAt: now, reportedBy: actor.id, assignedAt: p.assigneeId ? now : null, startedAt: null, completedAt: null,
    dueDate: p.dueDate || isoDate(addDays(now, SLA_DAYS[priority])),
    problemCode: p.problemCode || null, causeCode: null, remedyCode: null, findings: '', completionNote: '',
    permit: {}, cancelReason: null, acceptedAt: null, estLostKWh: s.kwh, estLostValue: s.value,
    pmOccurrenceId: p.pmOccurrenceId || null, inspectionId: p.inspectionId || null, faultIds: p.faultIds || [], comments: [],
    tasks: p.tasks || [], permitRequired: p.permitRequired ?? null, requiredParts: [], plannedStart: p.plannedStart || null,
    waitReason: null, waitPartId: null, verifiedBy: null, verifiedAt: null, verificationNote: null, closedAt: null, reworkCount: 0, reworkReason: null, approvalId: null,
    createdAt: now, createdBy: actor.id, updatedAt: now, updatedBy: actor.id,
  };
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), wo: n } };
  return { wo, org: ctx.org };
}

// ---- Required parts and reservations (computed from active WOs; never stored, so they cannot drift) ----
export function issuedTo(repo, woId, partId) {
  return -repo.where('stockMovements', (m) => m.workOrderId === woId && m.partId === partId && (m.kind === 'issue' || m.kind === 'return')).reduce((s, m) => s + m.qty, 0);
}
export function reservationsOf(repo, partId) {
  const out = [];
  for (const wo of repo.where('workOrders', (w) => isActive(w) && (w.requiredParts || []).some((r) => r.partId === partId))) {
    const req = wo.requiredParts.filter((r) => r.partId === partId).reduce((s, r) => s + r.qty, 0);
    const left = Math.max(0, req - issuedTo(repo, wo.id, partId));
    if (left) out.push({ wo, qty: left });
  }
  return out;
}
export const reservedQty = (repo, partId, exceptWoId = null) => reservationsOf(repo, partId).filter((r) => r.wo.id !== exceptWoId).reduce((s, r) => s + r.qty, 0);
