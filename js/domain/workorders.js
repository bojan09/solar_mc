import { currentEquipment, siteOf, kwp } from './hierarchy.js';
import { estimateLoss, priorityFor, SLA_DAYS } from './priority.js';
import { addDays, isoDate } from '../core/dates.js';

export const WO_STATUSES = ['open', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled'];
export const ACTIVE = ['open', 'assigned', 'in_progress', 'on_hold'];
export const WO_TYPES = ['corrective', 'preventive', 'inspection_followup', 'warranty'];
export const PERMIT_ITEMS = ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured'];
export const PERMIT_TYPES = ['corrective', 'preventive', 'inspection_followup'];
export const COST_KINDS = ['labour', 'part', 'external', 'replacement', 'warranty_credit'];
export const MIN_NOTE = 40;

export const isActive = (wo) => ACTIVE.includes(wo.status);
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
  const s = type === 'preventive' ? { kwh: 0, value: 0, priority: 'low' } : suggestPriority(repo, settings, p.positionId, now);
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
    permit: {}, holdReason: null, cancelReason: null, estLostKWh: s.kwh, estLostValue: s.value,
    pmOccurrenceId: p.pmOccurrenceId || null, inspectionId: p.inspectionId || null, comments: [],
    tasks: p.tasks || [], permitRequired: p.permitRequired ?? null,
    createdAt: now, createdBy: actor.id, updatedAt: now, updatedBy: actor.id,
  };
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), wo: n } };
  return { wo, org: ctx.org };
}
