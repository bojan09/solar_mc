import { SOURCES, indicatorKey, levelOf, applies } from '../condition.js';
import { currentPosition, siteOf } from '../hierarchy.js';

const num = (v) => (v === '' || v == null ? null : Number(v));
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const nowOk = (ctx, at) => !Number.isNaN(Date.parse(at)) && Date.parse(at) <= Date.parse(ctx.now) + 60000;
const thr = (p) => ({ warnHigh: num(p.warnHigh), critHigh: num(p.critHigh), warnLow: num(p.warnLow), critLow: num(p.critLow) });
function thresholdsOk(t) {
  const vals = Object.values(t);
  if (vals.some((v) => v !== null && !Number.isFinite(v))) return false;
  if (vals.every((v) => v === null)) return false;
  if (t.warnHigh !== null && t.critHigh !== null && t.critHigh < t.warnHigh) return false;
  if (t.warnLow !== null && t.critLow !== null && t.critLow > t.warnLow) return false;
  return true;
}
const audit = (type, id, key, params) => ({ entityType: type, entityId: id, siteId: null, positionId: null, summary: { key, params } });

// Owner (manageCatalog): configure condition indicators and thresholds.
export const indicatorSave = {
  cap: 'manageCatalog',
  validate(ctx, p = {}) {
    if (p.id && !ctx.repo.get('conditionIndicators', p.id)) return 'not_found';
    if (str(p.name?.mk, 80).length < 2 || str(p.name?.en, 80).length < 2) return 'title_required';
    if (!p.id && !indicatorKey(p.key)) return 'invalid_field';
    if (!p.id && ctx.repo.where('conditionIndicators', (i) => i.key === indicatorKey(p.key)).length) return 'code_taken';
    if (!thresholdsOk(thr(p))) return 'invalid_threshold';
    if (p.modelId && !ctx.repo.get('models', p.modelId)) return 'not_found';
    if (p.typeId && !ctx.repo.get('equipmentTypes', p.typeId)) return 'not_found';
    return null;
  },
  apply(ctx, p) {
    const cur = p.id ? ctx.repo.get('conditionIndicators', p.id) : null;
    const rec = { ...(cur || { id: ctx.newId('cin'), orgId: ctx.actor.orgId, key: indicatorKey(p.key), createdAt: ctx.now, active: true }), name: { mk: str(p.name.mk, 80), en: str(p.name.en, 80) }, unit: str(p.unit, 12), ...thr(p), modelId: p.modelId || null, typeId: p.typeId || null, source: str(p.limitSource, 160), updatedAt: ctx.now };
    return { writes: [{ collection: 'conditionIndicators', record: rec }], ...audit('indicator', rec.id, 'audit.condition.indicator', { name: rec.name.en }), result: { id: rec.id } };
  },
};
export const indicatorActive = {
  cap: 'manageCatalog',
  validate(ctx, { id, active } = {}) { return !ctx.repo.get('conditionIndicators', id) ? 'not_found' : typeof active !== 'boolean' ? 'invalid_field' : null; },
  apply(ctx, { id, active }) { const i = ctx.repo.get('conditionIndicators', id); return { noop: i.active === active, writes: [{ collection: 'conditionIndicators', record: { ...i, active, updatedAt: ctx.now } }], ...audit('indicator', id, 'audit.condition.active', { name: i.name.en, active: active ? 'on' : 'off' }) }; },
};

// A reading. Technicians may record readings taken during maintenance; the person and the source are always recorded.
function readingError(ctx, p, source) {
  const eq = ctx.repo.get('equipment', p.equipmentId), ind = ctx.repo.get('conditionIndicators', p.indicatorId);
  if (!eq || !ind || !ind.active) return 'not_found';
  if (!applies(ctx.repo, ind, eq)) return 'indicator_not_applicable';
  if (!Number.isFinite(Number(p.value)) || p.value === '' || p.value === null) return 'invalid_number';
  if (!p.at || !nowOk(ctx, p.at)) return 'invalid_date';
  if (!SOURCES.includes(source)) return 'invalid_field';
  if (ctx.repo.where('measurements', (m) => m.equipmentId === p.equipmentId && m.indicatorId === p.indicatorId && m.at === p.at).length) return 'duplicate';
  return null;
}
const readingRec = (ctx, p, source) => { const eq = ctx.repo.get('equipment', p.equipmentId); const pos = currentPosition(ctx.repo, eq.id); return { id: ctx.newId('mea'), orgId: ctx.actor.orgId, equipmentId: eq.id, positionId: pos?.id || null, siteId: pos ? siteOf(ctx.repo, pos.id)?.id || null : null, indicatorId: p.indicatorId, value: Number(p.value), at: p.at, source, sourceRef: str(p.sourceRef, 120), enteredBy: ctx.actor.id, enteredAt: ctx.now, faultId: null }; };
export const measurementRecord = {
  cap: 'updateWO',
  validate(ctx, p = {}) { return readingError(ctx, p, p.source || 'manual'); },
  apply(ctx, p) {
    const rec = readingRec(ctx, p, p.source || 'manual');
    const ind = ctx.repo.get('conditionIndicators', p.indicatorId);
    const level = levelOf(ind, rec.value);
    return { writes: [{ collection: 'measurements', record: rec }], entityType: 'equipment', entityId: rec.equipmentId, siteId: rec.siteId, positionId: rec.positionId, summary: { key: 'audit.condition.measurement', params: { name: ind.name.en, value: rec.value, level } }, result: { id: rec.id, level } };
  },
};
// Owner: a batch from a file (rows already parsed by the screen). All rows are validated first; nothing is written when one fails.
export const measurementImport = {
  cap: 'editRecords',
  validate(ctx, { rows } = {}) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 2000) return 'invalid_field';
    const seen = new Set(); const bad = [];
    rows.forEach((r, i) => { const k = `${r.equipmentId}|${r.indicatorId}|${r.at}`; const e = seen.has(k) ? 'duplicate' : readingError(ctx, r, 'import'); seen.add(k); if (e) bad.push(`${i + 1}:${e}`); });
    return bad.length ? { code: 'import_invalid', details: bad.slice(0, 5) } : null;
  },
  apply(ctx, { rows }) {
    const recs = rows.map((r) => readingRec(ctx, r, 'import'));
    return { writes: recs.map((record) => ({ collection: 'measurements', record })), entityType: 'org', entityId: ctx.org.id, siteId: null, positionId: null, summary: { key: 'audit.condition.import', params: { n: recs.length } }, result: { imported: recs.length } };
  },
};
export const measurementLink = {
  cap: 'editRecords',
  validate(ctx, { measurementId, faultId } = {}) { return !ctx.repo.get('measurements', measurementId) || !ctx.repo.get('faults', faultId) ? 'not_found' : null; },
  apply(ctx, { measurementId, faultId }) { const m = ctx.repo.get('measurements', measurementId); return { writes: [{ collection: 'measurements', record: { ...m, faultId } }], entityType: 'equipment', entityId: m.equipmentId, siteId: m.siteId, positionId: m.positionId, summary: { key: 'audit.condition.link', params: {} } }; },
};
