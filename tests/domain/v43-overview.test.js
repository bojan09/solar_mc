import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { overview, categoryOf } from '../../js/domain/overview.js';
import * as H from '../../js/domain/hierarchy.js';
import { isActive } from '../../js/domain/workorders.js';
import { FEATURES } from '../../js/domain/readiness.js';
import { ROUTES } from '../../js/ui/routes.js';

const T = '2026-12-05';
test('totals are counted from records and equal the sum over plants; no hardcoded numbers', async () => {
  const { repo } = await fixture();
  const o = overview(repo, {}, T);
  const sites = repo.all('positions').filter((p) => p.kind === 'site');
  assert.equal(o.totals.plants, sites.length);
  let units = 0;
  for (const p of repo.all('positions')) if (H.currentEquipment(repo, p.id) && H.siteOf(repo, p.id)) units++;
  assert.equal(o.totals.units, units);
  assert.equal(o.totals.activeWo, repo.all('workOrders').filter(isActive).length);
  assert.equal(o.rows.reduce((n, r) => n + r.units, 0), o.totals.units);
  assert.ok(o.totals.dcKwp > 0 && o.totals.acKw > 0);
});

test('a status change moves the numbers; filters narrow plant, category, status, maintenance and dates', async () => {
  const { repo, d, admin } = await fixture();
  const before = overview(repo, {}, T).totals;
  const inv = repo.all('positions').find((p) => p.kind === 'inverter' && H.currentEquipment(repo, p.id) && H.currentEquipment(repo, p.id).status === 'operational');
  const eq = H.currentEquipment(repo, inv.id);
  assert.ok(d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Offline' }, admin).ok);
  const after = overview(repo, {}, T).totals;
  assert.equal(after.faulty, before.faulty + 1);
  assert.equal(after.operational, before.operational - 1);
  const site = H.siteOf(repo, inv.id);
  const one = overview(repo, { siteId: site.id }, T);
  assert.equal(one.rows.length, 1);
  assert.equal(overview(repo, { siteId: site.id, status: 'not_working' }, T).totals.units, one.rows[0].faulty);
  const cat = categoryOf(repo, eq);
  const byCat = overview(repo, { category: cat }, T).totals.units;
  assert.ok(byCat > 0 && byCat < after.units + 1);
  assert.equal(overview(repo, { category: 'nope' }, T).totals.units, 0);
  assert.ok(overview(repo, { maint: 'overdue' }, T).rows.every((r) => r.maint === 'overdue'));
  assert.equal(overview(repo, { from: '2099-01-01' }, T).totals.activeWo, 0, 'date range filters work orders');
});

test('readiness registry: a READY feature has a real route', () => {
  const paths = new Set(ROUTES.map((r) => r.path));
  for (const f of FEATURES) { if (f.status === 'ready') assert.ok(paths.has(f.route), f.id); else assert.ok(f.needs, f.id); }
});
