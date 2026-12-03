import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../../js/i18n/index.js';
import en from '../../js/i18n/en.js';
import mk from '../../js/i18n/mk.js';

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

test('mk and en dictionaries have identical key sets', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' && !('other' in v) ? keys(v, `${p}${k}.`) : [p + k]);
  assert.deepEqual(keys(mk).sort(), keys(en).sort());
});

test('money formats MKD without decimals; setLang switches', () => {
  const i = createI18n({ en, mk }, 'mk');
  assert.match(i.money(12345.5), /12\.346/);
  i.setLang('en');
  assert.equal(i.lang, 'en');
  i.setLang('xx');
  assert.equal(i.lang, 'en');
});
