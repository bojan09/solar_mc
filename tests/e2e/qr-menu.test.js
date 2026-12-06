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

test('QR menu in the page header: everyone downloads from any tab; each download is recorded with who did it', async () => {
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
  const dlCount = () => page.evaluate(() => window.__app.repo.where('audit', (a) => a.action === 'qr.download').length);
  const before = await dlCount();
  // Owner: PNG straight from the overview tab, recorded as a download (not a label print).
  await page.click('.qr-menu > summary');
  const dl = page.waitForEvent('download');
  await page.click('.qr-menu button:has-text("Download image (PNG)")');
  assert.equal((await dl).suggestedFilename(), 'qr-SK01-A-INV01.png');
  await page.waitForSelector('.toast:has-text("QR code SK01-A-INV01 downloaded")');
  assert.equal(await dlCount(), before + 1);
  assert.equal(await page.evaluate(() => document.querySelector('.qr-menu').open), false, 'menu closes after a choice');
  // QR tab: save actions sit right under the code.
  await page.click('.qr-menu > summary');
  await page.click('.qr-menu a:has-text("View QR code")');
  await page.waitForSelector('.qr-save .qr-actions button.btn-primary');

  // Viewer: PNG and SVG, no label printing; the download is recorded under the viewer's name.
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/positions/${inv}`);
  await page.waitForSelector('.page-head .qr-menu');
  await page.click('.qr-menu > summary');
  assert.deepEqual(await page.$$eval('.qr-menu .act-more-pop button', (b) => b.map((x) => x.dataset.action)), ['qrPng', 'qrSvg']);
  const dl2 = page.waitForEvent('download');
  await page.click('.qr-menu button[data-action="qrPng"]');
  assert.equal((await dl2).suggestedFilename(), 'qr-SK01-A-INV01.png');
  assert.equal(await dlCount(), before + 2);
  assert.equal(await page.evaluate(() => window.__app.repo.where('audit', (a) => a.action === 'qr.download').sort((a, b) => b.at.localeCompare(a.at))[0].actorId), 'usr_v1');
  // Owner sees who downloaded on the QR tab.
  await switchUser(page, 'usr_admin');
  await page.goto(`${base}#/positions/${inv}?tab=qr`);
  await page.waitForSelector('h3:has-text("Download history") + .table-wrap td:has-text("Viewer")');
  assert.deepEqual(errors, []);
  await ctx.close();
});
