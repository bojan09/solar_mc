import { checkIntegrity } from './integrity.js';
import * as H from './hierarchy.js';
import { isActive } from './workorders.js';
import { FAULT_OPEN } from './faults.js';
import { partQty } from './inventory.js';
import { warrantyRows } from './warranty.js';

// V4.16 data quality. Checks read the data and describe problems with a severity and a suggested correction; they never change data.
export const SEVERITIES = ['critical', 'major', 'minor'];
export const ISSUE_STATUSES = ['open', 'acknowledged', 'ignored', 'resolved'];
export const fingerprint = (rule, collection, id) => `dq_${rule}_${collection}_${id}`;
const iss = (rule, severity, collection, id, link, params = {}) => ({ rule, severity, collection, id, link, params });

export function detect(repo, today) {
  const out = [];
  // 1. relationship problems found by the integrity checker
  for (const v of checkIntegrity(repo)) out.push(iss(`int_${v.rule}`, v.severity === 'critical' ? 'critical' : 'minor', v.collection, v.id, null, { detail: v.message }));
  const eqs = repo.all('equipment');
  // 2. duplicate serial numbers (same manufacturer model)
  const bySerial = new Map();
  for (const e of eqs) { if (!e.serial) continue; const k = `${e.modelId}|${String(e.serial).trim().toLowerCase()}`; if (!bySerial.has(k)) bySerial.set(k, []); bySerial.get(k).push(e); }
  for (const list of bySerial.values()) if (list.length > 1) for (const e of list) out.push(iss('dup_serial', 'critical', 'equipment', e.id, `#/units/${e.id}`, { serial: e.serial }));
  // 3. missing equipment information
  for (const e of eqs) {
    const missing = [!e.serial && 'serial', !e.commissionedAt && 'commissionedAt', !e.modelId && 'model'].filter(Boolean);
    if (missing.length) out.push(iss('missing_info', missing.includes('serial') || missing.includes('model') ? 'major' : 'minor', 'equipment', e.id, `#/units/${e.id}`, { fields: missing.join(', ') }));
  }
  // 4. status that contradicts the open work
  const activeWoUnits = new Set(repo.all('workOrders').filter(isActive).map((w) => w.equipmentId).filter(Boolean));
  const openFaultUnits = new Set(repo.all('faults').filter((f) => FAULT_OPEN.includes(f.status) && f.equipmentId).map((f) => f.equipmentId));
  for (const e of eqs) {
    if (!H.currentPosition(repo, e.id)) continue;
    if (e.status === 'in_maintenance' && !activeWoUnits.has(e.id)) out.push(iss('status_no_wo', 'major', 'equipment', e.id, `#/units/${e.id}`, { status: e.status }));
    if (e.status === 'not_working' && !activeWoUnits.has(e.id) && !openFaultUnits.has(e.id)) out.push(iss('status_no_work', 'major', 'equipment', e.id, `#/units/${e.id}`, { status: e.status }));
  }
  // 5. topology: a position whose parent is missing is caught above; an inverter that feeds nothing is reported
  for (const p of repo.all('positions')) if (p.kind === 'inverter') { const hasAc = repo.where('connections', (c) => c.fromId === p.id && c.kind === 'ac' && !c.to).length; if (!hasAc) out.push(iss('inverter_no_ac', 'minor', 'positions', p.id, `#/positions/${p.id}?tab=topology`, { code: p.code })); }
  // 6. inventory
  for (const p of repo.all('parts')) { if (partQty(repo, p.id) < 0) out.push(iss('negative_stock', 'critical', 'parts', p.id, `#/parts/${p.id}`, { part: p.name })); }
  for (const m of repo.all('stockMovements')) if (!repo.get('parts', m.partId)) out.push(iss('movement_no_part', 'critical', 'stockMovements', m.id, null, {}));
  // 7. warranty
  for (const r of warrantyRows(repo, today)) if (!r.retired && r.problems.some((x) => x !== 'no_document')) out.push(iss('warranty_incomplete', 'minor', 'equipment', r.unit.id, `#/units/${r.unit.id}`, { fields: r.problems.filter((x) => x !== 'no_document').join(', ') }));
  // 8. timestamps
  for (const w of repo.all('workOrders')) {
    const t = [w.reportedAt, w.startedAt, w.completedAt].filter(Boolean);
    if (t.some((x, i) => i && x < t[i - 1])) out.push(iss('wo_time_order', 'major', 'workOrders', w.id, `#/work-orders/${w.id}`, { number: w.number }));
    if (w.type === 'corrective' && ['completed', 'closed'].includes(w.status) && !w.equipmentId) out.push(iss('wo_no_equipment', 'minor', 'workOrders', w.id, `#/work-orders/${w.id}`, { number: w.number }));
  }
  for (const i of repo.all('incidents')) if (i.resolvedAt && i.resolvedAt < i.startedAt) out.push(iss('incident_time_order', 'major', 'incidents', i.id, `#/incidents/${i.id}`, { number: i.number }));
  for (const d of repo.all('downtimes')) if (d.endAt && d.endAt <= d.startAt) out.push(iss('downtime_time_order', 'major', 'downtimes', d.id, null, {}));
  // 9. required documentation: every model in use should have a manual or datasheet
  const used = new Set(eqs.map((e) => e.modelId));
  for (const m of repo.all('models')) {
    if (!used.has(m.id)) continue;
    const has = repo.where('documents', (d) => d.ownerType === 'model' && d.ownerId === m.id && ['manual', 'datasheet'].includes(d.kind)).length;
    if (!has) out.push(iss('model_no_doc', 'minor', 'models', m.id, `#/models/${m.id}`, { model: `${m.manufacturer} ${m.model}` }));
  }
  const seen = new Set();
  return out.filter((x) => { const k = fingerprint(x.rule, x.collection, x.id); if (seen.has(k)) return false; seen.add(k); return true; });
}
export const SUGGEST = { dup_serial: 'fix_serial', missing_info: 'complete_unit', status_no_wo: 'check_status', status_no_work: 'check_status', inverter_no_ac: 'add_connection', negative_stock: 'adjust_stock', movement_no_part: 'investigate', warranty_incomplete: 'complete_warranty', wo_time_order: 'check_times', wo_no_equipment: 'link_unit', incident_time_order: 'check_times', downtime_time_order: 'check_times', model_no_doc: 'upload_doc' };
export const suggestionOf = (rule) => SUGGEST[rule] || (rule.startsWith('int_') ? 'fix_reference' : 'investigate');
