import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { createRepo } from '../../js/store/repo.js';
import { migrate } from '../../js/store/migrations.js';
import * as H from '../../js/domain/hierarchy.js';
import { isStation, stations, associated, unassignedInverters, maintenance, summary, blockOf, stationTypes } from '../../js/domain/stations.js';
import { resolveQr, tokenFor } from '../../js/domain/qr.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';
import { INS_TARGET_KINDS } from '../../js/domain/inspections.js';

const sk01 = (repo) => repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
const block = (repo, site) => repo.all('positions').find((p) => p.kind === 'block' && p.parentId === site.id);
const base = (repo, extra = {}) => ({ parentId: sk01(repo).id, name: 'Трафостаница 2', modelId: 'mdl_trf_10', serial: 'TRF-TEST-0001', date: '2026-06-01', ...extra });
const clean = (f, where) => assert.deepEqual(critical(checkIntegrity(f.repo)).slice(0, 3), [], `integrity after ${where}`);

test('seed: every plant has a transformer station; the Transformer type is the station type', async () => {
  const { repo } = await fixture();
  assert.deepEqual(stationTypes(repo).map((t) => t.id), ['type_transformer']);
  const list = stations(repo);
  assert.equal(list.length, repo.all('positions').filter((p) => p.kind === 'site').length);
  assert.ok(list.every((p) => isStation(repo, p) && H.currentEquipment(repo, p.id)));
  const meter = repo.all('positions').find((p) => p.typeId === 'type_meter');
  assert.equal(isStation(repo, meter), false, 'other devices are not stations');
});

test('derived lists: inverters come from AC links, meters and loggers from other connections', async () => {
  const { repo } = await fixture();
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const a = associated(repo, st.id);
  const invs = repo.all('positions').filter((p) => p.kind === 'inverter' && H.siteOf(repo, p.id).code === 'SK01');
  assert.equal(a.inverters.length, invs.length);
  assert.ok(a.inverters.every((r) => r.pos.kind === 'inverter' && r.unit));
  assert.ok(a.other.some((r) => r.pos.code === 'SK01-MTR1'), 'revenue meter is connected');
  assert.deepEqual(unassignedInverters(repo, st.id), [], 'seed inverters are all linked');
  const s = summary(repo, st, '2026-12-03');
  assert.equal(s.inverters, invs.length);
  assert.equal(s.ratedKva, 2500);
  assert.ok(s.acKw > 0);
});

test('register: one step creates position, unit with asset ID, installation and QR identity', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const v = repo.get('users', 'usr_v1');
  assert.equal(d.dispatch('station.register', base(repo), emp).error, 'forbidden', 'technician cannot register equipment directly');
  assert.equal(d.dispatch('station.register', base(repo), v).error, 'forbidden');
  const before = ['positions', 'equipment', 'installations'].map((c) => repo.count(c));
  assert.equal(d.dispatch('station.register', base(repo, { modelId: 'mdl_hua100' }), admin).error, 'not_station_model');
  assert.equal(d.dispatch('station.register', base(repo, { name: ' ' }), admin).error, 'name_required');
  assert.equal(d.dispatch('station.register', base(repo, { date: '2099-01-01' }), admin).error, 'future_date');
  assert.equal(d.dispatch('station.register', base(repo, { date: '01.06.2026' }), admin).error, 'invalid_date');
  assert.equal(d.dispatch('station.register', base(repo, { code: 'sk01-tr1' }), admin).error, 'code_taken');
  assert.equal(d.dispatch('station.register', base(repo, { parentId: 'nope' }), admin).error, 'not_found');
  assert.equal(d.dispatch('station.register', base(repo, { parentId: repo.all('positions').find((p) => p.kind === 'inverter').id }), admin).error, 'invalid_child_kind');
  const dup = H.currentEquipment(repo, stations(repo)[0].id).serial;
  assert.equal(d.dispatch('station.register', base(repo, { serial: dup }), admin).error, 'serial_taken');
  assert.deepEqual(['positions', 'equipment', 'installations'].map((c) => repo.count(c)), before, 'failed attempts write nothing');
  const r = d.dispatch('station.register', base(repo, { notes: 'Зграда ТС' }), admin);
  assert.equal(r.ok, true, r.error);
  const pos = repo.get('positions', r.result.id);
  assert.equal(pos.code, 'SK01-TR2');
  assert.ok(isStation(repo, pos) && stations(repo).some((p) => p.id === pos.id));
  const unit = H.currentEquipment(repo, pos.id);
  assert.match(unit.assetCode, /^TRF-/);
  assert.equal(unit.serial, 'TRF-TEST-0001');
  assert.equal(H.currentInstallation(repo, pos.id).from.slice(0, 10), '2026-06-01');
  assert.equal(repo.all('audit').at(-1).summary.key, 'audit.station.register');
  assert.equal(resolveQr(repo, tokenFor('position', pos)).record.id, pos.id, 'QR token resolves to the station');
  assert.equal(resolveQr(repo, unit.assetCode).record.id, unit.id, 'the unit QR still works');
  clean(f, 'register');
});

