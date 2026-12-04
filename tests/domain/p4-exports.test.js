import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import * as H from '../../js/domain/hierarchy.js';
import { DATASETS, DATASET_FILTERS, buildDataset, scopeOf, makeContext, normaliseFilters } from '../../js/domain/exports.js';
import { partQty } from '../../js/domain/inventory.js';
import { woCost } from '../../js/domain/workorders.js';
import { stations, associated } from '../../js/domain/stations.js';

const sk01 = (repo) => repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
const col = (ds, key) => ds.columns.findIndex((c) => c.key === key);
const get = (ds, row, key) => row[key];

test('every dataset builds with typed, labelled columns and rows that match the columns', async () => {
  const { repo } = await fixture();
  const ctx = makeContext(repo);
  assert.equal(DATASETS.length, 13);
  for (const key of DATASETS) {
    const ds = buildDataset(repo, key, {}, (k) => `L:${k}`, ctx);
    assert.ok(ds.columns.length > 3, key);
    assert.ok(ds.columns.every((c) => c.label.startsWith(`L:${key}.`) && ['text', 'number', 'date'].includes(c.type)), key);
    assert.equal(ds.count, ds.rows.length);
    assert.ok(DATASET_FILTERS[key], key);
    for (const r of ds.rows.slice(0, 50)) for (const c of ds.columns) if (c.type === 'number') assert.ok(r[c.key] === '' || Number.isFinite(Number(r[c.key])), `${key}.${c.key}=${r[c.key]}`);
  }
  assert.throws(() => buildDataset(repo, 'nope'), { code: 'unknown_dataset' });
});

test('equipment register: one row per unit with relationships and identifiers that match the records', async () => {
  const { repo } = await fixture();
  const ds = buildDataset(repo, 'equipment');
  assert.equal(ds.count, repo.count('equipment'));
  assert.equal(new Set(ds.rows.map((r) => r.serial)).size, ds.count, 'serials are unique');
  const inv = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01'));
  const unit = H.currentEquipment(repo, inv.id);
  const row = ds.rows.find((r) => r.serial === unit.serial);
  assert.equal(row.asset, unit.assetCode);
  assert.equal(row.position, inv.code);
  assert.equal(row.plant, 'SK01');
  assert.equal(row.station, 'SK01-TR1', 'the inverter row names its station');
  const mod = repo.all('positions').find((p) => p.kind === 'module' && H.currentEquipment(repo, p.id));
  const mu = H.currentEquipment(repo, mod.id);
  const mrow = ds.rows.find((r) => r.serial === mu.serial);
  const path = H.positionPath(repo, mod.id).map((p) => p.code);
  assert.deepEqual([mrow.plant, mrow.block, mrow.inverter, mrow.mppt, mrow.string], [path[0], path[1], path[2], path[3], path[4]]);
  const trf = ds.rows.find((r) => r.type === 'Transformer' && r.plant === 'SK01');
  assert.equal(trf.station, 'SK01-TR1', 'the station unit names itself');
});

test('filters: plant, block, type, status and installation date combine', async () => {
  const { repo } = await fixture();
  const site = sk01(repo);
  const block = repo.all('positions').find((p) => p.kind === 'block' && p.parentId === site.id);
  const all = buildDataset(repo, 'equipment');
  const bySite = buildDataset(repo, 'equipment', { site: site.id });
  assert.ok(bySite.count > 0 && bySite.count < all.count);
  assert.ok(bySite.rows.every((r) => r.plant === 'SK01'));
  const byBlock = buildDataset(repo, 'equipment', { site: site.id, block: block.id });
  assert.ok(byBlock.count < bySite.count && byBlock.rows.every((r) => r.block === block.code));
  const types = new Set(all.rows.map((r) => r.type));
  assert.ok(types.has('Inverter') && types.has('PV module'));
  const inv = buildDataset(repo, 'equipment', { type: 'type_inverter' });
  assert.ok(inv.count > 0 && inv.rows.every((r) => r.type === 'Inverter'));
  const status = all.rows.find((r) => r.status !== 'operational')?.status;
  if (status) assert.ok(buildDataset(repo, 'equipment', { status }).rows.every((r) => r.status === status));
  const dates = all.rows.map((r) => r.installed).filter(Boolean).sort();
  const mid = dates[Math.floor(dates.length / 2)];
  const early = buildDataset(repo, 'equipment', { installTo: mid });
  const late = buildDataset(repo, 'equipment', { installFrom: mid });
  assert.ok(early.rows.every((r) => r.installed && r.installed <= mid) && late.rows.every((r) => r.installed >= mid));
  assert.equal(buildDataset(repo, 'equipment', { site: site.id, type: 'type_module', status: 'no_such' }).count, 0);
  assert.deepEqual(normaliseFilters({ site: 'a', junk: 'x', block: '' }), { site: 'a' });
});

