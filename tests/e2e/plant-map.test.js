import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, navTo } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

test('plant map: a marker per plant with coordinates, popup opens the plant, list always there, offline shows the list only', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  const n = await page.evaluate(() => window.__app.repo.all('positions').filter((p) => p.kind === 'site' && Number.isFinite(p.lat)).length);
  await navTo(page, '#/map');
  await page.waitForSelector('#plant-map .leaflet-interactive');
  assert.equal(await page.locator('#plant-map path.leaflet-interactive').count(), n);
  assert.equal(await page.locator('#map-list tbody tr').count(), n);
  await page.locator('#plant-map path.leaflet-interactive').first().dispatchEvent('click');
  await page.waitForSelector('.leaflet-popup-content a:has-text("Open plant")');
  await page.click('.leaflet-popup-content a:has-text("Open plant")');
  await page.waitForURL(/#\/sites\//);
  // Dashboard card.
  await page.goto(`${base}#/`);
  await page.waitForSelector('#dash-map .leaflet-interactive');
  // Offline: no map, the list stays.
  await ctx.setOffline(true);
  await page.goto(`${base}#/map`);
  await page.waitForSelector('#plant-map:has-text("No network")');
  assert.equal(await page.locator('#map-list tbody tr').count(), n);
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
  await ctx.close();
});
