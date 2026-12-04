import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { ALL_CAPS } from '../../js/domain/permissions.js';
import { ROUTES, NAV } from '../../js/ui/routes.js';
import { dicts } from '../../js/i18n/dict.js';
import { checkIntegrity } from '../../js/domain/integrity.js';
import { fixture } from './fixture.js';

// Actions that legitimately have no capability: sign-in / sign-out and the user's own data.
const UNGUARDED = new Set(['auth.login', 'auth.logout', 'auth.changePin']);

test('every registered action declares a capability (no unguarded write path)', () => {
  const handlers = new Map();
  registerCoreActions({ register: (n, h) => handlers.set(n, h) });
  assert.ok(handlers.size > 100);
  const missing = [...handlers].filter(([n, h]) => !h.cap && !UNGUARDED.has(n)).map(([n]) => n);
  assert.deepEqual(missing, []);
  const unknown = [...handlers].filter(([, h]) => h.cap && !ALL_CAPS.includes(h.cap)).map(([n, h]) => `${n}:${h.cap}`);
  assert.deepEqual(unknown, [], 'capabilities used by actions exist');
});

test('route and menu capabilities exist; every menu item has a route', () => {
  const bad = ROUTES.filter((r) => r.cap && ![].concat(r.cap).every((c) => ALL_CAPS.includes(c))).map((r) => r.path);
  assert.deepEqual(bad, []);
  const navBad = NAV.flatMap((g) => g.items).filter((i) => i.cap && ![].concat(i.cap).every((c) => ALL_CAPS.includes(c))).map((i) => i.key);
  assert.deepEqual(navBad, []);
  const paths = new Set(ROUTES.map((r) => r.path));
  const noRoute = NAV.flatMap((g) => g.items).filter((i) => !paths.has(i.href.replace(/^#/, '').split('?')[0])).map((i) => i.key);
  assert.deepEqual(noRoute, [], 'menu entries open real routes');
});

const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
const lookup = (d, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), d);

test('every literal translation key used in UI code exists in English and Macedonian', () => {
  const missing = [];
  let checked = 0;
  for (const file of walk('js/ui')) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\b(?:app\.)?t\(\s*'([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)'/g)) {
      checked++;
      for (const lang of ['en', 'mk']) if (lookup(dicts[lang], m[1]) === undefined) missing.push(`${file}: ${m[1]} (${lang})`);
    }
  }
  assert.ok(checked > 300, `scanned ${checked} keys`);
  assert.deepEqual([...new Set(missing)], []);
});

test('integrity checker detects broken relationships', async () => {
  const f = await fixture();
  const { repo } = f;
  assert.deepEqual(checkIntegrity(repo), []);
  const wo = repo.all('workOrders')[0];
  repo.put('workOrders', { ...wo, positionId: 'pos_missing' });
  repo.put('costLines', { id: 'cost_orphan', workOrderId: null, purchaseOrderId: null, kind: 'labour', amount: 1 });
  const inst = repo.all('installations').find((i) => !i.to);
  repo.put('installations', { ...inst, id: 'ins_dup' });
  const rules = checkIntegrity(repo).map((v) => v.rule);
  for (const r of ['dangling-ref', 'orphan-cost', 'double-install', 'double-occupancy']) assert.ok(rules.includes(r), r);
});
