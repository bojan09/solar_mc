import * as H from '../hierarchy.js';
import { ALLOWED_CHILDREN, CONNECTION_KINDS, LOCATION_KINDS, POWER_KINDS, outgoing, locationLink, wouldCycle, nextChildCode } from '../topology.js';
import { rules, check } from '../../core/validate.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const CODE = /^[A-Z0-9-]{2,40}$/;
const codeTaken = (repo, code) => repo.all('positions').some((p) => p.code.toUpperCase() === String(code).toUpperCase());
const reasonOk = (r) => String(r || '').trim().length > 0;
const posAudit = (ctx, p, key, params = {}) => ({ entityType: 'position', entityId: p.id, siteId: H.siteOf(ctx.repo, p.id)?.id ?? p.id, positionId: p.id, summary: { key, params: { code: p.code, ...params } } });
const newPos = (ctx, parent, kind, code, name, extra = {}) => ({ id: ctx.newId('pos'), kind, parentId: parent.id, code, name, decommissioned: false, notes: '', ...extra, ...meta(ctx) });

// One position under a parent (block, inverter, device). Kinds follow ALLOWED_CHILDREN; devices carry a type.
export const createPosition = {
  cap: 'editRecords',
  validate(ctx, { parentId, kind, code, name, typeId, ratedKw }) {
    const parent = ctx.repo.get('positions', parentId);
    if (!parent) return 'not_found';
    if (!(ALLOWED_CHILDREN[parent.kind] || []).includes(kind)) return 'invalid_child_kind';
    if (code && !CODE.test(String(code).trim().toUpperCase())) return 'invalid_code_format';
    if (code && codeTaken(ctx.repo, code)) return 'code_taken';
    if (kind === 'device') { const t = ctx.repo.get('equipmentTypes', typeId); if (!t || t.positionKind !== 'device') return 'invalid_field'; }
    if (kind === 'inverter' && check(ratedKw, [rules.number({ min: 0 })])) return 'invalid_number';
    return check(name, [rules.required()]) ? 'name_required' : null;
  },
  apply(ctx, { parentId, kind, code, name, typeId, ratedKw, dcKWp }) {
    const parent = ctx.repo.get('positions', parentId);
    const c = String(code || nextChildCode(ctx.repo, parent, kind)).trim().toUpperCase();
    const extra = kind === 'device' ? { typeId } : kind === 'inverter' ? { ratedKw: ratedKw ? Number(ratedKw) : null, dcKWp: dcKWp ? Number(dcKWp) : null } : {};
    const p = newPos(ctx, parent, kind, c, String(name).trim(), extra);
    return { writes: [{ collection: 'positions', record: p }], ...posAudit(ctx, p, 'audit.topology.create', { kind: { t: `kind.${kind}` } }), after: { code: c, kind }, result: { id: p.id } };
  },
};

// Inverter DC side in one step: MPPTs × strings × modules, plus explicit string → MPPT connections.
export const bulkDc = {
  cap: 'editRecords',
  validate(ctx, { inverterId, mppts, stringsPerMppt, modulesPerString }) {
    const inv = ctx.repo.get('positions', inverterId);
    if (!inv || inv.kind !== 'inverter') return 'not_found';
    if (H.childrenOf(ctx.repo, inv.id).length) return 'dc_exists';
    for (const [v, max] of [[mppts, 24], [stringsPerMppt, 8], [modulesPerString, 40]]) if (!(Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= max)) return 'invalid_number';
    return null;
  },
  apply(ctx, { inverterId, mppts, stringsPerMppt, modulesPerString }) {
    const inv = ctx.repo.get('positions', inverterId);
    const siteId = H.siteOf(ctx.repo, inv.id).id;
    const pad = (v) => String(v).padStart(2, '0');
    const writes = [];
    let s = 0, mods = 0;
    for (let m = 1; m <= mppts; m++) {
      const mp = newPos(ctx, inv, 'mppt', `${inv.code}-M${pad(m)}`, `MPPT ${m}`);
      writes.push({ collection: 'positions', record: mp });
      for (let k = 0; k < stringsPerMppt; k++) {
        s++;
        const str = newPos(ctx, mp, 'string', `${inv.code}-S${pad(s)}`, `Стринг ${s}`, { moduleCount: Number(modulesPerString) });
        writes.push({ collection: 'positions', record: str });
        writes.push({ collection: 'connections', record: { id: ctx.newId('con'), siteId, fromId: str.id, fromPort: '+/-', toId: mp.id, toPort: `IN${k + 1}`, kind: 'dc', from: ctx.now, to: null, reason: 'Нова конфигурација', endReason: null, ...meta(ctx) } });
        for (let j = 1; j <= modulesPerString; j++) { writes.push({ collection: 'positions', record: newPos(ctx, str, 'module', `${str.code}-${pad(j)}`, `Модул ${j}`) }); mods++; }
      }
    }
    return { writes, ...posAudit(ctx, inv, 'audit.topology.bulkDc', { mppts, strings: s, modules: mods }), after: { mppts, strings: s, modules: mods }, result: { strings: s, modules: mods } };
  },
};

