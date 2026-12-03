import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../../js/core/prng.js';
import { ulid, createIdGen } from '../../js/core/ids.js';
import { createClock, addDays, isoDate, daysBetween } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';

test('rng is deterministic and in [0,1)', () => {
  const a = makeRng(42), b = makeRng(42);
  const xs = Array.from({ length: 5 }, () => a.next());
  const ys = Array.from({ length: 5 }, () => b.next());
  assert.deepEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

test('rng.int is inclusive and bounded', () => {
  const r = makeRng(1);
  const seen = new Set();
  for (let i = 0; i < 1000; i++) { const v = r.int(3, 5); assert.ok(v >= 3 && v <= 5); seen.add(v); }
  assert.equal(seen.size, 3);
});

test('ulid is 26 Crockford chars and time-sortable', () => {
  const a = ulid(1000, () => 0.5), b = ulid(2000, () => 0.5);
  assert.match(a, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.ok(a < b);
});

test('id generator prefixes ids', () => {
  const gen = createIdGen();
  assert.match(gen('aud'), /^aud_[0-9A-Z]{26}$/);
});

test('clock uses simulated date when set', () => {
  let sim = '2027-01-15';
  const c = createClock(() => sim);
  assert.equal(isoDate(c.today()), '2027-01-15');
  assert.ok(c.nowIso().startsWith('2027-01-15T'));
  sim = null;
  assert.equal(isoDate(c.today()), isoDate(Date.now()));
});

test('date helpers', () => {
  assert.equal(isoDate(addDays('2026-12-30', 3)), '2027-01-02');
  assert.equal(daysBetween('2026-12-01', '2026-12-31'), 30);
});

test('bus on/emit/off', () => {
  const b = createBus();
  let n = 0;
  const off = b.on('x', (v) => { n += v; });
  b.emit('x', 2); off(); b.emit('x', 5);
  assert.equal(n, 2);
});
