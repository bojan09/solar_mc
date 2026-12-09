// V5.3 production records: one per plant and month (entered from a meter reading or imported from the portal's report).
import { monthOk, prodId, SOURCES, matchSite } from '../production.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const okKwh = (v) => num(v) !== null && v >= 0 && v < 1e9;
const okIrr = (v) => v === undefined || v === null || v === '' || (num(v) !== null && v > 0 && v < 400);

export const record = {
  cap: 'editRecords',
  validate(ctx, { siteId, month, kwh, irradiation, source } = {}) {
    const s = ctx.repo.get('positions', siteId);
    if (!s || s.kind !== 'site') return 'not_found';
    if (!monthOk(month) || month > ctx.today.slice(0, 7)) return 'invalid_month';
    if (!okKwh(kwh)) return 'invalid_number';
    if (!okIrr(irradiation)) return 'invalid_number';
    if (source && !SOURCES.includes(source)) return 'invalid_field';
    return null;
  },
  apply(ctx, { siteId, month, kwh, irradiation, source = 'meter', note = '' }) {
    const id = prodId(siteId, month);
    const before = ctx.repo.get('production', id);
    const rec = { id, orgId: ctx.actor.orgId, siteId, month, kwh: Math.round(kwh), irradiation: num(irradiation) ? Math.round(irradiation * 10) / 10 : null, source, note: String(note || '').trim().slice(0, 300),
      createdAt: before?.createdAt || ctx.now, createdBy: before?.createdBy || ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    const code = ctx.repo.get('positions', siteId).code;
    return { writes: [{ collection: 'production', record: rec }], entityType: 'position', entityId: siteId, siteId, positionId: siteId,
      before: before ? { kwh: before.kwh, irradiation: before.irradiation } : null, after: { kwh: rec.kwh, irradiation: rec.irradiation },
      summary: { key: 'audit.prod.record', params: { code, month, kwh: rec.kwh } } };
  },
};

// Rows already read from a file: { site (code or name), month (YYYY-MM), kwh, irradiation? }.
export const importRows = {
  cap: 'importData',
  validate(ctx, { rows, fileName } = {}) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 5000) return 'invalid_field';
    return typeof fileName === 'string' && fileName.length <= 200 ? null : 'invalid_field';
  },
  apply(ctx, { rows, fileName }) {
    const writes = []; const res = { saved: 0, updated: 0, unknownSite: 0, invalid: 0 };
    const seen = new Set();
    for (const r of rows) {
      const s = matchSite(ctx.repo, r.site);
      if (!s) { res.unknownSite += 1; continue; }
      if (!monthOk(r.month) || r.month > ctx.today.slice(0, 7) || !okKwh(r.kwh) || !okIrr(r.irradiation)) { res.invalid += 1; continue; }
      const id = prodId(s.id, r.month);
      if (seen.has(id)) { res.invalid += 1; continue; }
      seen.add(id);
      const before = ctx.repo.get('production', id);
      writes.push({ collection: 'production', record: { id, orgId: ctx.actor.orgId, siteId: s.id, month: r.month, kwh: Math.round(r.kwh), irradiation: num(r.irradiation) ? Math.round(r.irradiation * 10) / 10 : null, source: 'import', note: String(fileName).slice(0, 200),
        createdAt: before?.createdAt || ctx.now, createdBy: before?.createdBy || ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id } });
      if (before) res.updated += 1; else res.saved += 1;
    }
    return { writes, entityType: 'productionImport', entityId: String(fileName).slice(0, 200) || 'file', after: res, summary: { key: 'audit.prod.import', params: { n: res.saved + res.updated, file: String(fileName).slice(0, 200) } }, result: res };
  },
};
