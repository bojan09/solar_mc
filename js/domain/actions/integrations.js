import { CATALOG, OWNER_SETTABLE, DEFAULT_MAPPING, integrationOf, MAX_LOG } from '../integrations.js';
import { levelOf, applies } from '../condition.js';
import { currentPosition, siteOf } from '../hierarchy.js';

const known = (key) => CATALOG.find((c) => c.key === key);
const audit = (key, k, params = {}) => ({ entityType: 'integration', entityId: `int_${key}`, siteId: null, positionId: null, summary: { key: k, params: { name: key, ...params } } });
const cleanMap = (m) => Object.fromEntries(Object.keys(DEFAULT_MAPPING).map((k) => [k, String(m?.[k] ?? DEFAULT_MAPPING[k]).trim().slice(0, 60) || DEFAULT_MAPPING[k]]));

export const save = {
  cap: 'configure',
  validate(ctx, { key, status, mapping } = {}) {
    if (!known(key)) return 'not_found';
    if (status !== undefined && !OWNER_SETTABLE.includes(status)) return 'connector_unavailable';
    if (mapping !== undefined && (typeof mapping !== 'object' || mapping === null)) return 'invalid_field';
    return null;
  },
  apply(ctx, { key, status, mapping }) {
    const cur = integrationOf(ctx.repo, key);
    const rec = { id: `int_${key}`, orgId: ctx.actor.orgId, key, status: status || cur?.status || 'not_configured', mapping: mapping ? cleanMap(mapping) : cur?.mapping || { ...DEFAULT_MAPPING }, lastRun: cur?.lastRun || null, createdAt: cur?.createdAt || ctx.now, updatedAt: ctx.now };
    return { writes: [{ collection: 'integrations', record: rec }], ...audit(key, 'audit.integration.save', { status: rec.status }) };
  },
};

// The one working integration: readings from a file. Each row is checked; good rows are imported, bad rows are listed in the log,
// readings that already exist are skipped (duplicate prevention). Nothing is shown as live data.
export const importFile = {
  cap: 'editRecords',
  validate(ctx, { rows, fileName } = {}) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 5000) return 'invalid_field';
    return typeof fileName === 'string' && fileName.length <= 200 ? null : 'invalid_field';
  },
  apply(ctx, { rows, fileName }) {
    const units = new Map(ctx.repo.all('equipment').map((e) => [String(e.assetCode || '').toUpperCase(), e]));
    const inds = new Map(ctx.repo.all('conditionIndicators').filter((i) => i.active).map((i) => [i.key, i]));
    const have = new Set(ctx.repo.all('measurements').map((m) => `${m.equipmentId}|${m.indicatorId}|${m.at}`));
    const writes = [], rejected = [];
    let dup = 0;
    rows.forEach((r, i) => {
      const eq = units.get(String(r.asset || '').trim().toUpperCase()), ind = inds.get(String(r.indicator || '').trim());
      const at = Number.isNaN(Date.parse(r.time)) ? null : new Date(r.time).toISOString();
      const v = Number(r.value);
      const why = !eq ? 'unknown_asset' : !ind ? 'unknown_indicator' : !applies(ctx.repo, ind, eq) ? 'not_applicable' : r.value === '' || !Number.isFinite(v) ? 'invalid_value' : !at || Date.parse(at) > Date.parse(ctx.now) + 60000 ? 'invalid_time' : null;
      if (why) { if (rejected.length < 50) rejected.push({ row: i + 1, why }); return; }
      const k = `${eq.id}|${ind.id}|${at}`;
      if (have.has(k)) { dup += 1; return; }
      have.add(k);
      const pos = currentPosition(ctx.repo, eq.id);
      writes.push({ collection: 'measurements', record: { id: ctx.newId('mea'), orgId: ctx.actor.orgId, equipmentId: eq.id, positionId: pos?.id || null, siteId: pos ? siteOf(ctx.repo, pos.id)?.id || null : null, indicatorId: ind.id, value: v, at, source: 'import', sourceRef: `file:${String(fileName).slice(0, 80)}`, enteredBy: ctx.actor.id, enteredAt: ctx.now, faultId: null, level: levelOf(ind, v) } });
    });
    const log = { id: ctx.newId('ilg'), orgId: ctx.actor.orgId, integrationKey: 'monitoring_file', at: ctx.now, by: ctx.actor.id, fileName: String(fileName).slice(0, 200), rows: rows.length, imported: writes.length, duplicates: dup, rejected: rows.length - writes.length - dup, rejectedList: rejected, status: writes.length || !rows.length ? 'ok' : 'failed' };
    const cur = integrationOf(ctx.repo, 'monitoring_file');
    const rec = { id: 'int_monitoring_file', orgId: ctx.actor.orgId, key: 'monitoring_file', status: cur?.status === 'disabled' ? 'disabled' : 'configuration_required', mapping: cur?.mapping || { ...DEFAULT_MAPPING }, lastRun: { at: ctx.now, imported: writes.length, rejected: log.rejected }, createdAt: cur?.createdAt || ctx.now, updatedAt: ctx.now };
    const old = ctx.repo.all('integrationLogs').sort((a, b) => a.at.localeCompare(b.at));
    const drop = old.length + 1 > MAX_LOG ? old.slice(0, old.length + 1 - MAX_LOG) : [];
    return { writes: [...writes, { collection: 'integrationLogs', record: log }, { collection: 'integrations', record: rec }], deletes: drop.map((x) => ({ collection: 'integrationLogs', id: x.id })), ...audit('monitoring_file', 'audit.integration.import', { n: writes.length }), result: { imported: writes.length, duplicates: dup, rejected: log.rejected, rejectedList: rejected } };
  },
};
