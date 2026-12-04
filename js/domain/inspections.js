import { siteOf } from './hierarchy.js';

export const INS_STATUSES = ['assigned', 'in_progress', 'submitted', 'reviewed'];
export const INS_OPEN = ['assigned', 'in_progress'];
export const RESULTS = ['pass', 'fail', 'na'];
export const INS_TARGET_KINDS = ['site', 'block', 'inverter', 'device', 'string', 'module'];
export const INS_KINDS = ['routine', 'preventive'];
// Plant / block walk-downs are routine; equipment checks are preventive (V2.10).
export const defaultInsKind = (targetKind) => (['site', 'block'].includes(targetKind) ? 'routine' : 'preventive');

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

// One inspection record from a template (manual create or a maintenance plan, V2.8). Bumps ctx.org's counter.
export function buildInspection(ctx, t, { positionId, assigneeId, dueDate, pmOccurrenceId = null }) {
  const n = (ctx.org.counters?.ins || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), ins: n } };
  return {
    id: ctx.newId('isp'), number: `INS-${String(n).padStart(4, '0')}`, templateId: t.id, templateName: t.name, positionId,
    siteId: siteOf(ctx.repo, positionId)?.id ?? null, assigneeId, dueDate, status: 'assigned', items: t.items.map((i) => ({ ...i })),
    answers: {}, proposals: [], dismissed: [], followUps: [], startedAt: null, submittedAt: null, submittedBy: null,
    reviewedAt: null, reviewedBy: null, reviewNote: '', pmOccurrenceId,
    orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id,
  };
}
