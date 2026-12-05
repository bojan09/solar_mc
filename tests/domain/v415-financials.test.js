import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { comparison, costRows, applyFilters, totals } from '../../js/domain/costs.js';

const T = '2026-12-03';
test('comparison equals independently summed cost lines for the two periods; deltas and splits add up', async () => {
  const f = await fixture();
  const rows = costRows(f.repo);
  const filt = { from: '2026-06-01', to: '2026-11-30' };
  const c = comparison(f.repo, filt, T);
  assert.equal(c.range.days, 183);
  assert.equal(c.range.prevTo, '2026-05-31');
  const sum = (from, to) => rows.filter((r) => r.date >= from && r.date <= to).reduce((n, r) => n + (r.kind === 'warranty_credit' ? r.amount : r.amount), 0);
  assert.equal(c.current.net, sum('2026-06-01', '2026-11-30'));
  assert.equal(c.previous.net, sum(c.range.prevFrom, c.range.prevTo));
  assert.equal(c.delta.net.abs, c.current.net - c.previous.net);
  assert.equal(Math.round(c.split.current.preventive + c.split.current.corrective + c.split.current.other), Math.round(c.current.net));
  assert.equal(comparison(f.repo, { from: '', to: '' }, T), null, 'no comparison without a start date');
  assert.equal(c.delta.net.pct, c.previous.net ? Math.round(((c.current.net - c.previous.net) / Math.abs(c.previous.net)) * 1000) / 10 : null);
});

test('equipment category filter narrows costs to units of that category and never widens them', async () => {
  const f = await fixture();
  const rows = costRows(f.repo);
  const all = totals(rows).net;
  const cats = [...new Set(f.repo.all('equipmentTypes').map((x) => x.category))];
  let sumByCat = 0;
  for (const cat of cats) { const t = totals(applyFilters(f.repo, rows, { cat })); assert.ok(t.net <= all + 1e-9 || all < 0); sumByCat += t.net; }
  assert.ok(sumByCat <= all + 1e-6 || all <= 0, 'costs with no equipment are in no category');
  assert.equal(totals(applyFilters(f.repo, rows, { cat: 'nope' })).net, 0);
});
