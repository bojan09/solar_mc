import { woCost } from './workorders.js';
import { recipientsFor } from './notifications.js';

// V4.5 review approvals: a decision about something already done (no effect is executed), so routine maintenance is never blocked.
export const REVIEW_TYPES = ['wo_review', 'major_expense', 'incident_review'];
export const isReview = (type) => REVIEW_TYPES.includes(type);
export const DEFAULT_RULES = { wo_review: { enabled: false }, major_expense: { enabled: true, threshold: 100000 }, incident_review: { enabled: true, severities: ['major', 'critical'] }, escalationDays: 3 };
export const rulesOf = (settings) => ({ ...DEFAULT_RULES, ...(settings?.approvalRules || {}), wo_review: { ...DEFAULT_RULES.wo_review, ...(settings?.approvalRules?.wo_review || {}) }, major_expense: { ...DEFAULT_RULES.major_expense, ...(settings?.approvalRules?.major_expense || {}) }, incident_review: { ...DEFAULT_RULES.incident_review, ...(settings?.approvalRules?.incident_review || {}) } });
export const historyOf = (a) => a.history || [{ at: a.requestedAt, by: a.requestedBy, action: 'requested', note: a.note || '' }, ...(a.decidedAt ? [{ at: a.decidedAt, by: a.decidedBy, action: a.status, note: a.decisionNote || '' }] : [])];
export const isEscalated = (a, today, rules) => a.status === 'pending' && !!a.requestedAt && (Date.parse(today) - Date.parse(a.requestedAt.slice(0, 10))) / 86400000 >= (rules.escalationDays || 3);

// Builds a review record (pending). `payload` names what is being reviewed.
export function reviewRecord(ctx, type, { positionId, payload, note = '' }) {
  const pos = ctx.repo.get('positions', positionId);
  return { id: ctx.newId('apr'), orgId: ctx.actor.orgId, type, kind: 'review', payload, status: 'pending', note: String(note).trim(), requestedBy: ctx.actor.id, requestedAt: ctx.now, decidedBy: null, decidedAt: null, decisionNote: null, siteId: pos?.siteId || null, positionId, escalatedAt: null,
    history: [{ at: ctx.now, by: ctx.actor.id, action: 'requested', note: String(note).trim() }], comments: [], createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id };
}
export const reviewNotify = (ctx, a, key, params = {}) => recipientsFor(ctx.repo, 'approvals').map((u) => ({ userId: u.id, event: 'approval.requested', title: { key, params }, link: '#/approvals' }));

// Called when a work order is completed: raises the reviews the Owner's rules ask for. Never blocks completion.
export function reviewsOnComplete(ctx, wo) {
  const rules = rulesOf(ctx.settings);
  const out = { writes: [], notify: [], extraAudits: [] };
  const add = (type, payload, key, params) => {
    if (ctx.repo.where('approvals', (a) => a.type === type && a.payload?.woId === wo.id).length) return;
    const rec = reviewRecord(ctx, type, { positionId: wo.positionId, payload, note: '' });
    out.writes.push({ collection: 'approvals', record: rec });
    out.notify.push(...reviewNotify(ctx, rec, key, params));
    out.extraAudits.push({ action: 'approval.autoReview', entityType: 'approval', entityId: rec.id, siteId: wo.siteId, positionId: wo.positionId, summary: { key: 'audit.approval.review', params: { type: { t: `approvals.type.${type}` }, number: wo.number } } });
  };
  if (rules.wo_review.enabled) add('wo_review', { woId: wo.id }, 'notify.review.wo', { number: wo.number });
  if (rules.major_expense.enabled) {
    const total = woCost(ctx.repo, wo.id).total;
    if (total >= rules.major_expense.threshold) add('major_expense', { woId: wo.id, amount: total }, 'notify.review.expense', { number: wo.number });
  }
  return out;
}