test('QR identity stays the same after the station is edited or its unit replaced', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const st = stations(repo)[0];
  const token = tokenFor('position', st);
  assert.equal(d.dispatch('position.update', { positionId: st.id, changes: { name: 'Нов назив', notes: 'x' } }, admin).ok, true);
  assert.equal(repo.get('positions', st.id).name, 'Нов назив');
  assert.equal(tokenFor('position', repo.get('positions', st.id)), token);
  const rep = d.dispatch('equipment.replace', { positionId: st.id, modelId: 'mdl_trf_10', serial: 'TRF-SPARE-1', disposition: 'removed', reason: 'Oil leak' }, admin);
  assert.equal(rep.ok, true, rep.error);
  assert.equal(resolveQr(repo, token).record.id, st.id);
  assert.equal(H.currentEquipment(repo, st.id).serial, 'TRF-SPARE-1');
  assert.equal(repo.all('installations').filter((i) => i.positionId === st.id).length, 2, 'old installation kept');
  clean(f, 'replace');
});

test('associate: all-or-nothing links; linked inverters must be released first; same plant only', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const tr2 = d.dispatch('station.register', base(repo), admin).result.id;
  const blk = block(repo, sk01(repo));
  const invs = H.childrenOf(repo, blk.id).filter((p) => p.kind === 'inverter').slice(0, 3);
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: invs.map((p) => p.id), reason: 'Re-link' }, admin).error, 'inverter_linked');
  const tr1 = stations(repo).find((p) => p.code === 'SK01-TR1');
  for (const p of invs) {
    const link = associated(repo, tr1.id).inverters.find((r) => r.pos.id === p.id).connection;
    assert.equal(d.dispatch('connection.end', { connectionId: link.id, reason: 'Moving to TR2' }, admin).ok, true);
  }
  assert.deepEqual(unassignedInverters(repo, tr2).map((p) => p.id).sort(), invs.map((p) => p.id).sort());
  const other = repo.all('positions').find((p) => p.kind === 'inverter' && H.siteOf(repo, p.id).code === 'BT01');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: [invs[0].id, other.id], reason: 'x' }, admin).error, 'cross_site');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: [], reason: 'x' }, admin).error, 'nothing_selected');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: [invs[0].id, invs[0].id], reason: 'x' }, admin).error, 'duplicate_selection');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: invs.map((p) => p.id) }, admin).error, 'reason_required');
  const conBefore = repo.count('connections');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: [invs[0].id, 'nope'], reason: 'x' }, admin).error, 'not_found');
  assert.equal(repo.count('connections'), conBefore, 'a failed batch links nothing');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: invs.map((p) => p.id), reason: 'Block A feeds TR2' }, emp).error, 'forbidden', 'technicians do not change links');
  assert.equal(d.dispatch('station.associate', { stationId: tr2, inverterIds: invs.map((p) => p.id), reason: 'Block A feeds TR2' }, admin).ok, true);
  const a = associated(repo, tr2);
  assert.deepEqual(a.inverters.map((r) => r.pos.id).sort(), invs.map((p) => p.id).sort());
  assert.ok(a.inverters.every((r) => r.unit && r.pos.kind === 'inverter'), 'each opens its own profile');
  assert.equal(blockOf(repo, tr2), null, 'registered under the plant');
  clean(f, 'associate');
});

test('maintenance: work orders, faults, inspections and plans of the station and its past units', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  assert.ok(INS_TARGET_KINDS.includes('device'));
  const wo = d.dispatch('wo.create', { positionId: st.id, title: 'Oil sample', description: 'Annual oil test', type: 'preventive' }, emp);
  assert.equal(wo.ok, true, wo.error);
  const flt = d.dispatch('fault.report', { positionId: st.id, title: 'Oil level low', description: 'Gauge reads low', category: 'mechanical', severity: 'minor' }, emp);
  assert.equal(flt.ok, true, flt.error);
  const m = maintenance(repo, st.id, '2026-12-03');
  assert.ok(m.open.some((w) => w.id === wo.result.id));
  assert.ok(m.faults.some((x) => x.id === flt.result.id) && m.openFaults.length >= 1);
  // Past unit history stays visible after replacement.
  const rep = d.dispatch('equipment.replace', { positionId: st.id, modelId: 'mdl_trf_10', serial: 'TRF-SPARE-2', disposition: 'removed', reason: 'End of life' }, admin);
  assert.equal(rep.ok, true, rep.error);
  assert.ok(maintenance(repo, st.id, '2026-12-03').open.some((w) => w.id === wo.result.id), 'history follows the station');
  assert.equal(summary(repo, st, '2026-12-03').openWos, m.open.length);
  const tpl = d.dispatch('insTemplate.create', { name: 'Station walk-round', targetKind: 'device' }, admin);
  assert.equal(tpl.ok, true, tpl.error);
});

