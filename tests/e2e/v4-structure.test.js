import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let server, browser, base;
test.before(async () => { server = await startServer({ root: process.cwd(), port: 0 }); base = `http://localhost:${server.address().port}/`; browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); server?.close(); });
test('block > inverter > panel can be opened step by step; sidebar groups fold and remember', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-GB' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base); await signIn(page, 'usr_admin');
  await page.goto(`${base}#/structure`);
  await page.waitForSelector('[data-tree] .tree-site');
  await page.click('.tree-site > .tree-row .tree-btn');
  await page.waitForSelector('.tree-block');
  // a block whose inverters carry panels (not every inverter has them tracked)
  const blockId = await page.evaluate(() => { const r = window.__app.repo; const withPanels = r.all('positions').find((p) => p.kind === 'mppt'); let q = withPanels; while (q && q.kind !== 'block') q = r.get('positions', q.parentId); return q.id; });
  await page.goto(`${base}#/blocks/${blockId}`);
  await page.waitForSelector('[data-tree] .tree-inverter');
  await page.click('.tree-inverter:has(.tree-btn[aria-expanded]) > .tree-row .tree-btn');
  await page.waitForSelector('.tree-mppt');
  await page.click('.tree-mppt > .tree-row .tree-btn');
  await page.waitForSelector('.tree-module');
  assert.ok((await page.locator('.tree-module').count()) >= 1, 'panels are listed');
  // sidebar: a closed group opens on demand and the choice is remembered
  const grp = page.locator('.nav-group[data-group="stock"]');
  assert.equal(await grp.locator('.nav-items').isHidden(), true, 'stock starts folded');
  await grp.locator('.nav-group-label').click();
  assert.equal(await grp.locator('.nav-items').isVisible(), true);
  await page.goto(`${base}#/work-orders`);
  await page.waitForSelector('.nav-group[data-group="maintenanceArea"] .nav-items');
  assert.equal(await page.locator('.nav-group[data-group="stock"] .nav-items').isVisible(), true, 'remembered');
  // the group of the current page opens by itself
  await page.goto(`${base}#/costs`);
  await page.waitForSelector('.nav-item[data-nav="costs"]', { state: 'visible' });
  assert.deepEqual(errors, []);
  await ctx.close();
});
