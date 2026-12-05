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
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');

test('plants list shows status and DC/AC derived from equipment; overview shows technical data and personnel', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/sites', 'table.dt');
  const row = await page.textContent('table.dt tbody tr:has(a:text-is("SK01"))');
  assert.match(row, /Operational/);
  assert.match(row, /2,000/, 'AC 20 × 100 kW');
  assert.match(await page.textContent('table.dt tbody tr:has(a:text-is("KV01"))'), /Limited operation/);
  await page.click('a:text-is("SK01")');
  await page.waitForSelector('.kpi:has-text("AC capacity")');
  const main = await page.textContent('main');
  for (const s of ['2,000 kW', 'ТС Илинден 2', 'Марија Трајковска', '1 empty positions']) assert.ok(main.includes(s), s);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('register a new plant with validation, then edit its status', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/sites', 'table.dt');
  await page.click('button[data-action="newPlant"]');
  await page.fill('#f-code', 'SK01');
  await page.fill('#f-name', 'Скопје – Визбегово');
  await page.fill('#f-city', 'Скопје');
  await page.fill('#f-lat', '95');
  await submitDialog(page);
  await page.waitForSelector('#f-lat-err:has-text("valid number")');
  await page.fill('#f-lat', '42.05');
  await page.fill('#f-lng', '21.47');
  await submitDialog(page);
  await page.waitForSelector('.toast:has-text("already used")');
  await page.click('button[data-action="newPlant"]');
  await page.fill('#f-code', 'sk02');
  await page.fill('#f-name', 'Скопје – Визбегово');
  await page.fill('#f-city', 'Скопје');
  await submitDialog(page);
  await page.waitForSelector('h1:text-is("Скопје – Визбегово")');
  assert.match(await page.textContent('.page-head .sub'), /SK02.*Commissioning/s);
  assert.match(await page.textContent('.kpi:has-text("AC capacity")'), /0 kW/);
  await act(page, 'button[data-action="edit"]');
  await page.selectOption('#f-status', 'operational');
  await page.fill('#f-exportLimitKw', '900');
  await submitDialog(page);
  await page.waitForSelector('.page-head .sub:has-text("Operational")');
  assert.ok((await page.textContent('main')).includes('900 kW'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technicians cannot register plants; mobile plant pages have no overflow', async () => {
  const { page, ctx } = await open();
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, '#/sites', 'table.dt');
  assert.equal(await page.isVisible('button[data-action="newPlant"]'), false);
  await ctx.close();
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const id = await m.page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id);
  for (const h of ['#/sites', `#/sites/${id}`]) {
    await go(m.page, h);
    assert.ok(await m.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), h);
  }
  await m.ctx.close();
});
