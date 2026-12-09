import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

test('production: report flags the weak plant, owner enters a month and imports a portal file; technician reads without money', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  await page.goto(`${base}#/reports`);
  await page.click('.hub-card[href="#/production"]');
  await page.waitForSelector('#prod-report');
  assert.ok(await page.isVisible('#prod-report tr.row-warn:has-text("KV01")'), 'demo plant with soiling is under 90 %');
  // Manual entry for the current month on SK01.
  const sk = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id);
  await page.goto(`${base}#/sites/${sk}?tab=production`);
  await page.waitForSelector('#prod-table');
  await page.click('#prod-table tr:first-child button[data-action="prodEnter"]');
  await page.fill('#f-kwh', '12345');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Production saved")');
  await page.waitForSelector('#prod-table tr:first-child td:has-text("12,345")');
  // Portal file with a title line, plant names and European numbers.
  const csv = 'Monthly report\nPlant Name;Statistical Period;PV Yield (kWh);Global Irradiation (kWh/m²)\nСкопје – Илинден;2026-11;210.500,5;48,2\nUNKNOWN;2026-11;1;\n';
  await page.setInputFiles('input[data-change="prodFile"]', { name: 'portal-month.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.waitForSelector('dialog[open] h2:has-text("Check the columns")');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("0 month(s) added, 1 updated · 1 unknown plant(s)")');
  const nov = await page.evaluate((id) => window.__app.repo.get('production', `prod_${id}_2026-11`), sk);
  assert.equal(nov.kwh, 210501); assert.equal(nov.irradiation, 48.2); assert.equal(nov.source, 'import');
  // Technician: sees production, no money column, no entry buttons.
  await switchUser(page, 'usr_e1');
  await page.goto(`${base}#/sites/${sk}?tab=production`);
  await page.waitForSelector('#prod-table');
  assert.equal(await page.locator('#prod-table th:has-text("Revenue")').count(), 0);
  assert.equal(await page.locator('button[data-action="prodEnter"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
