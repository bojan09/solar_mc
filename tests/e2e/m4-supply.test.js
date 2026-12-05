import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser, act } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page);
  await page.waitForSelector('.kpi-value', { timeout: 30000 });
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const qty = (page, partId) => page.evaluate((id) => window.__app.repo.all('stockMovements').filter((m) => m.partId === id).reduce((s, m) => s + m.qty, 0), partId);

test('scenario 8: receiving an ordered PO raises stock and appears in the part ledger', async () => {
  const { page, ctx, errors } = await open();
  const po = await page.evaluate(() => window.__app.repo.all('purchaseOrders').find((p) => p.status === 'ordered' && p.lines.length === 1));
  const line = po.lines[0];
  const before = await qty(page, line.partId);
  await go(page, '#/purchase-orders');
  await page.click('.chips button:has-text("Ordered")');
  await page.click(`a.mono:text-is("${po.number}")`);
  await page.waitForSelector('button[data-action="receive"]');
  await page.click('button[data-action="receive"]');
  assert.equal(await page.inputValue(`#f-q_${line.partId}`), String(line.qty));
  await page.fill('#f-note', 'Delivery note DN-4471');
  await submitDialog(page);
  await toast(page, 'Delivery received');
  await page.waitForSelector('.page-head .sub:has-text("Received")');
  assert.equal(await qty(page, line.partId), before + line.qty);
  await go(page, `#/parts/${line.partId}`, '#ledger');
  const first = await page.textContent('#ledger tbody tr:first-child');
  assert.ok(first.includes(po.number) && first.includes(`+${line.qty}`), first);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('draft PO: create, add and edit lines, place order', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/purchase-orders');
  await page.click('button[data-action="newPo"]');
  await page.selectOption('#f-supplierId', 'sup_elek');
  await submitDialog(page);
  await page.waitForSelector('form[data-submit="addLine"]');
  await page.click('button[data-action="order"]');
  await toast(page, 'Add at least one line first.');
  await page.selectOption('#al-part', 'part_fuse_15a');
  await page.fill('#al-qty', '20');
  await page.click('form[data-submit="addLine"] button[type="submit"]');
  await page.waitForSelector('#ql-part_fuse_15a');
  assert.match(await page.textContent('[data-role="po-total"]'), /7.?600/);
  await page.fill('#ql-part_fuse_15a', '30');
  await page.press('#ql-part_fuse_15a', 'Tab');
  await page.waitForFunction(() => /11.?400/.test(document.querySelector('[data-role="po-total"]').textContent));
  await page.click('button[data-action="order"]');
  await toast(page, 'Order placed');
  await page.waitForSelector('.page-head .sub:has-text("Ordered")');
  assert.equal(await page.isVisible('#ql-part_fuse_15a'), false, 'lines locked after ordering');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('low stock: inventory filter, one-click draft POs, no duplicates; adjust writes ledger', async () => {
  const { page, ctx, errors } = await open();
  await page.click('.attn:has-text("Low-stock parts")');
  await page.waitForSelector('.chips button[aria-pressed="true"]:has-text("Low stock")');
  const lowRows = await page.$$eval('table.dt tbody tr', (r) => r.length);
  assert.ok(lowRows >= 3);
  await page.click('button[data-action="orderLow"]');
  await toast(page, 'draft purchase orders created');
  await page.waitForSelector('.chips button[aria-pressed="true"]:has-text("Draft")');
  await go(page, '#/inventory');
  await page.click('button[data-action="orderLow"]');
  await toast(page, 'No low-stock parts need ordering.');

  await go(page, '#/parts/part_flt_air_01', '#ledger');
  const before = await qty(page, 'part_flt_air_01');
  await act(page, 'button[data-action="adjust"]');
  await page.fill('#f-delta', '-2');
  await page.fill('#f-reason', 'Damaged in storage');
  await submitDialog(page);
  await toast(page, 'Stock adjusted');
  assert.equal(await qty(page, 'part_flt_air_01'), before - 2);
  assert.ok((await page.textContent('#ledger tbody tr:first-child')).includes('Damaged in storage'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technicians see stock read-only and no purchasing; a technician granted viewPurchasing sees orders read-only', async () => {
  const { page, ctx } = await open();
  await page.evaluate(() => window.__app.run('employee.setOverrides', { userId: 'usr_mc1', overrides: { viewPurchasing: true } }));
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, '#/inventory');
  assert.ok(await page.isVisible('text=Receiving and adjusting needs the inventory permission.'));
  assert.equal(await page.isVisible('button[data-action="newPart"]'), false);
  await go(page, '#/parts/part_hua_fan_01', '#ledger');
  assert.equal(await page.isVisible('button[data-action="receive"]'), false);
  const po = await page.evaluate(() => window.__app.repo.all('purchaseOrders').find((p) => p.status === 'ordered').id);
  // V2.2: technicians have no purchasing access at all; coordinators see orders read-only.
  await go(page, `#/purchase-orders/${po}`, '.empty-state[role="alert"]');
  assert.equal(await page.locator('.sidebar a[data-nav="purchaseOrders"]').count(), 0);
  await switchUser(page, 'usr_mc1', 'Ана Стојановска');
  await go(page, `#/purchase-orders/${po}`);
  assert.equal(await page.isVisible('button[data-action="receive"]'), false);
  assert.ok(await page.isVisible('text=Ordering and receiving needs the purchasing permission.'));
  await ctx.close();
});

test('supplier profile shows parts, spend and history; mobile inventory has no page overflow', async () => {
  const { page, ctx } = await open();
  await go(page, '#/suppliers', 'table.dt');
  await page.click('a:text-is("EuroPV Parts GmbH")');
  await page.waitForSelector('h1:text-is("EuroPV Parts GmbH")');
  assert.ok((await page.textContent('main')).includes('PO-0003'));
  await ctx.close();
  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await go(m.page, '#/inventory', 'table.dt');
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `overflow ${overflow}`);
  await m.ctx.close();
});
