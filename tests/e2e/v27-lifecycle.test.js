import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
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
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);

test('lifecycle through the UI: register → install into the empty hail slot → commission → remove to stock → retire', async () => {
  const { page, ctx, errors } = await open();
  const slot = await page.evaluate(() => { const a = window.__app; return a.repo.all('positions').find((p) => p.kind === 'module' && !a.repo.all('installations').some((i) => i.positionId === p.id && !i.to)); });
  await go(page, '#/equipment?tab=register', 'table.dt');
  await act(page, 'button[data-action="registerUnit"]');
  await page.selectOption('#f-modelId', 'mdl_ja550');
  await submitDialog(page);
  await page.waitForSelector('dialog[open] #f-serial');
  await page.fill('#f-serial', 'JA-E2E-LIFE-1');
  await submitDialog(page);
  await toast(page, 'Unit registered');
  await page.waitForSelector('.page-head .sub:has-text("Registered (stock)")');
  await act(page, 'button[data-action="installUnit"]');
  await page.selectOption('#f-positionId', slot.id);
  await page.fill('#f-reason', 'Replacement for hail-damaged module');
  await submitDialog(page);
  await toast(page, 'Unit installed');
  await act(page, 'button[data-action="commission"]');
  await submitDialog(page);
  await toast(page, 'Commissioning recorded');
  await act(page, 'button[data-action="removeUnit"]');
  await page.fill('#f-reason', 'Installed in the wrong row');
  await submitDialog(page);
  await toast(page, 'Unit removed');
  await act(page, 'button[data-action="retire"]');
  await page.fill('#f-reason', 'Glass cracked during removal');
  await submitDialog(page);
  await toast(page, 'Unit retired');
  await page.waitForSelector('.page-head .sub:has-text("Retired")');
  assert.equal(await page.isVisible('button[data-action="installUnit"]'), false);
  await page.click('.tabs a:has-text("Lifecycle")');
  const tl = await page.textContent('.timeline');
  for (const s of ['Registered in stock', `Installed at ${slot.code}`, 'Commissioned on', 'Removed → Registered (stock)', 'Retired']) assert.ok(tl.includes(s), s);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('warranty: dashboard tile opens the register filtered to expiring warranties; faulty label replaces "Not working"', async () => {
  const { page, ctx, errors } = await open();
  assert.ok(await page.isVisible('section[aria-label="Inverter status"] .kpi:has-text("Faulty")'));
  // The attention list shows only non-zero items; follow it when present, else open the same link.
  if (await page.isVisible('.attn:has-text("Warranty expiring")')) await page.click('.attn:has-text("Warranty expiring")');
  else await page.goto(`${base}#/equipment?tab=register&warranty=expiring`);
  await page.waitForSelector('table.dt');
  assert.equal(await page.inputValue('#rg-warranty'), 'expiring');
  const rows = await page.$$eval('table.dt tbody tr', (r) => r.map((x) => x.textContent));
  assert.ok(rows.every((x) => x.includes('Warranty expiring') || x.includes('No matching')), 'only expiring rows');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('mobile: unit page with lifecycle actions has no overflow', async () => {
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const h of ['#/units/eq_spare_inv_1', '#/units/eq_retired_1', '#/equipment?tab=register']) {
    await go(m.page, h);
    assert.ok(await m.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), h);
  }
  await m.ctx.close();
});
