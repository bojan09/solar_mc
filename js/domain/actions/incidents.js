import { CLASSES, SEVERITIES, SCOPES, incNumber, isoOk, needsRootCause, downtimesOf, siteIdOf } from '../incidents.js';
import { currentEquipment } from '../hierarchy.js';
import { reviewRecord, reviewNotify, rulesOf } from '../reviews.js';

// V4.6: Owner administers incidents and downtime (capability editRecords). Technicians report faults and update work orders;
// the Owner links them here. Nothing is deleted: incidents are closed, downtime is ended.
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const audit = (inc, key, params = {}, extra = {}) => ({ entityType: 'incident', entityId: inc.id, siteId: inc.siteId || null, positionId: inc.positionId || null, summary: { key, params: { number: inc.number, ...params } }, ...extra });
const hist = (inc, ctx, action, note = '') => [...(inc.history || []), { at: ctx.now, by: ctx.actor.id, action, note }];
const get = (ctx, id) => ctx.repo.get('incidents', id);

export const create = {
  cap: 'editRecords',
  validate(ctx, p = {}) {
    if (str(p.title, 160).length < 3) return 'title_required';
    if (!CLASSES.includes(p.classification) || !SEVERITIES.includes(p.severity)) return 'invalid_field';
    if (!isoOk(p.startedAt) || Date.parse(p.startedAt) > Date.parse(ctx.now) + 60000) return 'invalid_date';
    const pos = ctx.repo.get('positions', p.positionId);
    if (!pos) return 'not_found';
    if (p.faultId && !ctx.repo.get('faults', p.faultId)) return 'not_found';
    return null;
  },
  apply(ctx, p) {
    const pos = ctx.repo.get('positions', p.positionId);
    const id = ctx.newId('inc');
    const eq = currentEquipment(ctx.repo, pos.id);
    const inc = { id, orgId: ctx.actor.orgId, number: incNumber(ctx.repo), title: str(p.title, 160), description: str(p.description, 2000), classification: p.classification, severity: p.severity, status: 'open', siteId: siteIdOf(ctx.repo, pos.id), positionId: pos.id, equipmentId: eq?.id || null, startedAt: p.startedAt, resolvedAt: null, workOrderIds: [], faultIds: p.faultId ? [p.faultId] : [], rootCause: '', correctiveActions: '', history: [{ at: ctx.now, by: ctx.actor.id, action: 'created', note: '' }], createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return { writes: [{ collection: 'incidents', record: inc }], ...audit(inc, 'audit.incident.create', { title: inc.title }), result: { id, number: inc.number } };
  },
};

export const update = {
  cap: 'editRecords',
  validate(ctx, { incidentId, changes = {} } = {}) {
    const i = get(ctx, incidentId);
    if (!i) return 'not_found';
    if (i.status === 'closed') return 'incident_closed';
    if ('classification' in changes && !CLASSES.includes(changes.classification)) return 'invalid_field';
    if ('severity' in changes && !SEVERITIES.includes(changes.severity)) return 'invalid_field';
    if ('status' in changes && !['open', 'investigating'].includes(changes.status)) return 'invalid_field';
    return Object.keys(changes).every((k) => ['title', 'description', 'classification', 'severity', 'status', 'rootCause', 'correctiveActions'].includes(k)) ? null : 'invalid_field';
  },
  apply(ctx, { incidentId, changes }) {
    const i = get(ctx, incidentId);
    const next = { ...i, ...Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, ['classification', 'severity', 'status'].includes(k) ? v : str(v, k === 'title' ? 160 : 2000)])), updatedAt: ctx.now, updatedBy: ctx.actor.id };
    next.history = hist(i, ctx, 'updated', Object.keys(changes).join(', '));
    return { writes: [{ collection: 'incidents', record: next }], ...audit(i, 'audit.incident.update', {}, { before: Object.fromEntries(Object.keys(changes).map((k) => [k, i[k]])), after: changes }) };
  },
};

export const linkWo = {
  cap: 'editRecords',
  validate(ctx, { incidentId, woId } = {}) {
    const i = get(ctx, incidentId);
    if (!i || !ctx.repo.get('workOrders', woId)) return 'not_found';
    if (i.status === 'closed') return 'incident_closed';
    return i.workOrderIds.includes(woId) ? 'no_change' : null;
  },
  apply(ctx, { incidentId, woId }) {
    const i = get(ctx, incidentId);
    const w = ctx.repo.get('workOrders', woId);
    return { writes: [{ collection: 'incidents', record: { ...i, workOrderIds: [...i.workOrderIds, woId], history: hist(i, ctx, 'wo_linked', w.number), updatedAt: ctx.now, updatedBy: ctx.actor.id } }], ...audit(i, 'audit.incident.linkWo', { wo: w.number }) };
  },
};