export const locationCreate = {
  cap: 'editRecords',
  validate(ctx, { siteId, parentId, kind, code, name }) {
    if (ctx.repo.get('positions', siteId)?.kind !== 'site') return 'not_found';
    if (parentId && ctx.repo.get('locations', parentId)?.siteId !== siteId) return 'not_found';
    if (!LOCATION_KINDS.includes(kind)) return 'invalid_field';
    if (check(code, [rules.required()])) return 'invalid_code_format';
    if (ctx.repo.all('locations').some((l) => l.siteId === siteId && l.code.toUpperCase() === String(code).trim().toUpperCase())) return 'code_taken';
    return check(name, [rules.required()]) ? 'name_required' : null;
  },
  apply(ctx, { siteId, parentId, kind, code, name, x, y }) {
    const l = { id: ctx.newId('loc'), siteId, parentId: parentId || null, kind, code: String(code).trim().toUpperCase(), name: String(name).trim(), x: x ?? null, y: y ?? null, notes: '', ...meta(ctx) };
    return { writes: [{ collection: 'locations', record: l }], entityType: 'location', entityId: l.id, siteId, summary: { key: 'audit.topology.locationCreate', params: { code: l.code, name: l.name } }, result: { id: l.id } };
  },
};

// Move a position to a location (and slot). The previous link is closed, never edited.
export const setLocation = {
  cap: 'editRecords',
  validate(ctx, { positionId, locationId, reason }) {
    const p = ctx.repo.get('positions', positionId);
    const l = ctx.repo.get('locations', locationId);
    if (!p || !l) return 'not_found';
    if (l.siteId !== H.siteOf(ctx.repo, p.id)?.id) return 'cross_site';
    const cur = locationLink(ctx.repo, p.id);
    if (cur && cur.locationId === locationId) return 'no_change';
    return cur && !reasonOk(reason) ? 'reason_required' : null;
  },
  apply(ctx, { positionId, locationId, slot, reason }) {
    const p = ctx.repo.get('positions', positionId);
    const cur = locationLink(ctx.repo, p.id);
    const l = ctx.repo.get('locations', locationId);
    const writes = [];
    if (cur) writes.push({ collection: 'positionLocations', record: stamp(ctx, { ...cur, to: ctx.now, endReason: String(reason).trim() }) });
    writes.push({ collection: 'positionLocations', record: { id: ctx.newId('pl'), positionId: p.id, locationId, slot: String(slot || '').trim() || null, from: ctx.now, to: null, reason: String(reason || '').trim() || null, endReason: null, ...meta(ctx) } });
    return {
      writes, ...posAudit(ctx, p, 'audit.topology.locate', { location: l.code }), reason: String(reason || '').trim() || null,
      before: cur ? { locationId: cur.locationId } : null, after: { locationId, slot: slot || null },
    };
  },
};

export const connect = {
  cap: 'editRecords',
  validate(ctx, { fromId, fromPort, toId, kind, reason }) {
    const a = ctx.repo.get('positions', fromId), b = ctx.repo.get('positions', toId);
    if (!a || !b) return 'not_found';
    if (a.id === b.id) return 'self_connection';
    if (!CONNECTION_KINDS.includes(kind)) return 'invalid_field';
    if (H.siteOf(ctx.repo, a.id)?.id !== H.siteOf(ctx.repo, b.id)?.id) return 'cross_site';
    const out = outgoing(ctx.repo, a.id);
    if (out.some((c) => c.toId === b.id)) return 'already_connected';
    const port = String(fromPort || '').trim() || null;
    if (POWER_KINDS.includes(kind) && out.some((c) => POWER_KINDS.includes(c.kind) && (c.fromPort || null) === port)) return 'port_busy';
    if (POWER_KINDS.includes(kind) && wouldCycle(ctx.repo, a.id, b.id)) return 'would_cycle';
    return reasonOk(reason) ? null : 'reason_required';
  },
  apply(ctx, { fromId, fromPort, toId, toPort, kind, reason }) {
    const a = ctx.repo.get('positions', fromId), b = ctx.repo.get('positions', toId);
    const c = { id: ctx.newId('con'), siteId: H.siteOf(ctx.repo, a.id).id, fromId, fromPort: String(fromPort || '').trim() || null, toId, toPort: String(toPort || '').trim() || null, kind, from: ctx.now, to: null, reason: String(reason).trim(), endReason: null, ...meta(ctx) };
    return { writes: [{ collection: 'connections', record: c }], ...posAudit(ctx, a, 'audit.topology.connect', { to: b.code, kind: kind.toUpperCase() }), after: { toId, kind }, reason: c.reason, result: { id: c.id } };
  },
};

export const disconnect = {
  cap: 'editRecords',
  validate(ctx, { connectionId, reason }) {
    const c = ctx.repo.get('connections', connectionId);
    if (!c) return 'not_found';
    if (c.to) return 'already_ended';
    return reasonOk(reason) ? null : 'reason_required';
  },
  apply(ctx, { connectionId, reason }) {
    const c = ctx.repo.get('connections', connectionId);
    const a = ctx.repo.get('positions', c.fromId), b = ctx.repo.get('positions', c.toId);
    return {
      writes: [{ collection: 'connections', record: stamp(ctx, { ...c, to: ctx.now, endReason: String(reason).trim() }) }],
      ...posAudit(ctx, a, 'audit.topology.disconnect', { to: b?.code || '', kind: c.kind.toUpperCase() }), reason: String(reason).trim(), before: { active: true }, after: { active: false },
    };
  },
};
