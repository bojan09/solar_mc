import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';

test('put/get/all/where/count and version bumps', async () => {
  const r = createRepo();
  const v0 = r.version;
  r.put('users', { id: 'u1', name: 'A' });
  assert.equal(r.get('users', 'u1').name, 'A');
  assert.equal(r.get('users', 'nope'), null);
  assert.ok(r.version > v0);
  await r.bulkPut('users', [{ id: 'u2' }, { id: 'u3' }]);
  assert.equal(r.count('users'), 3);
  assert.equal(r.where('users', (u) => u.id !== 'u1').length, 2);
  await r.clear();
  assert.equal(r.count('users'), 0);
});

test('unknown collection throws', () => {
  const r = createRepo();
  assert.throws(() => r.put('nope', { id: 'x' }), /unknown collection/);
});

test('load reads from adapter and writes go through it', async () => {
  const calls = [];
  const adapter = {
    getAll: async (c) => (c === 'users' ? [{ id: 'p' }] : []),
    put: (c, x) => { calls.push(['put', c, x.id]); return Promise.resolve(); },
    bulkPut: async (c, xs) => { calls.push(['bulk', c, xs.length]); },
    clearAll: async () => { calls.push(['clear']); },
  };
  const r = createRepo(adapter);
  await r.load();
  assert.equal(r.get('users', 'p').id, 'p');
  r.put('users', { id: 'q' });
  await r.bulkPut('positions', [{ id: 'a' }]);
  await r.clear();
  assert.deepEqual(calls, [['put', 'users', 'q'], ['bulk', 'positions', 1], ['clear']]);
});
