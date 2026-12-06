import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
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

async function open(opts = {}, { lang = 'en', user = 'usr_admin' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', acceptDownloads: true, ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page, user);
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel, { state: 'attached' }); };
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const bytes = async (download) => readFileSync(await download.path());

test('unit QR tab: asset-ID link, PDF label, history, reprint needs a reason', async () => {
  const { page, ctx, errors } = await open();
  const u = await page.evaluate(() => { const r = window.__app.repo; const e = r.all('equipment').find((x) => x.assetCode && x.lifecycle === 'installed'); return { id: e.id, code: e.assetCode }; });
  await go(page, `#/units/${u.id}?tab=qr`, '.qr-panel');
  assert.ok((await page.textContent('.qr-panel')).includes(`#/q/${u.code}`));
  assert.ok(await page.isVisible('text=Never printed'));
  const [d1] = await Promise.all([page.waitForEvent('download'), page.click('.qr-panel button[data-action="qrLabel"]')]);
  assert.equal(d1.suggestedFilename(), 'QR-000001.pdf');
  const pdf = (await bytes(d1)).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4') && /\/Count 1/.test(pdf));
  await toast(page, 'Labels QR-000001 created');
  await page.waitForSelector('.qr-panel ~ h3 + .table-wrap td:has-text("QR-000001"), td:has-text("QR-000001")');
  // Second print → reason dialog.
  await page.click('.qr-panel button[data-action="qrPng"]');
  await page.waitForSelector('dialog[open] h2:has-text("Reprint labels")');
  await page.selectOption('#f-code', 'damaged');
  const [d2] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button[type="submit"]')]);
  assert.match(d2.suggestedFilename(), new RegExp(`^qr-${u.code}\\.png$`));
  await page.waitForSelector('td:has-text("Label damaged")');
  // The label QR opens the unit.
  await go(page, `#/q/${u.code.toLowerCase()}`, `.page-head`);
  await page.waitForURL(new RegExp(`#/units/${u.id}`));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('bulk: all SK01 inverters → A4 24 PDF with the right page count; PNG ZIP; history', async () => {
  const { page, ctx, errors } = await open();
  const site = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id);
  await go(page, `#/qr?site=${site}&kind=inverter`, '#ql-all');
  const n = await page.locator('tbody input[data-change="qlOne"]').count();
  assert.ok(n > 0);
  await page.check('#ql-all');
  await page.waitForSelector(`text=${n} selected`);
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.click('button[data-action="qlGenerate"][data-format="pdf"]')]);
  const s = (await bytes(pdf)).toString('latin1');
  assert.ok(new RegExp(`/Count ${Math.ceil(n / 24)}\\b`).test(s));
  await page.waitForSelector('text=0 selected');
  await page.waitForSelector('td:has-text("QR-000001")');
  // Never-printed filter now hides them; a block ZIP works.
  await page.selectOption('#ql-printed', 'never');
  await page.waitForSelector('.empty-state');
  await go(page, `#/qr?site=${site}&kind=block`, '#ql-all');
  await page.check('#ql-all');
  const [zip] = await Promise.all([page.waitForEvent('download'), page.click('button[data-action="qlGenerate"][data-format="zip"]')]);
  const z = await bytes(zip);
  assert.equal(z.readUInt32LE(0), 0x04034b50);
  assert.ok(z.includes(Buffer.from('SK01-A.png')));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('QR address setting changes new links; old links still resolve; manual scan by asset ID', async () => {
  const { page, ctx, errors } = await open();
  const u = await page.evaluate(() => { const e = window.__app.repo.all('equipment').find((x) => x.assetCode && x.lifecycle === 'installed'); return { id: e.id, code: e.assetCode }; });
  await go(page, '#/qr', '#ql-base');
  await page.fill('#ql-base', 'ftp://nope');
  await page.click('form[data-submit="qlBase"] button[type="submit"]');
  await toast(page, 'Enter an https:// address');
  await page.fill('#ql-base', 'https://qr.example.mk/');
  await page.click('form[data-submit="qlBase"] button[type="submit"]');
  await toast(page, 'QR address saved');
  await go(page, `#/units/${u.id}?tab=qr`, '.qr-panel');
  assert.ok((await page.textContent('.qr-panel')).includes(`https://qr.example.mk/#/q/${u.code}`));
  await go(page, `#/q/${u.id}`, '.page-head');
  await page.waitForURL(new RegExp(`#/units/${u.id}`));
  await go(page, '#/scan', '#scan-code');
  await page.fill('#scan-code', u.code);
  await page.click('form[data-submit="manual"] button');
  await page.waitForURL(new RegExp(`#/units/${u.id}`));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('access and language: viewer and technician have no QR labels page; Macedonian Owner prints; mobile 390 px', async () => {
  const v = await open({}, { user: 'usr_v1' });
  assert.equal(await v.page.locator('nav a[href="#/qr"]').count(), 0);
  await v.ctx.close();
  const t = await open({}, { user: 'usr_e1' });
  assert.equal(await t.page.locator('nav a[href="#/qr"]').count(), 0, 'technicians do not print labels');
  await t.ctx.close();
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: null, user: 'usr_admin' });
  await go(page, '#/qr', '#ql-kind');
  assert.ok(await page.isVisible('h1:has-text("QR етикети")'));
  assert.equal(await page.locator('#ql-base').count(), 1, 'the Owner can set the QR base address');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 0, `overflow ${over}px`);
  assert.deepEqual(errors, []);
  await ctx.close();
});
