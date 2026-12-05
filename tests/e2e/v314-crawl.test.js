import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';
import { ROUTES } from '../../js/ui/routes.js';
import { can, DEFAULT_ROLES, ALL_CAPS } from '../../js/domain/permissions.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const RAW_KEY = /\b(acad|kb|sup|news|learn|train|tour|onb|cert|nav|err|common|wo|ins|flt|docs)\.[a-zA-Z]+(\.[a-zA-Z]+)*\b/;
const capsOf = (role) => (role === 'admin' ? ALL_CAPS : DEFAULT_ROLES[role].caps);

// Collection that supplies the :id of a route.
const SOURCE = [
  [/^\/(sites|blocks|stations|positions)\//, 'positions', (r) => (r.kind === 'site' ? 'site' : null)], [/^\/units\//, 'equipment'], [/^\/models\//, 'models'], [/^\/catalog\/types\//, 'equipmentTypes'],
  [/^\/imports\//, 'imports'], [/^\/work-orders\//, 'workOrders'], [/^\/faults\//, 'faults'], [/^\/maintenance\/plans\//, 'pmTemplates'], [/^\/inspections\/templates\//, 'inspectionTemplates'],
  [/^\/inspections\//, 'inspections'], [/^\/documents\//, 'documents'], [/^\/q\//, 'equipment'], [/^\/parts\//, 'parts'], [/^\/warehouses\//, 'warehouses'], [/^\/suppliers\//, 'suppliers'],
  [/^\/purchase-orders\//, 'purchaseOrders'], [/^\/employees\//, 'users'], [/^\/backups\//, 'backups'], [/^\/history\//, 'operations'], [/^\/kb\//, 'kbArticles'], [/^\/knowledge\//, 'kbArticles'],
  [/^\/academy\/path\//, 'lrnPaths'], [/^\/academy\/lesson\//, 'lrnLessons'], [/^\/academy\/certificate\//, 'lrnCertificates'], [/^\/support\//, 'supportRequests'], [/^\/incidents\//, 'incidents'],
];

async function crawl(role, user, lang, opts) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page, user);
  // some live data for the screens that need a record
  await page.evaluate(() => {
    const app = window.__app, d = app.live.dispatcher, r = app.live.repo, u = app.user;
    d.dispatch('support.create', { category: 'question', subject: 'Crawl question', message: 'Crawl message body.' }, u);
    d.dispatch('tour.progress', { tourId: 'app', event: 'start' }, u);
  });
  const results = [];
  for (const route of ROUTES) {
    if (route.path === '*') continue;
    let path = route.path;
    if (path.includes(':id')) {
      const src = SOURCE.find(([re]) => re.test(path));
      assert.ok(src, `no data source for ${path}`);
      const id = await page.evaluate(([coll]) => window.__app.live.repo.all(coll)[0]?.id || null, [src[1]]);
      if (!id) continue;
      path = path.replace(':id', id);
    }
    const allowed = !route.cap || [].concat(route.cap).some((c) => capsOf(role).includes(c));
    await page.goto(`${base}#${path}`);
    await page.waitForSelector('#main h1, #main .empty-state, #main [role="alert"]', { timeout: 8000 });
    const text = await page.locator('#main').innerText();
    results.push(route.path);
    assert.ok(!/\bundefined\b|\[object Object\]|NaN\b/.test(text), `${role}/${lang} ${path}: leaked value in the page`);
    assert.ok(!RAW_KEY.test(text), `${role}/${lang} ${path}: raw translation key shown: ${(text.match(RAW_KEY) || [])[0]}`);
    if (!allowed) assert.equal(await page.locator('#main h1').count() === 0 || /No access|Немате пристап/.test(text), true, `${role} ${path}: forbidden screen must not render content`);
    if (opts.isMobile) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, `${role}/${lang} ${path}: horizontal overflow on a phone`);
  }
  assert.deepEqual(errors, [], `${role}/${lang}: console errors`);
  await ctx.close();
  return results.length;
}

test('Owner: every screen renders cleanly in English and Macedonian (phone)', async () => {
  assert.ok(await crawl('admin', 'usr_admin', 'en', {}) > 55);
  assert.ok(await crawl('admin', 'usr_admin', 'mk', PHONE) > 55);
});
test('Technician: every screen renders cleanly or is refused; no raw keys', async () => {
  assert.ok(await crawl('technician', 'usr_e1', 'mk', {}) > 40);
  assert.ok(await crawl('technician', 'usr_e1', 'en', PHONE) > 40);
});
test('Viewer: every screen renders cleanly or is refused; no raw keys', async () => {
  assert.ok(await crawl('viewer', 'usr_v1', 'en', {}) > 40);
  assert.ok(await crawl('viewer', 'usr_v1', 'mk', PHONE) > 40);
});
