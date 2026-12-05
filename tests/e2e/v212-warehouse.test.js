import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, act } from './helpers.js';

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
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const qty = (page, part, wh) => page.evaluate(([p, w]) => window.__app.repo.all('stockMovements').filter((m) => m.partId === p && (!w || m.warehouseId === w)).reduce((s, m) => s + m.qty, 0), [part, wh]);

test('transfer to the SK01 store, issue on an SK01 WO from the store, return one, unit shows parts used', async () => {
  const { page, ctx, errors } = await open();
  const FAN = 'part_hua_fan_01';
  await go(page, `#/parts/${FAN}`);
  assert.ok(await page.isVisible('h2:has-text("Stock by warehouse")'));
  assert.ok(await page.isVisible('a:has-text("Huawei SUN2000-100KTL-M2")'), 'compatible model listed');
  const sk0 = await qty(page, FAN, 'wh_sk01');
  await act(page, 'button[data-action="transfer"]');
  await page.selectOption('#f-fromId', 'wh_main');
  await page.selectOption('#f-toId', 'wh_sk01');
  await page.fill('#f-qty', '1');
  await page.fill('#f-reason', 'Spare for site');
  await submitDialog(page);
  await toast(page, 'Stock transferred');
  assert.equal(await qty(page, FAN, 'wh_sk01'), sk0 + 1);
  // WO on an SK01 inverter: the issue dialog defaults to the SK01 store and shows the fan as compatible.
  const ids = await page.evaluate(() => {
    const a = window.__app, r = a.repo;
    const busy = new Set(r.all('workOrders').filter((w) => !['completed', 'closed', 'cancelled'].includes(w.status)).map((w) => w.positionId));
    const p = r.all('positions').find((x) => x.kind === 'inverter' && x.code.startsWith('SK01') && !busy.has(x.id));
    const wo = a.dispatcher.dispatch('wo.create', { positionId: p.id, title: 'Fan replacement', description: 'Fan' }, r.get('users', 'usr_admin')).result.id;
    return { wo, eq: r.all('installations').find((i) => i.positionId === p.id && !i.to).equipmentId };
  });
  await go(page, `#/work-orders/${ids.wo}`, '.wo-head');
  await page.click('button[data-action="issuePart"]');
  assert.equal(await page.inputValue('#f-warehouseId'), 'wh_sk01');
  assert.match(await page.textContent('#f-partId option:nth-child(2)'), /✓/);
  await page.selectOption('#f-partId', FAN);
  await page.fill('#f-qty', '2');
  await submitDialog(page);
  await page.waitForSelector('td:has-text("2 × Надворешен вентилатор")');
  assert.equal(await qty(page, FAN, 'wh_sk01'), sk0 - 1);
  await page.click('button[data-action="returnPart"]');
  await page.selectOption('#f-warehouseId', 'wh_sk01');
  await submitDialog(page);
  await toast(page, 'Part returned to stock');
  assert.equal(await qty(page, FAN, 'wh_sk01'), sk0);
  await go(page, `#/units/${ids.eq}?tab=parts`, '#unit-parts');
  assert.ok((await page.textContent('#unit-parts')).includes('HUA-FAN-01'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('inventory tabs: warehouse filter, warehouses, movements register with CSV, consumption by plant with CSV', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/inventory', 'table.dt');
  await page.selectOption('#inv-wh', 'wh_sk01');
  await page.waitForURL(/wh=wh_sk01/);
  await go(page, '#/inventory?tab=warehouses', 'table.dt');
  await page.click('a:has-text("WH-SK01")');
  await page.waitForSelector('h2:has-text("Stock in this warehouse")');
  await go(page, '#/inventory?tab=movements', '#movements');
  await page.selectOption('#mv-kind', 'transfer_in');
  await page.waitForURL(/kind=transfer_in/);
  await page.waitForSelector('#movements td:has-text("Transfer in")');
  const [mv] = await Promise.all([page.waitForEvent('download'), page.click('button[data-action="mvCsv"]')]);
  assert.match(readFileSync(await mv.path(), 'utf8'), /transfer|Transfer in/i);
  await go(page, '#/inventory?tab=consumption&by=site', '#consumption');
  assert.ok((await page.locator('#consumption tbody tr').count()) > 0);
  const [cn] = await Promise.all([page.waitForEvent('download'), page.click('button[data-action="cnCsv"]')]);
  assert.match(readFileSync(await cn.path(), 'utf8'), /site;qty;value;workOrders/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Macedonian, mobile 390 px: inventory tabs fit', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: null });
  for (const tab of ['parts', 'warehouses', 'movements', 'consumption']) {
    await go(page, `#/inventory?tab=${tab}`, '.tabs');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, `${tab}: overflow ${over}px`);
  }
  assert.ok(await page.isVisible('a:has-text("Потрошувачка")'));
  assert.deepEqual(errors, []);
  await ctx.close();
});
