import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { CONTEXT, NO_CONTEXT } from '../../js/content/context.js';
import { MANUALS } from '../../js/content/manuals.js';
import { ROUTES } from '../../js/ui/routes.js';
import { helpFor } from '../../js/domain/contextHelp.js';
import { DEFAULT_ROLES, ALL_CAPS } from '../../js/domain/permissions.js';
import { manualId } from '../../js/seed/knowledge.js';

const capsOf = (role) => (role === 'admin' ? ALL_CAPS : DEFAULT_ROLES[role].caps);
const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);

test('every screen has help or is listed as exempt; mapped screens and articles exist', () => {
  const slugs = new Set(MANUALS.map((m) => m.slug));
  const paths = new Set(ROUTES.map((r) => r.path));
  for (const p of paths) assert.ok(CONTEXT[p] || NO_CONTEXT.includes(p), `route ${p} has no contextual help and is not exempt`);
  for (const [p, list] of Object.entries(CONTEXT)) { assert.ok(paths.has(p), `unknown route ${p}`); for (const s of list) assert.ok(slugs.has(s), `${p}: unknown article ${s}`); }
});

test('anyone who can open a screen gets at least one readable help article for it, in order', async () => {
  const { repo } = await fixture();
  for (const role of ['admin', 'technician', 'viewer']) {
    const user = asUser(repo, role);
    for (const route of ROUTES) {
      if (!CONTEXT[route.path]) continue;
      if (route.cap && ![].concat(route.cap).some((c) => capsOf(role).includes(c))) continue; // role cannot open the screen
      const items = helpFor(repo, user, route.path, 'en');
      assert.ok(items.length > 0, `${role} has no help for ${route.path}`);
      for (const x of items) assert.ok(x.a.status === 'published');
    }
  }
  const tech = helpFor(repo, asUser(repo, 'technician'), '/work-orders/:id', 'en').map((x) => x.a.id);
  assert.deepEqual(tech, [manualId('wo-update'), manualId('wo-photos'), manualId('workorders-read')], 'curated order; Owner-only article hidden');
  assert.ok(helpFor(repo, asUser(repo, 'admin'), '/work-orders/:id', 'en').some((x) => x.a.id === manualId('owner-maintenance')));
  assert.deepEqual(helpFor(repo, asUser(repo, 'viewer'), '/backups', 'en'), [], 'viewer sees no Owner help');
  assert.deepEqual(helpFor(repo, asUser(repo, 'admin'), '/kb', 'en'), []);
});

test('the Owner can attach an article to a screen; unpublishing removes it from the screen; bad paths are refused', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician');
  const id = manualId('signin');
  assert.equal(d.dispatch('kb.save', { articleId: id, meta: { contextRoutes: ['/work orders'] } }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('kb.save', { articleId: id, meta: { contextRoutes: ['/inspections'] } }, admin).ok, true);
  assert.ok(helpFor(repo, tech, '/inspections', 'en').some((x) => x.a.id === id));
  d.dispatch('kb.unpublish', { articleId: id }, admin);
  assert.ok(!helpFor(repo, tech, '/inspections', 'en').some((x) => x.a.id === id));
});
