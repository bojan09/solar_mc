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

test('QR menu in the page header: download from any tab; viewers get an untracked image', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  const inv = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'SK01-A-INV01').id);
  await page.goto(`${base}#/positions/${inv}`);
  await page.waitForSelector('.page-head .qr-menu');
  const before = await page.evaluate(() => window.__app.repo.all('qrPrints').length);
  // Owner: PNG straight from the overview tab, recorded in print history.
  await page.click('.qr-menu > summary');
  const dl = page.waitForEvent('download');
  await page.click('.qr-menu button:has-text("Download image (PNG)")');
  assert.equal((await dl).suggestedFilename(), 'qr-SK01-A-INV01.png');
  await page.waitForFunction((n) => window.__app.repo.all('qrPrints').length === n + 1, before);
  assert.equal(await page.evaluate(() => document.querySelector('.qr-menu').open), false, 'menu closes after a choice');
  // QR tab: save actions sit right under the code.
  await page.click('.qr-menu > summary');
  await page.click('.qr-menu a:has-text("View QR code")');
  await page.waitForSelector('.qr-save .qr-actions button.btn-primary');

  // Viewer: one download button, nothing recorded.
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/positions/${inv}`);
  await page.waitForSelector('.page-head .qr-menu');
  await page.click('.qr-menu > summary');
  assert.deepEqual(await page.$$eval('.qr-menu .act-more-pop button', (b) => b.map((x) => x.dataset.action)), ['qrImage']);
  const dl2 = page.waitForEvent('download');
  await page.click('.qr-menu button[data-action="qrImage"]');
  assert.equal((await dl2).suggestedFilename(), 'qr-SK01-A-INV01.png');
  assert.equal(await page.evaluate(() => window.__app.repo.all('qrPrints').length), before + 1, 'viewer download is not a label print');
  assert.deepEqual(errors, []);
  await ctx.close();
});
