import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTableState } from '../../js/ui/components/tableState.js';
import { compile, matchRoute } from '../../js/ui/router.js';

const cols = [{ key: 'code' }, { key: 'n' }, { key: 'label', text: (r) => `L${r.code}` }];
const rows = [{ code: 'B2', n: 10 }, { code: 'A10', n: 2 }, { code: 'A9', n: 30 }];

test('search across columns incl. text functions', () => {
  assert.equal(applyTableState(rows, cols, { q: 'la10' }).total, 1);
  assert.equal(applyTableState(rows, cols, { q: '  ' }).total, 3);
});

test('numeric-aware sort, desc', () => {
  assert.deepEqual(applyTableState(rows, cols, { sort: 'code' }).rows.map((r) => r.code), ['A9', 'A10', 'B2']);
  assert.deepEqual(applyTableState(rows, cols, { sort: 'n', dir: 'desc' }).rows.map((r) => r.n), [30, 10, 2]);
});

test('paginates and clamps page; empty result', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ code: `C${i}`, n: i }));
  const r = applyTableState(many, cols, { page: 9, pageSize: 25 });
  assert.deepEqual([r.page, r.pages, r.rows.length, r.from, r.to], [3, 3, 10, 51, 60]);
  const e = applyTableState([], cols, {});
  assert.deepEqual([e.page, e.pages, e.from, e.to, e.total], [1, 1, 0, 0, 0]);
});

test('router matches root, params, query, fallback; decodes', () => {
  const R = compile([{ path: '/' }, { path: '/sites/:id' }, { path: '*' }]);
  assert.equal(matchRoute(R, '').route.path, '/');
  assert.equal(matchRoute(R, '#/').route.path, '/');
  const m = matchRoute(R, '#/sites/pos_1?tab=blocks');
  assert.equal(m.route.path, '/sites/:id');
  assert.deepEqual(m.params, { id: 'pos_1' });
  assert.deepEqual(m.query, { tab: 'blocks' });
  assert.equal(matchRoute(R, '#/nope').route.path, '*');
  assert.equal(matchRoute(R, '#/sites/a%20b').params.id, 'a b');
});
