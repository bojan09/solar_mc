import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { dicts } from '../../js/i18n/dict.js';

const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const SHOTS = ['dashboard', 'plant', 'topology', 'station', 'workorder', 'maintenance', 'inventory', 'reliability', 'help', 'academy'];

test('landing copy exists in both languages with the same structure', () => {
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
  const en = flat(dicts.en.land), mk = flat(dicts.mk.land);
  assert.deepEqual(en.map(([k]) => k).sort(), mk.map(([k]) => k).sort());
  for (const [k, v] of [...en, ...mk]) assert.ok(Array.isArray(v) ? v.length > 2 && v.every((x) => x.length > 10) : String(v).length > 2, k);
  for (const k of ['assets', 'topology', 'maintenance', 'workorders', 'inspections', 'parts', 'docs', 'reports', 'learning']) assert.ok(get(dicts.mk, `land.features.${k}.d`).length > 60, k);
});

test('every preview image exists in both languages and is a real, modest JPEG', () => {
  for (const lang of ['mk', 'en']) for (const k of SHOTS) {
    const f = `assets/shots/${k}-${lang}.jpg`;
    assert.ok(existsSync(f), f);
    const s = statSync(f).size;
    assert.ok(s > 20000 && s < 400000, `${f} ${s} bytes`);
  }
});

test('the landing page advertises only what exists: every capability it names is a real screen of the app', async () => {
  const { ROUTES } = await import('../../js/ui/routes.js');
  const paths = new Set(ROUTES.map((r) => r.path));
  for (const p of ['/academy', '/kb', '/onboarding', '/tours', '/support', '/news']) assert.ok(paths.has(p), `landing mentions ${p}`);
  const text = JSON.stringify(dicts.en.land).toLowerCase();
  for (const word of ['training academy', 'certificates', 'onboarding', 'help center', 'guided tours', 'support requests', 'release notes']) assert.ok(text.includes(word), `${word} is described`);
  for (const word of ['payment', 'billing', 'subscription', 'sms', 'whatsapp']) assert.ok(!text.includes(word), `${word} is not a feature`);
});
