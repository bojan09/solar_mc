import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import * as H from '../../js/domain/hierarchy.js';

const { collections } = generateSeed();
const repo = createRepo();
for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
const byKind = (k) => collections.positions.filter((p) => p.kind === k);

test('counts derive from records', () => {
  const c = H.countByKind(repo);
  assert.equal(c.site, 5);
  assert.equal(c.block, byKind('block').length);
  assert.equal(c.inverter, byKind('inverter').length);
  assert.equal(c.module, byKind('module').length);
});

test('status counts sum to inverter count', () => {
  const s = H.statusCounts(repo, null, 'inverter');
  assert.equal(Object.values(s).reduce((a, b) => a + b, 0), byKind('inverter').length);
});

test('ancestors, siteOf, positionPath', () => {
  const mod = byKind('module')[0];
  assert.deepEqual(H.ancestors(repo, mod.id).map((a) => a.kind), ['site', 'block', 'inverter', 'mppt', 'string']);
  assert.equal(H.siteOf(repo, mod.id).code, 'SK01');
  assert.equal(H.positionPath(repo, mod.id).at(-1).id, mod.id);
  const site = byKind('site')[0];
  assert.equal(H.siteOf(repo, site.id).id, site.id);
});

test('subtree of a site contains only its positions', () => {
  const st = byKind('site').find((s) => s.code === 'ST01');
  const sub = H.subtree(repo, st.id);
  assert.ok(sub.every((p) => p.code.startsWith('ST01')));
  assert.equal(sub.filter((p) => p.kind === 'inverter').length, 10);
});

test('kWp of detailed site derives from modules and is near design', () => {
  const sk = byKind('site').find((s) => s.code === 'SK01');
  const k = H.kwp(repo, sk.id);
  assert.ok(Math.abs(k - 2400) / 2400 < 0.05, String(k));
  const st = byKind('site').find((s) => s.code === 'ST01');
  assert.equal(H.kwp(repo, st.id), 1200);
});

test('current equipment follows installations and index invalidates on write', () => {
  const inv = byKind('inverter')[0];
  const eq = H.currentEquipment(repo, inv.id);
  assert.ok(eq);
  assert.equal(H.currentPosition(repo, eq.id).id, inv.id);
  const ins = H.currentInstallation(repo, inv.id);
  repo.put('installations', { ...ins, to: '2026-12-01T00:00:00Z' });
  assert.equal(H.currentEquipment(repo, inv.id), null);
  assert.equal(H.currentPosition(repo, eq.id), null);
  assert.equal(H.statusCounts(repo, inv.parentId, 'inverter').empty, 1);
  repo.put('installations', ins);
  assert.equal(H.currentEquipment(repo, inv.id).id, eq.id);
});
