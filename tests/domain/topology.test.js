import test from 'node:test';
import assert from 'node:assert/strict';
import { upstreamPath, locationLink, outgoing, wouldCycle } from '../../js/domain/topology.js';
import { plantSummary } from '../../js/domain/plants.js';
import * as H from '../../js/domain/hierarchy.js';
import { fixture } from './fixture.js';

const pos = (repo, code) => repo.all('positions').find((p) => p.code === code);

test('a panel knows its exact location and its full electrical path to the grid point', async () => {
  const { repo } = await fixture();
  const panel = pos(repo, 'SK01-A-INV01-S03-07');
  const link = locationLink(repo, panel.id);
  assert.equal(repo.get('locations', link.locationId).code, 'SK01-A-INV01-S03-T');
  assert.equal(link.slot, '07');
  const path = upstreamPath(repo, panel.id).map((s) => [s.position.code, s.via]);
  assert.deepEqual(path, [
    ['SK01-A-INV01-S03', 'series'], ['SK01-A-INV01-M03', 'dc'], ['SK01-A-INV01', 'internal'],
    ['SK01-TR1', 'ac'], ['SK01-MTR1', 'ac'], ['SK01', 'ac'],
  ]);
  assert.equal(upstreamPath(repo, panel.id)[0].slot, 7);
});

test('replacing an inverter keeps its connections and location (they belong to the position)', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const inv = pos(repo, 'SK01-A-INV01');
  const before = outgoing(repo, inv.id).map((c) => c.id).sort();
  const old = H.currentEquipment(repo, inv.id);
  assert.equal(d.dispatch('equipment.replace', { positionId: inv.id, modelId: old.modelId, serial: 'TOPO-1', disposition: 'rma', reason: 'IGBT' }, admin).ok, true);
  assert.deepEqual(outgoing(repo, inv.id).map((c) => c.id).sort(), before);
  assert.ok(locationLink(repo, inv.id));
});

test('connection rules: self, cross-plant, duplicate, busy port, cycle, reason', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const inv = pos(repo, 'SK01-A-INV01'), tr = pos(repo, 'SK01-TR1'), mtr = pos(repo, 'SK01-MTR1'), trBt = pos(repo, 'BT01-TR1');
  const c = (p) => d.dispatch('connection.create', { kind: 'ac', reason: 'test', ...p }, admin).error;
  assert.equal(c({ fromId: tr.id, toId: tr.id }), 'self_connection');
  assert.equal(c({ fromId: inv.id, toId: trBt.id, fromPort: 'AC2' }), 'cross_site');
  assert.equal(c({ fromId: inv.id, toId: tr.id, fromPort: 'X' }), 'already_connected');
  assert.equal(c({ fromId: inv.id, toId: mtr.id, fromPort: 'AC' }), 'port_busy');
  assert.equal(wouldCycle(repo, mtr.id, tr.id), true);
  assert.equal(c({ fromId: mtr.id, toId: tr.id, fromPort: 'AUX' }), 'would_cycle');
  assert.equal(d.dispatch('connection.create', { kind: 'comm', fromId: inv.id, toId: mtr.id }, admin).error, 'reason_required');
  assert.equal(d.dispatch('connection.create', { kind: 'comm', fromId: inv.id, toId: mtr.id, reason: 'x' }, emp).error, 'forbidden', 'technicians do not change topology');
});

test('disconnect ends the link (history kept) and the path stops there; reconnecting creates a new record', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const inv = pos(repo, 'SK01-B-INV02'), tr = pos(repo, 'SK01-TR1');
  const link = outgoing(repo, inv.id).find((c) => c.kind === 'ac');
  assert.equal(d.dispatch('connection.end', { connectionId: link.id }, admin).error, 'reason_required');
  assert.equal(d.dispatch('connection.end', { connectionId: link.id, reason: 'Cable fault' }, admin).ok, true);
  assert.equal(d.dispatch('connection.end', { connectionId: link.id, reason: 'again' }, admin).error, 'already_ended');
  const ended = repo.get('connections', link.id);
  assert.ok(ended.to && ended.endReason === 'Cable fault');
  assert.deepEqual(upstreamPath(repo, inv.id), []);
  assert.equal(d.dispatch('connection.create', { kind: 'ac', fromId: inv.id, fromPort: 'AC', toId: tr.id, reason: 'Repaired' }, admin).ok, true);
  assert.equal(repo.where('connections', (c) => c.fromId === inv.id && c.kind === 'ac').length, 2);
});

test('moving a position closes the old location link; reason required when one exists', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const inv = pos(repo, 'SK01-A-INV01');
  const zoneB = repo.all('locations').find((l) => l.code === 'SK01-B-Z');
  const old = locationLink(repo, inv.id);
  assert.equal(d.dispatch('position.setLocation', { positionId: inv.id, locationId: zoneB.id }, admin).error, 'reason_required');
  assert.equal(d.dispatch('position.setLocation', { positionId: inv.id, locationId: repo.all('locations').find((l) => l.code === 'BT01-A-Z').id, reason: 'x' }, admin).error, 'cross_site');
  assert.equal(d.dispatch('position.setLocation', { positionId: inv.id, locationId: zoneB.id, reason: 'Moved to block B station' }, admin).ok, true);
  assert.equal(locationLink(repo, inv.id).locationId, zoneB.id);
  assert.ok(repo.get('positionLocations', old.id).to);
});

test('builder: block → inverter → 2 MPPT × 2 strings × 20 panels; counts derive; kinds validated', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const kv = pos(repo, 'KV01');
  const before = plantSummary(repo, kv.id);
  assert.equal(d.dispatch('position.create', { parentId: kv.id, kind: 'string', name: 'x' }, admin).error, 'invalid_child_kind');
  const blk = d.dispatch('position.create', { parentId: kv.id, kind: 'block', name: 'Блок D' }, admin).result.id;
  assert.equal(repo.get('positions', blk).code, 'KV01-D');
  const inv = d.dispatch('position.create', { parentId: blk, kind: 'inverter', name: 'Инвертор 06', ratedKw: 110 }, admin).result.id;
  assert.equal(repo.get('positions', inv).code, 'KV01-D-INV06');
  assert.equal(d.dispatch('position.create', { parentId: blk, kind: 'inverter', name: 'x', code: 'KV01-D-INV06' }, admin).error, 'code_taken');
  const r = d.dispatch('position.bulkDc', { inverterId: inv, mppts: 2, stringsPerMppt: 2, modulesPerString: 20 }, admin);
  assert.deepEqual(r.result, { strings: 4, modules: 80 });
  assert.equal(H.subtree(repo, inv).length, 1 + 2 + 4 + 80);
  assert.equal(repo.where('connections', (c) => c.kind === 'dc' && H.siteOf(repo, c.toId)?.id === kv.id && repo.get('positions', c.toId).parentId === inv).length, 4);
  assert.equal(d.dispatch('position.bulkDc', { inverterId: inv, mppts: 1, stringsPerMppt: 1, modulesPerString: 1 }, admin).error, 'dc_exists');
  const after = plantSummary(repo, kv.id);
  assert.equal(after.kinds.inverter, before.kinds.inverter + 1);
  assert.equal(after.kinds.module || 0, 80);
  assert.equal(after.emptySlots, before.emptySlots + 81, 'positions exist before units are registered');
  const panel = H.subtree(repo, inv).find((p) => p.kind === 'module');
  assert.equal(upstreamPath(repo, panel.id).at(-1).position.id, inv, 'path reaches the new inverter (not yet connected to AC)');
});
