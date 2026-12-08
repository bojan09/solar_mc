import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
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

test('offline field mode: app reopens without network, a fault reported offline waits in the outbox, syncs when back online', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page, 'usr_e1');
  // The service worker has stored the app shell.
  await page.waitForFunction(async () => { const r = await navigator.serviceWorker?.getRegistration(); return !!r?.active && (await (await caches.open('solarops-shell-v1')).keys()).length > 100; }, null, { timeout: 60000 });
  const code = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.kind === 'module' && p.code.startsWith('SK01-A-INV01')).code);
  assert.equal(await page.isVisible('#net-pill'), false, 'nothing shown while online with nothing waiting');

  await ctx.setOffline(true);
  await page.waitForSelector('#net-chip:not([hidden])');
  // Reopen the app without a network: it loads from the device and the person is still signed in.
  await page.reload();
  await page.waitForSelector('.userbtn', { timeout: 30000 });
  await page.waitForSelector('#net-chip:not([hidden])');
  // Field work offline: report a fault.
  await page.goto(`${base}#/faults/new`);
  await page.waitForSelector('#fault-form');
  await page.fill('#fr-code', code); await page.press('#fr-code', 'Tab');
  await page.waitForSelector(`#fault-form .mono:text-is("${code}")`);
  await page.fill('#fr-title', 'Fan noise, reported offline');
  await page.selectOption('#fr-cat', 'mechanical');
  // The button is visible and still (sampled), but Playwright's stability wait does not settle in this offline mobile
  // context, so the click is dispatched on the button itself.
  await page.locator('#fault-form button[type="submit"]').dispatchEvent('click');
  await page.waitForSelector('.page-head .sub:has-text("FLT-")');
  await page.waitForSelector('#net-pill:has-text("No network"):has-text("1 change(s) waiting to sync")');
  await page.locator('#net-pill [data-net="toggle"]').dispatchEvent('click');
  await page.waitForSelector('#net-pill .net-pop li');
  // Other field screens open offline.
  for (const [hash, sel] of [['#/my', '.page-head, h1'], ['#/scan', 'h1'], ['#/work-orders', 'h1']]) { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); }

  await ctx.setOffline(false);
  await page.waitForSelector('.toast:has-text("1 change(s) synced")', { timeout: 15000 });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('solarops.outbox') || '[]').length === 0);
  assert.ok(await page.evaluate(() => window.__app.repo.all('faults').some((f) => f.title === 'Fan noise, reported offline')), 'the fault is kept');
  assert.deepEqual(errors.filter((e) => !/Failed to fetch|NetworkError|ERR_INTERNET_DISCONNECTED/.test(e)), []);
  await ctx.close();
});
