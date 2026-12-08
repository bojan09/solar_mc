// V5.2 alarm import and review. Critical and major alarms on a known device become faults at once (or join the open
// fault already raised for the same alarm); minor alarms, warnings and alarms from unknown devices wait for review.
// A cleared alarm is noted on its fault; the fault itself is closed by people, not by the alarm.
import { MAX_ROWS, SOURCES, ALARM_SEVERITIES, matchDevice, dedupeKey, autoFaultLevels } from '../alarms.js';
import { buildFault } from './faults.js';
import * as H from '../hierarchy.js';

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const isoOk = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const FAULT_SEV = { critical: 'critical', major: 'major', minor: 'minor', warning: 'minor' };
const openFaultFor = (repo, positionId, a) => repo.where('faults', (f) => f.positionId === positionId && !f.resolvedAt && f.status !== 'dismissed'
  && f.alarmKey === `${String(a.code || a.name).toLowerCase()}`)[0] || null;

function faultFromAlarm(ctx, a) {
  const f = buildFault(ctx, {
    positionId: a.positionId, equipmentId: a.equipmentId, severity: FAULT_SEV[a.severity], source: 'alarm', category: 'electrical',
    title: str(a.name, 200), description: [a.code ? `${a.code} · ${a.name}` : a.name, a.device || a.serial].filter(Boolean).join(' — '),
  });
  return { ...f, createdAt: a.occurredAt, alarmId: a.id, alarmKey: String(a.code || a.name).toLowerCase() };
}

export const importAlarms = {
  cap: 'importData',
  validate(ctx, { source, fileName, rows } = {}) {
    if (!SOURCES.includes(source)) return 'invalid_field';
    if (typeof fileName !== 'string' || fileName.length > 200) return 'invalid_field';
    if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) return 'invalid_field';
    return null;
  },
  apply(ctx, { source, fileName, rows }) {
    const { repo } = ctx;
    const byKey = new Map(repo.all('alarms').map((a) => [a.dedupeKey, a]));
    const auto = autoFaultLevels(ctx.settings);
    const writes = []; const extraAudits = []; const newFaults = new Map();
    const res = { created: 0, faults: 0, linked: 0, review: 0, duplicates: 0, cleared: 0, unmatched: 0, invalid: 0 };
    for (const r of rows) {
      const v = {
        occurredAt: r.occurredAt, clearedAt: isoOk(r.clearedAt) ? r.clearedAt : '', serial: str(r.serial, 60), device: str(r.device, 120),
        code: str(r.code, 40), name: str(r.name || r.code, 200), severity: ALARM_SEVERITIES.includes(r.severity) ? r.severity : 'warning', plant: str(r.plant, 120),
      };
      if (!isoOk(v.occurredAt) || !v.name) { res.invalid += 1; continue; }
      const key = dedupeKey(v);
      const seen = byKey.get(key);
      if (seen) {
        // Same alarm again: only news is that it has cleared.
        if (v.clearedAt && !seen.clearedAt) {
          const upd = { ...seen, clearedAt: v.clearedAt, updatedAt: ctx.now };
          writes.push({ collection: 'alarms', record: upd }); byKey.set(key, upd); res.cleared += 1;
          if (seen.faultId) extraAudits.push({ action: 'alarm.cleared', entityType: 'fault', entityId: seen.faultId, siteId: seen.siteId, positionId: seen.positionId, summary: { key: 'audit.alarm.cleared', params: { name: seen.name, at: v.clearedAt } } });
        } else res.duplicates += 1;
        continue;
      }
      const m = matchDevice(repo, v);
      const a = {
        id: ctx.newId('alm'), orgId: ctx.actor.orgId, source, fileName: str(fileName, 200), ...v, dedupeKey: key,
        positionId: m?.positionId || null, equipmentId: m?.equipmentId || null, siteId: m ? H.siteOf(repo, m.positionId)?.id ?? null : null, matchedBy: m?.by || null,
        status: 'review', faultId: null, decidedBy: null, decidedAt: null, dismissReason: null, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now,
      };
      res.created += 1;
      if (!m) res.unmatched += 1;
      if (m && auto.includes(a.severity)) {
        const open = openFaultFor(repo, a.positionId, a) || newFaults.get(`${a.positionId}|${String(a.code || a.name).toLowerCase()}`);
        if (open) { a.faultId = open.id; a.status = 'fault'; res.linked += 1; }
        else {
          const f = faultFromAlarm(ctx, a);
          newFaults.set(`${a.positionId}|${f.alarmKey}`, f);
          writes.push({ collection: 'faults', record: f });
          extraAudits.push({ action: 'fault.report', entityType: 'fault', entityId: f.id, siteId: f.siteId, positionId: f.positionId, summary: { key: 'audit.alarm.fault', params: { number: f.number, name: a.name } } });
          a.faultId = f.id; a.status = 'fault'; res.faults += 1;
        }
      } else res.review += 1;
      writes.push({ collection: 'alarms', record: a }); byKey.set(key, a);
    }
    if (res.faults) writes.push({ collection: 'orgs', record: ctx.org });
    return {
      writes, extraAudits, entityType: 'alarmImport', entityId: str(fileName, 200) || source, after: res,
      summary: { key: 'audit.alarm.import', params: { n: res.created, faults: res.faults, review: res.review, file: str(fileName, 200) || source } },
      result: res,
    };
  },
};

