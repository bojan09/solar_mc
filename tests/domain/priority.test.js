import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLoss, priorityFor } from '../../js/domain/priority.js';
import { FAILURE_CODES, failureCodeRecords } from '../../js/domain/taxonomy.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';

test('loss estimate uses monthly yield, down days and tariff', () => {
  assert.deepEqual(estimateLoss({ kwp: 120, date: '2026-12-03', tariff: 5500 }), { kwh: 504, value: 2772 });
  assert.deepEqual(estimateLoss({ kwp: 120, date: '2026-06-15', tariff: 5500 }), { kwh: 2088, value: 11484 });
});

test('priority bands from thresholds', () => {
  const th = S.priorityThresholds;
  assert.equal(priorityFor(500, th), 'low');
  assert.equal(priorityFor(2772, th), 'medium');
  assert.equal(priorityFor(11484, th), 'high');
  assert.equal(priorityFor(57000, th), 'critical');
});

test('taxonomy: 12 problems, 14 causes, 10 remedies, unique codes, both languages', () => {
  const count = (k) => FAILURE_CODES.filter(([kind]) => kind === k).length;
  assert.deepEqual([count('problem'), count('cause'), count('remedy')], [12, 14, 10]);
  const recs = failureCodeRecords('org');
  assert.equal(new Set(recs.map((r) => r.id)).size, recs.length);
  assert.ok(recs.every((r) => r.label.en && r.label.mk));
});
