import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser, navTo } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

test('deadlines: one list from recorded deadlines, documents, warranties and equipment checks; add, renew; dashboard; technician reads only', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  await page.waitForSelector('.attn-card a[href^="#/deadlines"]');
  await navTo(page, '#/deadlines');
  await page.waitForSelector('#dl-table');
  await page.click('button[data-chip="all"]');
  await page.waitForSelector('button[data-chip="all"][aria-pressed="true"]');
  for (const src of ['Recorded deadline', 'Warranty', 'Equipment check']) assert.ok(await page.locator(`#dl-table td:has-text("${src}")`).count() > 0, src);
  // Add a deadline due in 10 days, then renew it by a year.
  const due = await page.evaluate(() => { const d = new Date(Date.parse(`${window.__app.clock.todayIso()}T00:00:00Z`) + 10 * 864e5); return d.toISOString().slice(0, 10); });
  await page.click('button[data-action="dlEdit"]:has-text("Add deadline")');
  await page.selectOption('#f-kind', 'licence');
  await page.fill('#f-title', 'Electricity producer licence');
  await page.fill('#f-dueDate', due);
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Deadline saved")');
  await page.click('button[data-chip="d30"]');
  const row = page.locator('#dl-table tr:has-text("Electricity producer licence")');
  assert.match(await row.textContent(), /in 10 day\(s\)/);
  await row.locator('button[data-action="dlRenew"]').click();
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Deadline renewed")');
  assert.equal(await page.locator('#dl-table tr:has-text("Electricity producer licence")').count(), 0, 'moved out of the 30-day view');
  await switchUser(page, 'usr_e1');
  await page.goto(`${base}#/deadlines`);
  await page.waitForSelector('h1:has-text("Deadlines")');
  assert.equal(await page.locator('button[data-action="dlEdit"], button[data-action="dlRenew"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
