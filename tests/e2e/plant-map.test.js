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
  await page.waitForSelector('#plant-map .pm-pin');
  assert.equal(await page.locator('#plant-map .pm-pin').count(), n);
  assert.equal(await page.locator('#map-list tbody tr').count(), n);
  await page.locator('#plant-map .pm-pin').first().click();
  assert.ok(await page.isVisible('.leaflet-popup-content a:has-text("Directions")[href*="google.com/maps/dir"]'));
  await page.waitForSelector('.leaflet-popup-content a:has-text("Open plant")');
  await page.click('.leaflet-popup-content a:has-text("Open plant")');
  await page.waitForURL(/#\/sites\//);
  // Dashboard card.
  await page.goto(`${base}#/`);
  await page.waitForSelector('#dash-map .pm-pin');
  // Offline: no map, the list stays.
  await ctx.setOffline(true);
  await page.goto(`${base}#/map`);
  await page.waitForSelector('#plant-map:has-text("No network")');
  assert.equal(await page.locator('#map-list tbody tr').count(), n);
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('set a plant location: paste a map link, search an address (stubbed), tap the map; saved coordinates and address', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  let searches = 0;
  await ctx.route(/nominatim\.openstreetmap\.org\/search/, (r) => { searches += 1; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ lat: '41.7461', lon: '22.2051', display_name: 'Ново Село, Штип, North Macedonia' }]) }); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  const st = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'ST01').id);
  await page.goto(`${base}#/sites/${st}`);
  await page.click(`a[href="#/map?set=${st}"]`);
  await page.waitForSelector('#loc-panel h2:has-text("ST01")');
  await page.waitForSelector('#plant-map.is-editing .pm-pending');
  // 1. A pasted Google Maps link.
  await page.fill('#loc-coords', 'https://www.google.com/maps/@41.7335,22.1948,15z');
  await page.click('#loc-panel form[data-submit="locApply"] button[type="submit"]');
  await page.waitForSelector('#loc-pending:has-text("41.7335, 22.1948")');
  // Bad input is refused.
  await page.fill('#loc-coords', 'Штип'); await page.click('#loc-panel form[data-submit="locApply"] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Could not read coordinates")');
  // 2. Address search.
  await page.fill('#loc-q', 'Ново Село Штип');
  await page.click('#loc-panel form[data-submit="locSearch"] button[type="submit"]');
  await page.click('.loc-result:has-text("Ново Село")');
  await page.waitForSelector('#loc-pending:has-text("41.7461, 22.2051")');
  assert.ok(await page.isVisible('#loc-addr-wrap:has-text("Ново Село, Штип")'));
  assert.equal(searches, 1);
  // 3. Tap the map: the pin moves there.
  const box = await page.locator('#plant-map').boundingBox();
  await page.mouse.click(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30);
  await page.waitForFunction(() => !document.getElementById('loc-pending').textContent.includes('41.7461, 22.2051'));
  const shown = (await page.textContent('#loc-pending')).match(/(-?\d+\.\d+), (-?\d+\.\d+)/);
  await page.click('button[data-action="locSave"]');
  await page.waitForSelector('.toast:has-text("Location saved")');
  const saved = await page.evaluate((id) => { const p = window.__app.repo.get('positions', id); return { lat: p.lat, lng: p.lng, address: p.address }; }, st);
  assert.equal(saved.lat, Number(shown[1])); assert.equal(saved.lng, Number(shown[2]));
  assert.equal(saved.address, 'Ново Село, Штип, North Macedonia');
  assert.equal(await page.locator('#loc-panel').count(), 0, 'panel closes after saving');
  assert.deepEqual(errors, []);
  await ctx.close();
});
