import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed, ORG_ID } from '../../js/seed/generate.js';
import { COLLECTIONS } from '../../js/store/collections.js';

const seed = generateSeed();
const C = seed.collections;

test('is deterministic for the same seed', () => {
  assert.equal(JSON.stringify(generateSeed()), JSON.stringify(seed));
  assert.notEqual(JSON.stringify(generateSeed({ seed: 7 })), JSON.stringify(seed));
});

test('only known collections', () => {
  for (const k of Object.keys(C)) assert.ok(COLLECTIONS.includes(k), k);
});

test('fleet shape: 5 sites, 21 blocks, 94 inverters, modules only at SK01', () => {
  const kinds = (k) => C.positions.filter((p) => p.kind === k);
  assert.equal(kinds('site').length, 5);
  assert.equal(kinds('block').length, 21);
  assert.equal(kinds('inverter').length, 94);
  assert.equal(kinds('module').length, 4400);
  assert.deepEqual([...new Set(kinds('module').map((p) => p.code.slice(0, 4)))], ['SK01']);
});

test('referential integrity and org scoping', () => {
  const pos = new Set(C.positions.map((p) => p.id));
  const eq = new Set(C.equipment.map((e) => e.id));
  const mdl = new Set(C.models.map((m) => m.id));
  for (const p of C.positions) if (p.parentId) assert.ok(pos.has(p.parentId), p.code);
  for (const e of C.equipment) assert.ok(mdl.has(e.modelId));
  for (const i of C.installations) { assert.ok(pos.has(i.positionId)); assert.ok(eq.has(i.equipmentId)); }
  for (const [name, rows] of Object.entries(C)) {
    if (name === 'meta') continue;
    for (const r of rows) assert.equal(r.orgId, ORG_ID, `${name}:${r.id}`);
  }
});

test('one open installation per unit and per position; only the documented empty module position', () => {
  const open = C.installations.filter((i) => !i.to);
  const byE = new Set(), byP = new Set();
  for (const i of open) {
    assert.ok(!byE.has(i.equipmentId)); assert.ok(!byP.has(i.positionId));
    byE.add(i.equipmentId); byP.add(i.positionId);
  }
  const unfilled = C.positions.filter((p) => (p.kind === 'inverter' || p.kind === 'module') && !byP.has(p.id));
  assert.equal(unfilled.length, 1);
  assert.equal(unfilled[0].kind, 'module');
  assert.ok(C.approvals.some((a) => a.type === 'create_equipment' && a.positionId === unfilled[0].id));
});

test('unique codes and ids; several inverter statuses present', () => {
  assert.equal(new Set(C.positions.map((p) => p.code)).size, C.positions.length);
  assert.equal(new Set(C.positions.map((p) => p.id)).size, C.positions.length);
  const invIds = new Set(C.installations.filter((i) => !i.to && C.positions.find((p) => p.id === i.positionId)?.kind === 'inverter').map((i) => i.equipmentId));
  const statuses = new Set(C.equipment.filter((e) => invIds.has(e.id)).map((e) => e.status));
  assert.ok(statuses.size >= 3, [...statuses].join());
});
