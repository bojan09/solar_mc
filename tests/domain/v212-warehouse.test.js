import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import { partQty, stockByWarehouse, defaultIssueWarehouse, consumption, isCompatible, netIssued } from '../../js/domain/inventory.js';
import { woCost } from '../../js/domain/workorders.js';
import * as H from '../../js/domain/hierarchy.js';

const FAN = 'part_hua_fan_01';
const create = (f, positionId = f.inv.id) => f.d.dispatch('wo.create', { positionId, title: 'Fan noise', description: 'Loud fan' }, f.emp).result.id;

test('seed: central + two plant stores; every movement has a warehouse; issues carry trace fields; brand compatibility', async () => {
  const { repo } = await fixture();
  assert.deepEqual(repo.all('warehouses').map((w) => w.code).sort(), ['WH-BT01', 'WH-MAIN', 'WH-SK01']);
  assert.ok(repo.all('stockMovements').every((m) => repo.get('warehouses', m.warehouseId)));
  const issues = repo.where('stockMovements', (m) => m.kind === 'issue');
  assert.ok(issues.length && issues.every((m) => m.siteId && m.positionId));
  assert.equal(partQty(repo, FAN, 'wh_sk01'), 2);
  assert.equal([...stockByWarehouse(repo, FAN).values()].reduce((s, q) => s + q, 0), partQty(repo, FAN));
  assert.deepEqual(repo.get('parts', FAN).compatibleModelIds, ['mdl_hua100']);
  assert.ok(isCompatible(repo.get('parts', 'part_fuse_15a') || { compatibleModelIds: [] }, 'mdl_sma110'), 'universal parts fit anything');
});

test('transfer moves stock between warehouses; company total unchanged; guards', async () => {
  const { repo, d, admin, emp } = await fixture();
  const total = partQty(repo, FAN);
  const lowBefore = repo.where('notifications', (n) => n.event === 'stock.low').length;
  assert.equal(d.dispatch('stock.transfer', { partId: FAN, fromId: 'wh_main', toId: 'wh_bt01', qty: 1, reason: 'x' }, emp).error, 'forbidden');
  assert.equal(d.dispatch('stock.transfer', { partId: FAN, fromId: 'wh_main', toId: 'wh_main', qty: 1, reason: 'x' }, admin).error, 'same_warehouse');
  assert.equal(d.dispatch('stock.transfer', { partId: FAN, fromId: 'wh_bt01', toId: 'wh_main', qty: 1, reason: 'x' }, admin).error, 'insufficient_stock');
  const r = d.dispatch('stock.transfer', { partId: FAN, fromId: 'wh_main', toId: 'wh_bt01', qty: 1, reason: 'Stock for BT01' }, admin);
  assert.ok(r.ok);
  assert.equal(partQty(repo, FAN, 'wh_bt01'), 1);
  assert.equal(partQty(repo, FAN), total);
  assert.equal(repo.where('stockMovements', (m) => m.transferId === r.result.transferId).length, 2);
  assert.equal(repo.where('notifications', (n) => n.event === 'stock.low').length, lowBefore, 'transfers never alert');
});

test('issue defaults to the plant store when it holds enough; records unit, position and plant; flags incompatible parts', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  const sk = f.inv; // SK01 Huawei inverter
  assert.equal(H.siteOf(repo, sk.id).code, 'SK01');
  const id = create(f);
  assert.equal(defaultIssueWarehouse(repo, FAN, H.siteOf(repo, sk.id).id, 2), 'wh_sk01');
  assert.equal(defaultIssueWarehouse(repo, FAN, H.siteOf(repo, sk.id).id, 3), 'wh_main');
  const r = d.dispatch('wo.issuePart', { woId: id, partId: FAN, qty: 1 }, emp);
  assert.ok(r.ok, r.error);
  assert.equal(r.result.warehouseId, 'wh_sk01');
  assert.equal(r.result.incompatible, false);
  const mv = repo.where('stockMovements', (m) => m.workOrderId === id)[0];
  const eq = H.currentEquipment(repo, sk.id);
  assert.deepEqual([mv.equipmentId, mv.positionId, mv.siteId], [eq.id, sk.id, H.siteOf(repo, sk.id).id]);
  const sma = d.dispatch('wo.issuePart', { woId: id, partId: 'part_sma_fan_01', qty: 1, warehouseId: 'wh_main' }, emp);
  assert.ok(sma.ok && sma.result.incompatible, 'SMA fan on a Huawei inverter is allowed but flagged');
  assert.equal(d.dispatch('wo.issuePart', { woId: id, partId: FAN, qty: 5, warehouseId: 'wh_sk01' }, emp).error, 'insufficient_stock');
});

