import test from 'node:test';
import assert from 'node:assert/strict';
import { reliability, failures, faultDistribution, maintenanceHistory, MIN_FAILURES } from '../../js/domain/reliability.js';
import { fixture } from './fixture.js';

const TODAY = '2026-12-03';
const hrs = (a, b) => (Date.parse(b) - Date.parse(a)) / 3_600_000;

test('failures are corrective, non-cancelled WOs on a unit; filters by plant and period', async () => {
  const { repo } = await fixture();
  const all = failures(repo);
  assert.ok(all.length > 0 && all.every((w) => w.type === 'corrective' && w.equipmentId && w.status !== 'cancelled'));
  const site = all[0].siteId;
  assert.ok(failures(repo, { site }).every((w) => w.siteId === site));
  const win = failures(repo, { from: '2026-01-01', to: '2026-06-30' });
  assert.ok(win.every((w) => w.reportedAt.slice(0, 10) >= '2026-01-01' && w.reportedAt.slice(0, 10) <= '2026-06-30'));
  assert.equal(reliability(repo, { today: TODAY }).failures, all.length);
});

test('MTTR and time to start are reproducible from the work-order timestamps', async () => {
  const { repo } = await fixture();
  const r = reliability(repo, { today: TODAY });
  const fl = failures(repo);
  const rep = fl.filter((w) => w.startedAt && w.completedAt).map((w) => hrs(w.startedAt, w.completedAt)).filter((h) => h >= 0);
  assert.equal(r.mttr.n, rep.length);
  assert.ok(Math.abs(r.mttr.hours - rep.reduce((a, b) => a + b, 0) / rep.length) < 1e-9);
  const st = fl.filter((w) => w.startedAt).map((w) => hrs(w.reportedAt, w.startedAt)).filter((h) => h >= 0);
  assert.ok(Math.abs(r.mttr.toStartHours - st.reduce((a, b) => a + b, 0) / st.length) < 1e-9);
});

test('MTBF is unit-hours / failures; fewer than 2 failures gives no figure; types and models add up', async () => {
  const { repo } = await fixture();
  const r = reliability(repo, { today: TODAY });
  for (const t of r.types) {
    if (t.failures >= MIN_FAILURES) assert.ok(Math.abs(t.mtbfHours - t.hours / t.failures) < 1e-6, t.key);
    else assert.equal(t.mtbfHours, null, `${t.key} has ${t.failures} failures`);
    assert.ok(t.hours > 0 && t.units > 0);
  }
  assert.equal(r.types.reduce((s, t) => s + t.failures, 0), r.failures, 'every failure belongs to a type');
  assert.ok(r.types.some((t) => t.mtbfHours === null), 'thin samples are not turned into numbers');
  // A tiny window shortens operating hours accordingly.
  const week = reliability(repo, { from: '2026-11-26', to: '2026-12-03', today: TODAY });
  const inv = week.types.find((t) => t.key === 'type_inverter');
  assert.ok(inv.hours < 98 * 24 * 8 + 1);
});

test('repeated failures, downtime estimate (entered lost energy kept apart), mix and completion', async () => {
  const { repo } = await fixture();
  const r = reliability(repo, { today: TODAY });
  const multi = r.units.filter((u) => u.failures >= 2);
  assert.ok(multi.length >= 1 && multi.every((u) => u.intervalHours > 0));
  assert.ok(r.units.every((u) => u.repeats <= u.failures - 1));
  const done = failures(repo).filter((w) => w.completedAt);
  assert.equal(r.downtime.n, done.length);
  assert.equal(r.downtime.lostKWh, failures(repo).reduce((s, w) => s + (w.estLostKWh || 0), 0));
  assert.deepEqual(r.mix.map((m) => m.type), ['preventive', 'corrective']);
  assert.ok(r.completion.rate > 0 && r.completion.rate <= 1);
  assert.ok(r.pm.due > 0 && r.pm.rate >= 0 && r.pm.rate <= 1);
  assert.equal(r.trend.reduce((s, m) => s + m.failures, 0), r.failures, 'trend covers all failures');
});

test('plant helpers: fault distribution and maintenance history', async () => {
  const { repo } = await fixture();
  const site = repo.all('positions').find((p) => p.kind === 'site' && repo.all('faults').some((f) => f.siteId === p.id));
  const dist = faultDistribution(repo, site.id);
  assert.equal(dist.reduce((s, d) => s + d.value, 0), repo.all('faults').filter((f) => f.siteId === site.id && f.status !== 'dismissed').length);
  const hist = maintenanceHistory(repo, site.id, '2026-01-01', TODAY);
  assert.equal(hist.length, 12);
  const n = repo.all('workOrders').filter((w) => w.siteId === site.id && w.completedAt && w.status !== 'cancelled' && w.completedAt.slice(0, 10) >= '2026-01-01').length;
  assert.equal(hist.reduce((s, h) => s + h.preventive + h.corrective, 0), n);
});
