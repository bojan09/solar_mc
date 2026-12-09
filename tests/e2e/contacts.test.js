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

test('contacts: owner adds a plant contact; emergency first; call links; shown on the plant and on its work orders; technician reads only', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  await navTo(page, '#/contacts');
  await page.waitForSelector('#ct-list');
  assert.match(await page.textContent('#ct-list li:first-child'), /Emergency/, 'emergency contacts first');
  const sk = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id);
  await page.click('button[data-action="ctEdit"]:has-text("Add contact")');
  await page.selectOption('#f-kind', 'service');
  await page.fill('#f-name', 'Tracker service team');
  await page.fill('#f-phone', '+389 70 555 123');
  await page.selectOption('#f-siteId', sk);
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Contact saved")');
  assert.equal(await page.getAttribute('#ct-list li:has-text("Tracker service team") a[href^="tel:"]', 'href'), 'tel:+38970555123');
  // Missing phone and email is refused.
  await page.click('button[data-action="ctEdit"]:has-text("Add contact")');
  await page.fill('#f-name', 'No number');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Enter a phone number or an email address")');
  // On the plant and on a work order there.
  await page.goto(`${base}#/sites/${sk}`);
  await page.waitForSelector('h2:has-text("Contacts for this plant")');
  assert.ok(await page.isVisible('li:has-text("Tracker service team")'));
  const wo = await page.evaluate((s) => window.__app.repo.all('workOrders').find((w) => w.siteId === s).id, sk);
  await page.goto(`${base}#/work-orders/${wo}`);
  await page.waitForSelector('h2:has-text("Contacts for this plant")');
  // Technician: in the field menu, no edit buttons.
  await switchUser(page, 'usr_e1');
  await navTo(page, '#/contacts');
  await page.waitForSelector('#ct-list');
  assert.equal(await page.locator('button[data-action="ctEdit"], button[data-action="ctRemove"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
