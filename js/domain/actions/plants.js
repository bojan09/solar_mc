import { PLANT_STATUSES, MOUNTING, PLANT_CODE, PLANT_FIELDS } from '../plants.js';
import { rules, check } from '../../core/validate.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const NUM = ['lat', 'lng', 'exportLimitKw'];

function validate(ctx, f, selfId) {
  if ('code' in f) {
    const code = String(f.code || '').trim().toUpperCase();
    if (!PLANT_CODE.test(code)) return 'invalid_code_format';
    if (ctx.repo.all('positions').some((p) => p.id !== selfId && p.code.toUpperCase() === code)) return 'code_taken';
  }
  if ('name' in f && check(f.name, [rules.required(), rules.minLen(3)])) return 'name_required';
  if ('city' in f && check(f.city, [rules.required()])) return 'city_required';
  if ('lat' in f && check(f.lat, [rules.number({ min: -90, max: 90 })])) return 'invalid_coordinates';
  if ('lng' in f && check(f.lng, [rules.number({ min: -180, max: 180 })])) return 'invalid_coordinates';
  if ('commissionedAt' in f && check(f.commissionedAt, [rules.date()])) return 'invalid_date';
  if ('status' in f && !PLANT_STATUSES.includes(f.status)) return 'invalid_status';
  if ('mounting' in f && f.mounting && !MOUNTING.includes(f.mounting)) return 'invalid_field';
  if ('exportLimitKw' in f && check(f.exportLimitKw, [rules.number({ min: 0, max: 1e6 })])) return 'invalid_number';
  return null;
}
function norm(f) {
  const out = {};
  for (const k of PLANT_FIELDS) {
    if (!(k in f)) continue;
    const v = f[k];
    if (NUM.includes(k)) out[k] = v === '' || v === null || v === undefined ? null : Number(v);
    else out[k] = typeof v === 'string' ? v.trim() : v;
  }
  if ('code' in out) out.code = String(out.code).toUpperCase();
  if ('commissionedAt' in out && !out.commissionedAt) out.commissionedAt = null;
  return out;
}

export const create = {
  cap: 'configure',
  validate(ctx, p) {
    for (const k of ['code', 'name', 'city']) if (!(k in p)) return k === 'code' ? 'invalid_code_format' : k === 'name' ? 'name_required' : 'city_required';
    return validate(ctx, p, null);
  },
  apply(ctx, p) {
    const f = norm(p);
    const site = {
      id: ctx.newId('pos'), kind: 'site', parentId: null, decommissioned: false, notes: '', address: '', description: '', lat: null, lng: null,
      commissionedAt: null, status: 'commissioning', gridPoint: '', voltageLevel: '', mounting: 'ground', exportLimitKw: null, dso: '', ...f, ...meta(ctx),
    };
    return {
      writes: [{ collection: 'positions', record: site }], entityType: 'position', entityId: site.id, siteId: site.id, positionId: site.id,
      after: f, summary: { key: 'audit.plant.create', params: { code: site.code, name: site.name } }, result: { id: site.id },
    };
  },
};

export const update = {
  cap: 'editRecords',
  validate(ctx, { plantId, changes = {} }) {
    const p = ctx.repo.get('positions', plantId);
    if (!p || p.kind !== 'site') return 'not_found';
    for (const k of Object.keys(changes)) if (!PLANT_FIELDS.includes(k)) return 'invalid_field';
    if ('code' in changes && changes.code !== p.code && !ctx.can('configure')) return 'forbidden';
    return validate(ctx, changes, plantId);
  },
  apply(ctx, { plantId, changes }) {
    const p = ctx.repo.get('positions', plantId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(norm(changes))) if ((p[k] ?? null) !== (v ?? null) && !((p[k] ?? '') === '' && (v ?? '') === '')) { before[k] = p[k] ?? null; after[k] = v; }
    return {
      noop: !Object.keys(after).length, writes: [{ collection: 'positions', record: { ...p, ...after, updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      entityType: 'position', entityId: p.id, siteId: p.id, positionId: p.id, before, after,
      summary: { key: 'audit.plant.update', params: { code: p.code, fields: Object.keys(after).join(', ') } },
    };
  },
};
