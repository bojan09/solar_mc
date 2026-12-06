import test from 'node:test';
import assert from 'node:assert/strict';
import { costRows, applyFilters, totals, groupBy, monthly, labourByUser, presetRange, filtersFromQuery } from '../../js/domain/costs.js';
import { woCost } from '../../js/domain/workorders.js';
import { can, DEFAULT_ROLES } from '../../js/domain/permissions.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';
import { fixture } from './fixture.js';

test('purchase lines are excluded; totals equal the sum of WO costs; credits lower the net', async () => {
  const { repo } = await fixture();
  const rows = costRows(repo);
  assert.ok(rows.length && rows.every((r) => r.kind !== 'purchase'));
  const t = totals(rows);
  const expected = repo.all('workOrders').reduce((s, w) => s + woCost(repo, w.id).total, 0);
  assert.equal(t.net, expected, 'report net = sum of WO totals (credits included, purchases not)');
  assert.equal(t.net, t.gross - t.credit);
  assert.ok(t.credit > 0 && t.labour > 0 && t.part > 0 && t.external > 0 && t.replacement > 0);
  assert.equal(t.wos, new Set(rows.map((r) => r.woId)).size);
});

test('attribution: plant, block and asset come from the work order', async () => {
  const { repo } = await fixture();
  const rows = costRows(repo);
  const withBlock = rows.find((r) => r.blockId);
  assert.ok(withBlock);
  assert.equal(repo.get('positions', withBlock.blockId).kind, 'block');
  const bySite = groupBy(rows, 'site');
  assert.ok(bySite.length >= 2);
  assert.equal(bySite.reduce((s, g) => s + g.net, 0), totals(rows).net, 'groups add up to the total');
  for (const by of ['block', 'equipment', 'type', 'category', 'tech']) assert.equal(groupBy(rows, by).reduce((s, g) => s + g.net, 0), totals(rows).net, by);
  assert.ok(bySite[0].net >= bySite.at(-1).net, 'sorted by net');
});

test('filters combine: plant, equipment, dates, type, technician, status', async () => {
  const { repo } = await fixture();
  const all = costRows(repo);
  const site = groupBy(all, 'site')[0].key;
  const f1 = applyFilters(repo, all, { site });
  assert.ok(f1.length && f1.every((r) => r.siteId === site));
  const eqRow = all.find((r) => r.equipmentId);
  const code = repo.get('equipment', eqRow.equipmentId).assetCode;
  assert.ok(applyFilters(repo, all, { eq: code }).every((r) => r.equipmentId === eqRow.equipmentId));
  assert.equal(applyFilters(repo, all, { eq: 'NOPE' }).length, 0, 'unknown asset → nothing');
  const win = applyFilters(repo, all, { from: '2026-06-01', to: '2026-06-30' });
  assert.ok(win.every((r) => r.date >= '2026-06-01' && r.date <= '2026-06-30'));
  const prev = applyFilters(repo, all, { type: 'preventive', status: 'closed' });
  assert.ok(prev.every((r) => r.type === 'preventive' && r.status === 'closed'));
  const tech = all.find((r) => r.assigneeId).assigneeId;
  assert.ok(applyFilters(repo, all, { tech, site }).every((r) => r.assigneeId === tech && r.siteId === site));
});

test('monthly series is contiguous and sums to the total; labour by person; presets', async () => {
  const { repo } = await fixture();
  const rows = applyFilters(repo, costRows(repo), { from: '2026-01-01', to: '2026-12-03' });
  const months = monthly(rows, '2026-01-01', '2026-12-03');
  assert.deepEqual(months.map((m) => m.month).slice(0, 2), ['2026-01', '2026-02']);
  assert.equal(months.length, 12);
  assert.equal(months.reduce((s, m) => s + m.net, 0), totals(rows).net);
  const lab = labourByUser(costRows(repo));
  assert.equal(lab.reduce((s, x) => s + x.amount, 0), totals(costRows(repo)).labour);
  assert.deepEqual(presetRange('last12', '2026-12-03'), { from: '2026-01-01', to: '2026-12-03' });
  assert.deepEqual(presetRange('last12', '2026-05-15'), { from: '2025-06-01', to: '2026-05-15' });
  assert.deepEqual(presetRange('quarter', '2026-11-20'), { from: '2026-10-01', to: '2026-11-20' });
  assert.deepEqual(presetRange('all', '2026-12-03'), { from: '', to: '' });
  const q = filtersFromQuery({ from: '2026-02-01' }, '2026-12-03');
  assert.deepEqual([q.range, q.from, q.to], ['custom', '2026-02-01', '']);
  assert.equal(filtersFromQuery({}, '2026-12-03').range, 'last12');
});

test('viewCosts: owner only by default (grantable by override); migration v16 adds it to stored roles', async () => {
  const S = { roles: DEFAULT_ROLES };
  const u = (role) => ({ role, active: true });
  assert.equal(can(u('admin'), 'viewCosts', S), true);
  for (const r of ['technician', 'viewer']) assert.equal(can(u(r), 'viewCosts', S), false, r);
  assert.equal(can({ ...u('viewer'), permOverrides: { viewCosts: true } }, 'viewCosts', S), true, 'the owner can grant it to a person');
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 15 });
  repo.put('orgs', { id: 'o', settings: { roles: { admin: { caps: ['view'] }, management: { caps: ['view'] }, technician: { caps: ['view'] } } } });
  assert.deepEqual(migrate(repo), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const r = repo.get('orgs', 'o').settings.roles;
  assert.ok(r.admin.caps.includes('viewCosts') && !r.technician.caps.includes('viewCosts') && !('management' in r), 'v16 grants it, v17 retires the management role');
});
