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

test('owner alerts: settings saved, alarms alert the owner (bell + log), email/Viber previews, test alert; Owner only', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  // Reachable from the Administration hub.
  await page.goto(`${base}#/admin`);
  await page.click('.hub-card[href="#/owner-alerts"]');
  await page.waitForSelector('h1:has-text("Owner alerts")');
  assert.ok(await page.isVisible('text=No alerts sent yet.'), 'what was already true at start is not sent');
  // Settings: email + Viber number, Viber on, stock alerts on.
  await page.fill('#oa-email', 'owner@example.com'); await page.press('#oa-email', 'Tab');
  await page.waitForSelector('.toast:has-text("Alert settings saved")');
  await page.waitForFunction(() => window.__app.settings().ownerAlerts?.email === 'owner@example.com');
  await page.fill('#oa-viber', '+389 70 123 456'); await page.press('#oa-viber', 'Tab');
  await page.waitForFunction(() => window.__app.settings().ownerAlerts?.viberPhone === '+389 70 123 456');
  await page.waitForSelector('#oa-ch-viber:not(:checked)');
  await page.locator('#oa-ch-viber').dispatchEvent('click');
  await page.waitForFunction(() => window.__app.settings().ownerAlerts?.channels?.viber === true);
  await page.fill('#oa-email', 'not-an-email'); await page.press('#oa-email', 'Tab');
  await page.waitForSelector('.toast:has-text("Enter a valid email address")');
  const cfg = await page.evaluate(() => window.__app.settings().ownerAlerts);
  assert.equal(cfg.email, 'owner@example.com'); assert.equal(cfg.viberPhone, '+389 70 123 456'); assert.equal(cfg.channels.viber, true);
  // New alarms → alerts in the log and the owner's bell.
  await page.goto(`${base}#/alarms`);
  await page.click('button[data-action="almDemo"]');
  await page.goto(`${base}#/owner-alerts`);
  await page.waitForSelector('#oa-log tr:has-text("Critical alarm: Grid loss")');
  const row = page.locator('#oa-log tr:has-text("Critical alarm: Grid loss")');
  assert.match(await row.textContent(), /Shown.*Sent.*Preview.*Preview/);
  assert.ok(await page.evaluate(() => window.__app.repo.where('notifications', (n) => n.userId === 'usr_admin' && n.event === 'owner.alarmCritical').length === 1));
  await row.locator('button[data-action="oaPreview"]').click();
  await page.waitForSelector('dialog[open] .oa-mail-subj:has-text("[SolarOps] Critical alarm: Grid loss")');
  assert.ok(await page.isVisible('dialog[open] .oa-viber:has-text("SolarOps: Critical alarm")'));
  await page.click('dialog[open] button[type="submit"]');
  // Test alert.
  await page.click('button[data-action="oaTest"]');
  await page.waitForSelector('#oa-log tr:has-text("Test alert from SolarOps")');
  // Technicians cannot open the page and get no owner alerts.
  await switchUser(page, 'usr_e1');
  await page.goto(`${base}#/owner-alerts`);
  await page.waitForSelector('.page-head, .empty-state, [role="alert"]');
  assert.equal(await page.locator('#oa-email').count(), 0);
  assert.equal(await page.evaluate(() => window.__app.repo.where('notifications', (n) => n.userId === 'usr_e1' && String(n.event).startsWith('owner.')).length), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
