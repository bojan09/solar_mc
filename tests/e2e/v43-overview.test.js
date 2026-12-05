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
async function open(user, lang = 'en', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base); await signIn(page, user);
  return { page, ctx, errors };
}
test('overview: totals match the data, filters work, viewer can read, readiness is Owner-only', async () => {
  const { page, ctx, errors } = await open('usr_admin');
  await page.goto(`${base}#/overview`);
  await page.waitForSelector('[data-totals]');
  const expected = await page.evaluate(() => window.__app.repo.all('positions').filter((p) => p.kind === 'site').length);
  assert.equal(await page.locator('tr[data-plant]').count(), expected);
  const sites = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.kind === 'site').id);
  await page.selectOption('#ovf-site', sites);
  await page.waitForFunction(() => document.querySelectorAll('tr[data-plant]').length === 1);
  await page.goto(`${base}#/readiness`);
  await page.waitForSelector('tr[data-feature="multiSite"]');
  assert.ok(await page.isVisible('tr[data-feature="serverEnforcement"]:has-text("Blocked")'));
  await switchTo(page, 'usr_v1');
  await page.goto(`${base}#/overview`);
  await page.waitForSelector('[data-totals]');
  await page.goto(`${base}#/readiness`);
  await page.waitForSelector('#main .empty-state, #main [role="alert"], #main h1');
  assert.equal(await page.locator('tr[data-feature]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
async function switchTo(page, user) {
  await page.click('[data-menu="user"]'); await page.click('[data-action="signOut"]'); await signIn(page, user);
}