export const resolve = {
  cap: 'editRecords',
  validate(ctx, { incidentId, resolvedAt, rootCause, correctiveActions } = {}) {
    const i = get(ctx, incidentId);
    if (!i) return 'not_found';
    if (['resolved', 'closed'].includes(i.status)) return 'incident_closed';
    if (!isoOk(resolvedAt) || Date.parse(resolvedAt) < Date.parse(i.startedAt)) return 'invalid_date';
    const rc = str(rootCause ?? i.rootCause, 2000), ca = str(correctiveActions ?? i.correctiveActions, 2000);
    if (needsRootCause(i) && (rc.length < 5 || ca.length < 5)) return 'root_cause_required';
    const open = downtimesOf(ctx.repo, incidentId).filter((d) => !d.endAt);
    return open.length && open.some((d) => Date.parse(resolvedAt) < Date.parse(d.startAt)) ? 'invalid_date' : null;
  },
  apply(ctx, { incidentId, resolvedAt, rootCause, correctiveActions }) {
    const i = get(ctx, incidentId);
    const next = { ...i, status: 'resolved', resolvedAt, rootCause: str(rootCause ?? i.rootCause, 2000), correctiveActions: str(correctiveActions ?? i.correctiveActions, 2000), history: hist(i, ctx, 'resolved'), updatedAt: ctx.now, updatedBy: ctx.actor.id };
    // open downtime of this incident ends with it
    const writes = [{ collection: 'incidents', record: next }, ...downtimesOf(ctx.repo, i.id).filter((d) => !d.endAt).map((d) => ({ collection: 'downtimes', record: { ...d, endAt: resolvedAt, updatedAt: ctx.now } }))];
    const notify = [];
    if (rulesOf(ctx.settings).incident_review.enabled && needsRootCause(i)) {
      const rec = reviewRecord(ctx, 'incident_review', { positionId: i.positionId, payload: { incidentId: i.id }, note: '' });
      writes.push({ collection: 'approvals', record: rec });
      notify.push(...reviewNotify(ctx, rec, 'notify.review.incident', { number: i.number }));
    }
    return { writes, notify, ...audit(i, 'audit.incident.resolve') };
  },
};

export const close = {
  cap: 'editRecords',
  validate(ctx, { incidentId } = {}) { const i = get(ctx, incidentId); return !i ? 'not_found' : i.status === 'closed' ? 'incident_closed' : i.status !== 'resolved' ? 'invalid_transition' : null; },
  apply(ctx, { incidentId }) {
    const i = get(ctx, incidentId);
    return { writes: [{ collection: 'incidents', record: { ...i, status: 'closed', history: hist(i, ctx, 'closed'), updatedAt: ctx.now, updatedBy: ctx.actor.id } }], ...audit(i, 'audit.incident.close') };
  },
};

// Downtime: a plant-level or equipment-level interval. Owner records it; an open interval is ended later with its real end time.
export const downtimeRecord = {
  cap: 'editRecords',
  validate(ctx, { scope, positionId, startAt, endAt, cause, incidentId } = {}) {
    if (!SCOPES.includes(scope)) return 'invalid_field';
    const pos = ctx.repo.get('positions', positionId);
    if (!pos || (scope === 'plant' && pos.kind !== 'site')) return 'not_found';
    if (scope === 'equipment' && !currentEquipment(ctx.repo, positionId)) return 'no_equipment';
    if (!isoOk(startAt) || Date.parse(startAt) > Date.parse(ctx.now) + 60000) return 'invalid_date';
    if (endAt && (!isoOk(endAt) || Date.parse(endAt) <= Date.parse(startAt))) return 'invalid_date';
    if (incidentId && !ctx.repo.get('incidents', incidentId)) return 'not_found';
    return str(cause, 300).length < 3 ? 'reason_required' : null;
  },
  apply(ctx, { scope, positionId, startAt, endAt, cause, incidentId }) {
    const id = ctx.newId('dwn');
    const eq = scope === 'equipment' ? currentEquipment(ctx.repo, positionId) : null;
    const rec = { id, orgId: ctx.actor.orgId, scope, siteId: siteIdOf(ctx.repo, positionId), positionId, equipmentId: eq?.id || null, incidentId: incidentId || null, startAt, endAt: endAt || null, cause: str(cause, 300), createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now };
    const inc = incidentId ? get(ctx, incidentId) : null;
    return { writes: [{ collection: 'downtimes', record: rec }], entityType: 'downtime', entityId: id, siteId: rec.siteId, positionId, summary: { key: 'audit.downtime.record', params: { cause: rec.cause } }, extraAudits: inc ? [audit(inc, 'audit.incident.downtime', {})] : [], result: { id } };
  },
};

export const downtimeEnd = {
  cap: 'editRecords',
  validate(ctx, { downtimeId, endAt } = {}) {
    const d = ctx.repo.get('downtimes', downtimeId);
    if (!d) return 'not_found';
    if (d.endAt) return 'already_ended';
    return !isoOk(endAt) || Date.parse(endAt) <= Date.parse(d.startAt) || Date.parse(endAt) > Date.parse(ctx.now) + 60000 ? 'invalid_date' : null;
  },
  apply(ctx, { downtimeId, endAt }) {
    const d = ctx.repo.get('downtimes', downtimeId);
    return { writes: [{ collection: 'downtimes', record: { ...d, endAt, updatedAt: ctx.now } }], entityType: 'downtime', entityId: d.id, siteId: d.siteId, positionId: d.positionId, before: { endAt: null }, after: { endAt }, summary: { key: 'audit.downtime.end', params: { cause: d.cause } } };
  },
};