test('return unused parts: up to the net issued; cost goes down; stock back in the chosen warehouse', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  const id = create(f);
  d.dispatch('wo.issuePart', { woId: id, partId: FAN, qty: 2, warehouseId: 'wh_main' }, emp);
  const cost = woCost(repo, id).part;
  const main = partQty(repo, FAN, 'wh_main');
  assert.equal(d.dispatch('wo.returnPart', { woId: id, partId: FAN, qty: 3, warehouseId: 'wh_sk01', reason: 'unused' }, emp).error, 'return_exceeds_issued');
  assert.equal(d.dispatch('wo.returnPart', { woId: id, partId: FAN, qty: 1, warehouseId: 'wh_sk01' }, emp).error, 'reason_required');
  assert.ok(d.dispatch('wo.returnPart', { woId: id, partId: FAN, qty: 1, warehouseId: 'wh_sk01', reason: 'Not used' }, emp).ok);
  assert.equal(netIssued(repo, id, FAN), 1);
  assert.equal(woCost(repo, id).part, cost / 2);
  assert.equal(partQty(repo, FAN, 'wh_main'), main);
  assert.equal(partQty(repo, FAN, 'wh_sk01'), 3);
});

test('low-stock alert fires once when the minimum is crossed, to dispatchers and inventory managers', async () => {
  const f = await fixture();
  const { repo, d, admin } = f;
  const P = 'part_test_fan'; // 3 on hand, min 2
  const a = create(f);
  assert.ok(d.dispatch('wo.issuePart', { woId: a, partId: P, qty: 1, warehouseId: 'wh_main' }, admin).ok);
  const first = repo.where('notifications', (n) => n.event === 'stock.low');
  assert.ok(first.some((n) => n.userId === 'usr_admin'), 'owner is alerted');
  assert.ok(!first.some((n) => n.userId === 'usr_wh1' || n.userId === 'usr_mc1'), 'technicians are not dispatchers');
  assert.ok(d.dispatch('wo.issuePart', { woId: a, partId: P, qty: 1, warehouseId: 'wh_main' }, admin).ok);
  assert.equal(repo.where('notifications', (n) => n.event === 'stock.low').length, first.length, 'already below: no repeat');
});

test('warehouses: create plant store, code unique, central cannot be deactivated; compatibility validated', async () => {
  const { repo, d, admin } = await fixture();
  const st = repo.all('positions').find((p) => p.kind === 'site' && p.code === 'ST01');
  assert.equal(d.dispatch('warehouse.create', { code: 'WH-SK01', name: 'x', siteId: st.id }, admin).error, 'code_taken');
  assert.equal(d.dispatch('warehouse.create', { code: 'WH-ST01', name: 'Штип' }, admin).error, 'site_required');
  assert.ok(d.dispatch('warehouse.create', { code: 'wh-st01', name: 'Магацин Штип', siteId: st.id }, admin).ok);
  assert.ok(repo.all('warehouses').some((w) => w.code === 'WH-ST01'));
  assert.equal(d.dispatch('warehouse.update', { warehouseId: 'wh_main', changes: { active: false } }, admin).error, 'central_required');
  assert.equal(d.dispatch('part.update', { partId: FAN, changes: { compatibleModelIds: ['nope'] } }, admin).error, 'not_found');
  assert.ok(d.dispatch('part.update', { partId: FAN, changes: { compatibleModelIds: ['mdl_hua100', 'mdl_sun110'] } }, admin).ok);
});

test('consumption = issues − returns, grouped by part, plant and model', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  const id = create(f);
  d.dispatch('wo.issuePart', { woId: id, partId: FAN, qty: 2, warehouseId: 'wh_main' }, emp);
  d.dispatch('wo.returnPart', { woId: id, partId: FAN, qty: 1, warehouseId: 'wh_main', reason: 'Not used' }, emp);
  const today = '2026-12-03';
  const byPart = consumption(repo, { from: today, to: today, groupBy: 'part' });
  assert.deepEqual(byPart.map((r) => [r.key, r.qty, r.wos]), [[FAN, 1, 1]]);
  const site = H.siteOf(repo, f.inv.id).id;
  assert.equal(consumption(repo, { from: today, to: today, groupBy: 'site' })[0].key, site);
  assert.equal(consumption(repo, { from: today, to: today, groupBy: 'model' })[0].key, 'mdl_hua100');
  const year = consumption(repo, { from: '2025-12-03', to: today, groupBy: 'part' });
  const expected = -repo.where('stockMovements', (m) => (m.kind === 'issue' || m.kind === 'return') && m.at.slice(0, 10) >= '2025-12-03').reduce((s, m) => s + m.qty, 0);
  assert.equal(year.reduce((s, r) => s + r.qty, 0), expected);
});

test('migration v10: central warehouse, movements assigned and traced, parts get compatibility lists', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const { repo } = await fixture();
  for (const w of repo.all('warehouses')) repo.remove('warehouses', w.id);
  const mv = repo.where('stockMovements', (m) => m.kind === 'issue')[0];
  const { warehouseId: _w, siteId: _s, positionId: _p, equipmentId: _e, ...legacy } = mv;
  repo.put('stockMovements', legacy);
  const { compatibleModelIds: _c, ...p } = repo.get('parts', FAN);
  repo.put('parts', p);
  repo.put('meta', { id: 'schemaVersion', value: 9 });
  assert.deepEqual(migrate(repo), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const m2 = repo.get('stockMovements', mv.id);
  const wo = repo.get('workOrders', mv.workOrderId);
  assert.deepEqual([m2.warehouseId, m2.siteId, m2.positionId], ['wh_main', wo.siteId, wo.positionId]);
  assert.ok(repo.get('warehouses', 'wh_main'));
  assert.deepEqual(repo.get('parts', FAN).compatibleModelIds, []);
  assert.deepEqual(migrate(repo), []);
});
