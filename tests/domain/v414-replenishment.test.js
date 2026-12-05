import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { needsReplenishment, valuation, consumption, pendingFor } from '../../js/domain/replenishment.js';
import { partQty } from '../../js/domain/inventory.js';

const lowPart = (f) => needsReplenishment(f.repo).find((x) => x.part.supplierId && !x.request)?.part || f.repo.all('parts').find((p) => p.supplierId);
test('low-stock list, purchase request lifecycle: Owner only, no duplicates, approval then DRAFT order, never ordered automatically', async () => {
  const f = await fixture();
  const part = lowPart(f);
  const viewer = f.repo.get('users', 'usr_v1');
  assert.ok(needsReplenishment(f.repo).every((x) => x.qty <= x.part.minQty));
  for (const [n, p] of [['pr.create', { partId: part.id, qty: 5, reason: 'low' }], ['pr.decide', { requestId: 'x', decision: 'approved' }], ['pr.toPo', { requestId: 'x' }]]) for (const u of [f.emp, viewer]) assert.equal(f.d.dispatch(n, p, u).error, 'forbidden', `${u.role} ${n}`);
  for (const bad of [{ qty: 0 }, { qty: 1.5 }, { qty: 'x' }, { reason: '' }, { partId: 'nope' }]) assert.ok(f.d.dispatch('pr.create', { partId: part.id, qty: 5, reason: 'Below minimum', ...bad }, f.admin).error, JSON.stringify(bad));
  const r = f.d.dispatch('pr.create', { partId: part.id, qty: 5, reason: 'Below minimum' }, f.admin);
  assert.deepEqual([r.ok, r.result.number], [true, 'PR-00001']);
  assert.equal(f.d.dispatch('pr.create', { partId: part.id, qty: 2, reason: 'again' }, f.admin).error, 'request_open');
  assert.equal(pendingFor(f.repo, part.id).id, r.result.id);
  assert.equal(f.d.dispatch('pr.toPo', { requestId: r.result.id }, f.admin).error, 'invalid_transition', 'not before approval');
  const poBefore = f.repo.count('purchaseOrders');
  assert.equal(f.d.dispatch('pr.decide', { requestId: r.result.id, decision: 'rejected' }, f.admin).error, 'reason_required');
  assert.equal(f.d.dispatch('pr.decide', { requestId: r.result.id, decision: 'approved', note: 'ok' }, f.admin).ok, true);
  assert.equal(f.repo.count('purchaseOrders'), poBefore, 'approval alone creates nothing');
  assert.equal(f.d.dispatch('pr.decide', { requestId: r.result.id, decision: 'approved' }, f.admin).error, 'approval_decided');
  const c = f.d.dispatch('pr.toPo', { requestId: r.result.id }, f.admin);
  assert.equal(c.ok, true);
  const po = f.repo.get('purchaseOrders', c.result.poId);
  assert.deepEqual([po.status, po.orderDate, po.lines[0].qty, po.lines[0].partId], ['draft', null, 5, part.id], 'a draft: placing the order stays a manual step');
  assert.equal(f.repo.get('purchaseRequests', r.result.id).status, 'converted');
  assert.deepEqual(f.repo.get('purchaseRequests', r.result.id).history.map((h) => h.action), ['requested', 'approved', 'converted']);
  assert.equal(f.d.dispatch('pr.toPo', { requestId: r.result.id }, f.admin).error, 'invalid_transition');
  assert.equal(pendingFor(f.repo, part.id), null, 'a converted request no longer blocks a new one');
  // part without supplier cannot become an order
  const noSup = f.repo.all('parts').find((p) => !p.supplierId) || (f.repo.put('parts', { ...part, id: 'part_nosup', partNumber: 'NS-1', supplierId: null }), f.repo.get('parts', 'part_nosup'));
  const r2 = f.d.dispatch('pr.create', { partId: noSup.id, qty: 1, reason: 'Needed soon' }, f.admin).result.id;
  f.d.dispatch('pr.decide', { requestId: r2, decision: 'approved' }, f.admin);
  assert.equal(f.d.dispatch('pr.toPo', { requestId: r2 }, f.admin).error, 'no_supplier');
});

test('valuation and consumption are computed from stock movements', async () => {
  const f = await fixture();
  const v = valuation(f.repo);
  let total = 0;
  for (const p of f.repo.all('parts')) total += partQty(f.repo, p.id) * p.unitCost;
  assert.equal(v.total, total);
  assert.equal(Math.round(v.byWarehouse.reduce((n, x) => n + x.value, 0)), Math.round(total));
  assert.equal(Math.round(v.byCategory.reduce((n, x) => n + x.value, 0)), Math.round(total));
  const all = consumption(f.repo, '', '');
  assert.ok(all.every((x) => x.qty > 0 && x.cost >= 0));
  const issued = f.repo.all('stockMovements').filter((m) => m.kind === 'issue' || m.kind === 'return').reduce((n, m) => n - m.qty, 0);
  assert.equal(all.reduce((n, x) => n + x.qty, 0) <= issued, true);
  assert.deepEqual(consumption(f.repo, '2099-01-01', ''), []);
  if (all[0]) assert.ok(consumption(f.repo, '', '2000-01-01').length === 0);
});
