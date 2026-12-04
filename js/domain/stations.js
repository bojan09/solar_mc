// V2.5 P2 transformer stations. A station is a device position whose equipment type is flagged `station`.
// Everything here is derived: associations come from active electrical connections, maintenance from work orders,
// inspections, faults and plans on the station and its installed unit.
import * as H from './hierarchy.js';
import { incoming, outgoing } from './topology.js';
import { DONE } from './workorders.js';
import { FAULT_OPEN } from './faults.js';
import { INS_OPEN } from './inspections.js';
import { OCC_OPEN } from './pm.js';

export const isStationType = (type) => !!type && type.station === true && type.positionKind === 'device';
export const isStation = (repo, p) => !!p && p.kind === 'device' && isStationType(repo.get('equipmentTypes', p.typeId));
export const stationTypes = (repo) => repo.all('equipmentTypes').filter(isStationType);
export const stations = (repo) => repo.all('positions').filter((p) => isStation(repo, p) && !p.decommissioned).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

// The block a station sits in (null when it hangs directly under its plant).
export function blockOf(repo, id) {
  const p = repo.get('positions', id);
  const parent = p && repo.get('positions', p.parentId);
  return parent?.kind === 'block' ? parent : null;
}

const active = (c) => !c.to;
const unitOf = (repo, pos) => H.currentEquipment(repo, pos.id);

// Equipment linked to a station through active connections.
// inverters: AC links from inverters into the station. protection / other: devices connected either way (power or communication excluded for inverters).
export function associated(repo, id) {
  const station = repo.get('positions', id);
  const row = (pos, connection, direction) => ({ pos, unit: unitOf(repo, pos), connection, direction });
  const inverters = [], protection = [], other = [];
  const seen = new Set();
  for (const c of incoming(repo, id).filter(active)) {
    const pos = repo.get('positions', c.fromId);
    if (!pos || pos.decommissioned || seen.has(`${pos.id}`)) continue;
    if (pos.kind === 'inverter' && c.kind === 'ac') { inverters.push(row(pos, c, 'in')); seen.add(pos.id); }
  }
  for (const [list, dir] of [[incoming(repo, id), 'in'], [outgoing(repo, id), 'out']]) {
    for (const c of list.filter(active)) {
      const pos = repo.get('positions', dir === 'in' ? c.fromId : c.toId);
      if (!pos || pos.decommissioned || pos.kind !== 'device' || pos.id === station?.id || seen.has(pos.id)) continue;
      seen.add(pos.id);
      const cat = repo.get('equipmentTypes', pos.typeId)?.category;
      (['protection', 'distribution'].includes(cat) ? protection : other).push(row(pos, c, dir));
    }
  }
  const byCode = (a, b) => a.pos.code.localeCompare(b.pos.code, undefined, { numeric: true });
  return { inverters: inverters.sort(byCode), protection: protection.sort(byCode), other: other.sort(byCode) };
}

// Inverters of the station's plant that are not yet linked to any station (candidates for association).
export function unassignedInverters(repo, stationId) {
  const site = H.siteOf(repo, stationId);
  if (!site) return [];
  return H.subtree(repo, site.id).filter((p) => p.kind === 'inverter' && !outgoing(repo, p.id).some((c) => active(c) && c.kind === 'ac'))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

// Positions and units whose records belong to the station: itself, its installed unit and every unit it ever held.
export function scope(repo, id) {
  const posIds = new Set([id]);
  const unitIds = new Set(repo.where('installations', (i) => i.positionId === id).map((i) => i.equipmentId));
  return { posIds, unitIds };
}
const mine = (s, r) => s.posIds.has(r.positionId) || (r.equipmentId && s.unitIds.has(r.equipmentId));

export function maintenance(repo, id, today) {
  const s = scope(repo, id);
  const wos = repo.where('workOrders', (w) => mine(s, w));
  const open = wos.filter((w) => !DONE.includes(w.status) && w.status !== 'cancelled');
  const completed = wos.filter((w) => DONE.includes(w.status));
  const faults = repo.where('faults', (f) => mine(s, f));
  const inspections = repo.where('inspections', (i) => s.posIds.has(i.positionId));
  const schedules = repo.where('pmSchedules', (x) => s.posIds.has(x.positionId));
  const sched = new Set(schedules.map((x) => x.id));
  const occurrences = repo.where('pmOccurrences', (o) => sched.has(o.scheduleId) && OCC_OPEN.includes(o.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return {
    open, completed, faults, openFaults: faults.filter((f) => FAULT_OPEN.includes(f.status)),
    inspections, openInspections: inspections.filter((i) => INS_OPEN.includes(i.status)), occurrences,
    nextDue: occurrences[0] || null, overdue: occurrences.filter((o) => o.dueDate < today).length,
  };
}

// One row per station for the list and exports.
export function summary(repo, station, today) {
  const unit = unitOf(repo, station);
  const model = unit && repo.get('models', unit.modelId);
  const site = H.siteOf(repo, station.id);
  const block = blockOf(repo, station.id);
  const a = associated(repo, station.id);
  const m = maintenance(repo, station.id, today);
  const acKw = a.inverters.reduce((sum, r) => sum + (repo.get('models', r.unit?.modelId)?.ratedKw || 0), 0);
  return {
    station, unit, model, site, block, inverters: a.inverters.length, protection: a.protection.length,
    ratedKva: model?.specs?.ratedKva ?? null, acKw, openWos: m.open.length, openFaults: m.openFaults.length, nextDue: m.nextDue?.dueDate || null,
    status: unit?.status || 'empty',
  };
}