// Review one waiting alarm: make it a fault, or dismiss it with a reason.
export const review = {
  cap: 'reportFault',
  validate(ctx, { id, decision, reason } = {}) {
    const a = ctx.repo.get('alarms', id);
    if (!a) return 'not_found';
    if (a.status !== 'review') return 'invalid_state';
    if (!['fault', 'dismiss'].includes(decision)) return 'invalid_field';
    if (decision === 'fault' && !a.positionId) return 'alarm_unmatched';
    if (decision === 'dismiss' && !ctx.can('editRecords')) return 'forbidden';
    if (decision === 'dismiss' && !str(reason, 300)) return 'reason_required';
    return null;
  },
  apply(ctx, { id, decision, reason }) {
    const a = ctx.repo.get('alarms', id);
    const base = { ...a, decidedBy: ctx.actor.id, decidedAt: ctx.now, updatedAt: ctx.now };
    if (decision === 'dismiss') {
      const upd = { ...base, status: 'dismissed', dismissReason: str(reason, 300) };
      return { writes: [{ collection: 'alarms', record: upd }], entityType: 'alarm', entityId: a.id, siteId: a.siteId, positionId: a.positionId, reason: upd.dismissReason, summary: { key: 'audit.alarm.dismiss', params: { name: a.name } } };
    }
    const open = openFaultFor(ctx.repo, a.positionId, a);
    if (open) {
      return { writes: [{ collection: 'alarms', record: { ...base, status: 'fault', faultId: open.id } }], entityType: 'alarm', entityId: a.id, siteId: a.siteId, positionId: a.positionId, summary: { key: 'audit.alarm.linked', params: { name: a.name, number: open.number } }, result: { faultId: open.id } };
    }
    const f = faultFromAlarm(ctx, a);
    return {
      writes: [{ collection: 'faults', record: f }, { collection: 'alarms', record: { ...base, status: 'fault', faultId: f.id } }, { collection: 'orgs', record: ctx.org }],
      entityType: 'fault', entityId: f.id, siteId: f.siteId, positionId: f.positionId, summary: { key: 'audit.alarm.fault', params: { number: f.number, name: a.name } }, result: { faultId: f.id },
    };
  },
};

// Tie an alarm from an unknown device to a position (the device name or serial was not in the register).
export const assign = {
  cap: 'editRecords',
  validate(ctx, { id, positionId } = {}) {
    const a = ctx.repo.get('alarms', id);
    if (!a) return 'not_found';
    if (a.status !== 'review') return 'invalid_state';
    return ctx.repo.get('positions', positionId) ? null : 'not_found';
  },
  apply(ctx, { id, positionId }) {
    const a = ctx.repo.get('alarms', id);
    const upd = { ...a, positionId, equipmentId: H.currentEquipment(ctx.repo, positionId)?.id || null, siteId: H.siteOf(ctx.repo, positionId)?.id ?? null, matchedBy: 'manual', updatedAt: ctx.now };
    return { writes: [{ collection: 'alarms', record: upd }], entityType: 'alarm', entityId: a.id, siteId: upd.siteId, positionId, summary: { key: 'audit.alarm.assign', params: { name: a.name, code: ctx.repo.get('positions', positionId).code } } };
  },
};
