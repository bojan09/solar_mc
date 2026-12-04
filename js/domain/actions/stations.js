import * as H from '../hierarchy.js';
import { isStationType, isStation } from '../stations.js';
import { outgoing, POWER_KINDS } from '../topology.js';
import { newUnit, validateNewUnit } from './equipment.js';
import { nextChildCode } from '../topology.js';
import { rules, check } from '../../core/validate.js';

const CODE = /^[A-Z0-9-]{2,40}$/;
const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const codeTaken = (repo, code) => repo.all('positions').some((p) => p.code.toUpperCase() === String(code).toUpperCase());
const today = (ctx) => ctx.now.slice(0, 10);

// Registers a transformer station in one step: its position (under a plant or block), the installed unit with its
// permanent asset ID, the installation record and an optional physical location. Nothing is written unless all of it is valid.
export const register = {
  cap: 'directEquipment',
  validate(ctx, p) {
    const parent = ctx.repo.get('positions', p.parentId);
    if (!parent) return 'not_found';
    if (!['site', 'block'].includes(parent.kind)) return 'invalid_child_kind';
    const m = ctx.repo.get('models', p.modelId);
    const type = m && ctx.repo.get('equipmentTypes', m.typeId);
    if (!isStationType(type)) return 'not_station_model';
    if (check(p.name, [rules.required(), rules.maxLen(120)])) return 'name_required';
    const code = String(p.code || '').trim().toUpperCase();
    if (code && !CODE.test(code)) return 'invalid_code_format';
    if (code && codeTaken(ctx.repo, code)) return 'code_taken';
    const dateErr = check(p.date, [rules.required(), rules.date()]);
    if (dateErr) return 'invalid_date';
    if (p.date > today(ctx)) return 'future_date';
    if (p.locationId && !ctx.repo.get('locations', p.locationId)) return 'not_found';
    return validateNewUnit(ctx, { kind: 'device', typeId: type.id }, p);
  },
  apply(ctx, p) {
    const { repo } = ctx;
    const { writes, pos, unit, site, code } = buildStation(ctx, p);
    return {
      writes: [{ collection: 'orgs', record: ctx.org }, ...writes], entityType: 'position', entityId: pos.id, siteId: site.id, positionId: pos.id,
      after: { code, equipmentId: unit.id, serial: unit.serial }, summary: { key: 'audit.station.register', params: { code, serial: unit.serial } },
      result: { id: pos.id, equipmentId: unit.id, code },
    };
  },
};

// Position, unit with asset ID, installation and optional location for one station (the caller writes ctx.org).
// `taken`: codes already generated in this batch, so automatic codes stay unique.
export function buildStation(ctx, p, taken = new Set()) {
  const { repo } = ctx;
  const parent = repo.get('positions', p.parentId);
  const m = repo.get('models', p.modelId);
  const site = H.siteOf(repo, parent.id);
  const code = String(p.code || '').trim().toUpperCase() || nextStationCode(repo, site, taken);
  taken.add(code);
  const pos = { id: ctx.newId('pos'), kind: 'device', typeId: m.typeId, parentId: parent.id, code, name: String(p.name).trim(), decommissioned: false, notes: String(p.notes || '').trim(), ...meta(ctx) };
  const unit = newUnit(ctx, { modelId: p.modelId, serial: p.serial, cost: p.cost, date: p.date, specs: p.specs });
  const at = `${p.date}T09:00:00Z`;
  const writes = [
    { collection: 'positions', record: pos }, { collection: 'equipment', record: unit },
    { collection: 'installations', record: { id: ctx.newId('ins'), equipmentId: unit.id, positionId: pos.id, from: at, to: null, reason: 'new', endReason: null, ...meta(ctx) } },
  ];
  if (p.locationId) writes.push({ collection: 'positionLocations', record: { id: ctx.newId('pl'), positionId: pos.id, locationId: p.locationId, slot: null, from: ctx.now, to: null, reason: null, endReason: null, ...meta(ctx) } });
  return { writes, pos, unit, site, code };
}

// Next free `<plant>-TR<n>` code.
export function nextStationCode(repo, site, taken = new Set()) {
  for (let n = 1; ; n++) {
    const c = `${site.code}-TR${n}`;
    if (!codeTaken(repo, c) && !taken.has(c)) return c;
  }
}

// Links inverters to a station with active AC connections. All or nothing.
export const associate = {
  cap: 'editRecords',
  validate(ctx, { stationId, inverterIds, reason }) {
    const st = ctx.repo.get('positions', stationId);
    if (!st || !isStation(ctx.repo, st)) return 'not_found';
    if (!Array.isArray(inverterIds) || !inverterIds.length) return 'nothing_selected';
    if (new Set(inverterIds).size !== inverterIds.length) return 'duplicate_selection';
    const site = H.siteOf(ctx.repo, st.id);
    for (const id of inverterIds) {
      const inv = ctx.repo.get('positions', id);
      if (!inv || inv.kind !== 'inverter') return 'not_found';
      if (H.siteOf(ctx.repo, inv.id)?.id !== site.id) return 'cross_site';
      if (outgoing(ctx.repo, inv.id).some((c) => !c.to && POWER_KINDS.includes(c.kind))) return 'inverter_linked';
    }
    return String(reason || '').trim() ? null : 'reason_required';
  },
  apply(ctx, { stationId, inverterIds, reason }) {
    const st = ctx.repo.get('positions', stationId);
    const site = H.siteOf(ctx.repo, st.id);
    const writes = inverterIds.map((id) => {
      const inv = ctx.repo.get('positions', id);
      return { collection: 'connections', record: { id: ctx.newId('con'), siteId: site.id, fromId: id, fromPort: 'AC', toId: st.id, toPort: inv.code.split('-').pop(), kind: 'ac', from: ctx.now, to: null, reason: String(reason).trim(), endReason: null, ...meta(ctx) } };
    });
    return {
      writes, entityType: 'position', entityId: st.id, siteId: site.id, positionId: st.id, reason: String(reason).trim(),
      after: { inverterIds }, summary: { key: 'audit.station.associate', params: { code: st.code, count: inverterIds.length } },
    };
  },
};