test('structure datasets add up: panels per string, string, MPPT and inverter agree', async () => {
  const { repo } = await fixture();
  const inverters = buildDataset(repo, 'inverters');
  const mppts = buildDataset(repo, 'mppts');
  const strings = buildDataset(repo, 'strings');
  const panels = buildDataset(repo, 'panels');
  const totalPanels = repo.all('positions').filter((p) => p.kind === 'module' && !p.decommissioned).length;
  assert.equal(panels.count, totalPanels);
  assert.equal(strings.rows.reduce((s, r) => s + r.panels, 0), totalPanels);
  assert.equal(mppts.rows.reduce((s, r) => s + r.panels, 0), totalPanels);
  assert.equal(inverters.rows.reduce((s, r) => s + r.panels, 0), totalPanels);
  const one = inverters.rows.find((r) => r.code.startsWith('SK01') && r.panels > 0);
  assert.equal(one.station, 'SK01-TR1');
  assert.equal(one.mppts, one.mpptList.split(', ').length);
  assert.equal(mppts.rows.filter((r) => r.inverter === one.code).length, one.mppts);
  assert.equal(strings.rows.filter((r) => r.inverter === one.code).length, one.strings);
  const p = panels.rows.find((r) => r.inverter === one.code);
  assert.ok(p.string.startsWith(one.code.split('-').slice(0, 3).join('-')) || p.string.length > 0);
  assert.equal(p.plant, 'SK01');
});

test('stations and relations: associated inverters, connected capacity and active links', async () => {
  const { repo } = await fixture();
  const st = buildDataset(repo, 'stations');
  assert.equal(st.count, stations(repo).length);
  const tr1 = st.rows.find((r) => r.code === 'SK01-TR1');
  const assoc = associated(repo, stations(repo).find((p) => p.code === 'SK01-TR1').id).inverters;
  assert.equal(tr1.inverters, assoc.length);
  assert.equal(tr1.invList.split(', ').length, assoc.length);
  assert.ok(tr1.acKw > 0 && tr1.kva === 2500);
  const rel = buildDataset(repo, 'relations');
  assert.equal(rel.count, repo.count('connections'));
  assert.equal(rel.rows.filter((r) => r.to === 'SK01-TR1' && r.kind === 'ac' && r.active === 'yes').length, assoc.length);
  assert.equal(buildDataset(repo, 'relations', { site: sk01(repo).id }).rows.every((r) => r.plant === 'SK01'), true);
  const h = buildDataset(repo, 'hierarchy');
  assert.ok(h.rows.every((r) => r.kind === 'site' || r.parent), 'every position except plants names its parent');
});

test('operational datasets: work orders, inspections, maintenance, parts and inventory match the records', async () => {
  const { repo } = await fixture();
  const wo = buildDataset(repo, 'workOrders');
  assert.equal(wo.count, repo.count('workOrders'));
  const some = repo.all('workOrders').find((w) => woCost(repo, w.id).total > 0);
  assert.equal(wo.rows.find((r) => r.number === some.number).cost, woCost(repo, some.id).total);
  const closed = buildDataset(repo, 'workOrders', { status: 'closed' });
  assert.ok(closed.count > 0 && closed.rows.every((r) => r.status === 'closed'));
  const range = buildDataset(repo, 'workOrders', { maintFrom: '2026-06-01', maintTo: '2026-06-30' });
  assert.ok(range.rows.every((r) => r.reported >= '2026-06-01' && r.reported <= '2026-06-30'));
  assert.equal(buildDataset(repo, 'inspections').count, repo.count('inspections'));
  assert.equal(buildDataset(repo, 'maintenance').count, repo.count('pmOccurrences'));
  const parts = buildDataset(repo, 'spareParts');
  assert.equal(parts.count, repo.count('parts'));
  const inv = buildDataset(repo, 'inventory');
  for (const p of repo.all('parts').slice(0, 20)) assert.equal(inv.rows.filter((r) => r.partNumber === p.partNumber).reduce((s, r) => s + r.qty, 0), partQty(repo, p.id), p.partNumber);
  const s = scopeOf(repo, { site: sk01(repo).id }, ['equipment', 'workOrders']);
  assert.deepEqual([s.sites, s.categories, s.datasets], [['SK01'], ['equipment', 'maintenance'], ['equipment', 'workOrders']]);
});

test('performance: the largest dataset (panels) builds quickly on the seed plants', async () => {
  const { repo } = await fixture();
  const t0 = performance.now();
  const ds = buildDataset(repo, 'panels');
  const eq = buildDataset(repo, 'equipment');
  const ms = performance.now() - t0;
  assert.ok(ds.count >= 4000 && eq.count >= ds.count);
  assert.ok(ms < 4000, `${ms.toFixed(0)} ms`);
});
