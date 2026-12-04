// Fault reports and condition reports (V2.10). Pure helpers.
import * as H from './hierarchy.js';
import { PRIORITIES } from './priority.js';

export const FAULT_STATUSES = ['new', 'triaged', 'wo_created', 'resolved', 'dismissed'];
export const FAULT_OPEN = ['new', 'triaged'];
export const SEVERITIES = ['minor', 'major', 'critical'];
export const FAULT_SOURCES = ['manual', 'inspection', 'condition', 'status'];
export const SEVERITY_FLOOR = { minor: 'low', major: 'medium', critical: 'high' };
export const RATINGS = [5, 4, 3, 2, 1];
export const RATING_KEY = { 5: 'excellent', 4: 'good', 3: 'fair', 2: 'poor', 1: 'failed' };
export const FAULT_POSITION_KINDS = ['site', 'block', 'inverter', 'device', 'mppt', 'string', 'module'];

export const maxPriority = (a, b) => (PRIORITIES.indexOf(a) >= PRIORITIES.indexOf(b) ? a : b);
export const severityFloor = (severities) => severities.reduce((p, s) => maxPriority(p, SEVERITY_FLOOR[s] || 'low'), 'low');
export const maxSeverity = (list) => list.reduce((m, s) => (SEVERITIES.indexOf(s) > SEVERITIES.indexOf(m) ? s : m), 'minor');
export const ratingSeverity = (rating) => (Number(rating) <= 1 ? 'critical' : 'major');

// Lowest common ancestor of several positions (the WO position when faults are grouped).
export function commonAncestor(repo, ids) {
  const paths = ids.map((id) => H.positionPath(repo, id).map((p) => p.id));
  if (!paths.length) return null;
  let common = paths[0];
  for (const p of paths.slice(1)) {
    let i = 0;
    while (i < common.length && i < p.length && common[i] === p[i]) i++;
    common = common.slice(0, i);
  }
  return common.length ? common[common.length - 1] : null;
}

export const faultsOfWo = (repo, woId) => repo.where('faults', (f) => f.woId === woId);
// Newest first; the sequential number breaks ties between reports saved in the same instant.
export const latestCondition = (repo, equipmentId) => repo.where('conditionReports', (c) => c.equipmentId === equipmentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number.localeCompare(a.number))[0] || null;

// Timeline for a position (and its current unit): inspections, faults, condition reports — newest first.
export function assetHistory(repo, positionId, equipmentId = null) {
  const ev = [];
  for (const i of repo.where('inspections', (x) => x.positionId === positionId)) ev.push({ at: i.submittedAt || i.createdAt, kind: 'inspection', rec: i });
  for (const f of repo.where('faults', (x) => x.positionId === positionId || (equipmentId && x.equipmentId === equipmentId))) ev.push({ at: f.createdAt, kind: 'fault', rec: f });
  for (const c of repo.where('conditionReports', (x) => x.positionId === positionId || (equipmentId && x.equipmentId === equipmentId))) ev.push({ at: c.createdAt, kind: 'condition', rec: c });
  return ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
