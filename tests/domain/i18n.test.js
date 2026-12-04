import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../../js/i18n/index.js';
import { dicts, deepMerge } from '../../js/i18n/dict.js';

test('interpolates; falls back to en, then to the key', () => {
  const i = createI18n({ en: { a: { b: 'Hi {name}' }, only: 'E' }, mk: { a: { b: 'Здраво {name}' } } }, 'mk');
  assert.equal(i.t('a.b', { name: 'X' }), 'Здраво X');
  assert.equal(i.t('only'), 'E');
  assert.equal(i.t('missing.key'), 'missing.key');
});

test('macedonian plural rules (CLDR: one for n%10==1 except 11)', () => {
  const i = createI18n({ en: {}, mk: { c: { one: '{n} локација', other: '{n} локации' } } }, 'mk');
  assert.equal(i.t('c', { n: 1 }), '1 локација');
  assert.equal(i.t('c', { n: 21 }), '21 локација');
  assert.equal(i.t('c', { n: 11 }), '11 локации');
});

const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' && !('other' in v) ? keys(v, `${p}${k}.`) : [p + k]);

test('merged mk and en dictionaries have identical key sets', () => {
  const en = keys(dicts.en).sort(), mk = keys(dicts.mk).sort();
  assert.deepEqual(mk.filter((k) => !en.includes(k)), []);
  assert.deepEqual(en.filter((k) => !mk.includes(k)), []);
});

test('deepMerge keeps base keys and adds nested ones', () => {
  assert.deepEqual(deepMerge({ a: { x: 1 }, b: 1 }, { a: { y: 2 }, c: 3 }), { a: { x: 1, y: 2 }, b: 1, c: 3 });
});

test('money formats MKD without decimals; setLang switches', () => {
  const i = createI18n(dicts, 'mk');
  assert.match(i.money(12345.5), /12\.346/);
  i.setLang('en');
  assert.equal(i.lang, 'en');
});

test('every audit, notify and error key used by domain code exists in en', async () => {
  const fs = await import('node:fs');
  const src = ['js/domain/actions/workorders.js', 'js/domain/actions/equipment.js', 'js/domain/actions/approvals.js', 'js/domain/actions/warranty.js', 'js/domain/actions/position.js', 'js/domain/actions/inventory.js', 'js/domain/actions/documents.js', 'js/domain/actions/pm.js', 'js/domain/actions/inspections.js', 'js/domain/actions/auth.js', 'js/domain/actions/employees.js', 'js/domain/actions/plants.js', 'js/domain/actions/catalog.js', 'js/domain/actions/topology.js', 'js/domain/actions/imports.js', 'js/domain/actions/qr.js', 'js/domain/actions/faults.js']
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const used = new Set([...src.matchAll(/'((?:audit|notify)\.[a-zA-Z_.]+)'/g)].map((m) => m[1]));
  // Error codes: `return 'code';`, `cond ? null : 'code';` and `cond ? 'code' : null`.
  for (const re of [/return '([a-z_]+)';/g, /\? null : '([a-z_]+)';/g, /\? '([a-z_]+)' : null/g]) for (const m of src.matchAll(re)) used.add(`err.${m[1]}`);
  for (const m of src.matchAll(/code: '([a-z_]+)'/g)) used.add(`err.${m[1]}`);
  const i = createI18n(dicts, 'en');
  const missing = [...used].filter((k) => i.t(k) === k);
  assert.deepEqual(missing, []);
});
