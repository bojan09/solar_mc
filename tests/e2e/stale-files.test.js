import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

// Seen on iOS after a deploy: an old copy of one file (from the offline cache) next to new files → sign-in failed until refresh.
test('mixed old/new app files: the app reloads itself once with fresh files and sign-in works', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const fresh = readFileSync('js/store/collections.js', 'utf8');
  const old = fresh.replace(", 'alarms', 'ownerAlerts'", '').replace(/DB_VERSION = \d+/, 'DB_VERSION = 24');
  assert.notEqual(old, fresh);
  let served = 0;
  await ctx.route(/\/js\/store\/collections\.js/, (r) => { served += 1; return served === 1 ? r.fulfill({ status: 200, contentType: 'application/javascript', body: old }) : r.continue(); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page, 'usr_admin');
  // After the automatic reload the dashboard works with the new files.
  await page.waitForSelector('.kpi-value', { timeout: 30000 });
  assert.ok(served >= 2, 'fresh file fetched after the reload');
  assert.equal(await page.evaluate(() => window.__app.repo.all('alarms').length >= 0), true);
  assert.equal(errors.filter((e) => !/unknown collection/.test(e)).length, 0, errors.join('\n'));
  await ctx.close();
});