test('migration v18 flags the Transformer type on stored data, idempotently', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 17 });
  repo.put('equipmentTypes', { id: 'type_transformer', positionKind: 'device', fields: [] });
  repo.put('equipmentTypes', { id: 'type_meter', positionKind: 'device', fields: [] });
  assert.deepEqual(migrate(repo), [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.get('equipmentTypes', 'type_transformer').station, true);
  assert.equal(repo.get('equipmentTypes', 'type_meter').station, undefined);
  assert.deepEqual(migrate(repo), []);
});

test('scale: a plant with about 11,000 panels keeps the station overview fast', async () => {
  const f = await fixture();
  const { repo, d, admin } = f;
  const site = d.dispatch('plant.create', { code: 'BIG1', name: 'Big plant', city: 'Скопје', lat: 42, lng: 21.4, commissionedAt: '2026-01-01', status: 'operational' }, admin).result.id;
  const blk = d.dispatch('position.create', { parentId: site, kind: 'block', name: 'Block A' }, admin).result.id;
  const st = d.dispatch('station.register', { parentId: blk, name: 'Big station', modelId: 'mdl_trf_35', serial: 'TRF-BIG-1', date: '2026-01-02' }, admin);
  assert.equal(st.ok, true, st.error);
  const invIds = [];
  for (let i = 1; i <= 60; i++) {
    const inv = d.dispatch('position.create', { parentId: blk, kind: 'inverter', name: `INV ${i}`, ratedKw: 110 }, admin);
    assert.equal(inv.ok, true, inv.error);
    invIds.push(inv.result.id);
  }
  // 190 panels per inverter, written directly to keep the test quick: 2 MPPTs × 5 strings × 19 panels.
  let n = 0;
  const rows = { positions: [], equipment: [], installations: [] };
  const at = '2026-01-02T09:00:00Z';
  const meta = { orgId: repo.all('orgs')[0].id, createdAt: at, createdBy: 'usr_admin', updatedAt: at, updatedBy: 'usr_admin' };
  for (const iid of invIds) {
    for (let m = 1; m <= 2; m++) {
      const mid = `pos_big_m${iid}_${m}`;
      rows.positions.push({ id: mid, kind: 'mppt', parentId: iid, code: `${iid}-M${m}`, name: `MPPT ${m}`, decommissioned: false, notes: '', ...meta });
      for (let s = 1; s <= 5; s++) {
        const sid = `pos_big_s${mid}_${s}`;
        rows.positions.push({ id: sid, kind: 'string', parentId: mid, code: `${mid}-S${s}`, name: `S${s}`, decommissioned: false, notes: '', ...meta });
        for (let p = 1; p <= 19; p++, n++) {
          const pid = `pos_big_p${n}`, eid = `eq_big_p${n}`;
          rows.positions.push({ id: pid, kind: 'module', parentId: sid, code: `BIGP-${n}`, name: `P${n}`, decommissioned: false, notes: '', ...meta });
          rows.equipment.push({ id: eid, assetCode: `MOD-B${n}`, modelId: 'mdl_ja550', serial: `BIG-${n}`, status: 'operational', lifecycle: 'installed', purchaseDate: '2026-01-02', purchaseCost: 1, warrantyEnd: '2036-01-02', commissionedAt: '2026-01-02', replacesId: null, replacedById: null, specs: {}, ...meta });
          rows.installations.push({ id: `ins_big_${n}`, equipmentId: eid, positionId: pid, from: at, to: null, reason: 'new', endReason: null, ...meta });
        }
      }
    }
  }
  for (const [c, list] of Object.entries(rows)) await repo.bulkPut(c, list);
  assert.equal(n, 60 * 190);
  assert.equal(d.dispatch('station.associate', { stationId: st.result.id, inverterIds: invIds, reason: 'All inverters feed this station' }, admin).ok, true);
  const t0 = performance.now();
  const a = associated(repo, st.result.id);
  const s = summary(repo, repo.get('positions', st.result.id), '2026-12-03');
  const ms = performance.now() - t0;
  assert.equal(a.inverters.length, 60);
  assert.equal(s.inverters, 60);
  assert.equal(s.acKw, 0, 'inverters without installed units contribute no capacity');
  assert.ok(ms < 500, `overview took ${ms.toFixed(0)} ms`);
  assert.equal(H.subtree(repo, blk).filter((p) => p.kind === 'module').length, 11400);
});
