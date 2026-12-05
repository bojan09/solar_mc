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
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);

test('register lists all unit types with filters; transformer profile shows its technical specifications', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/equipment?tab=register', 'table.dt');
  await page.selectOption('#rg-category', 'conversion');
  await page.selectOption('#rg-typeId', 'type_transformer');
  await page.waitForFunction(() => document.querySelectorAll('table.dt tbody tr').length === 5);
  assert.match(await page.textContent('table.dt tbody'), /TRF-0000/);
  await page.click('table.dt tbody tr:has-text("SK01-TR1") a.mono >> nth=0');
  await page.waitForSelector('h1.mono:has-text("TRF-")');
  const main = await page.textContent('main');
  for (const s of ['Technical specifications', '2,500 kVA', 'Dyn11', 'Next oil test']) assert.ok(main.includes(s), s);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('catalogue: new type with a field, a model with that field required, then it appears in the register filter', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/catalog?tab=types', 'table.dt');
  await page.click('button[data-action="newType"]');
  await page.fill('#f-name', 'Инвертор за батерии');
  await page.fill('#f-nameEn', 'Battery inverter');
  await page.selectOption('#f-category', 'storage');
  await page.fill('#f-prefix', 'pcs');
  await submitDialog(page);
  await page.waitForSelector('h1:text-is("Battery inverter")');
  await page.fill('#fd-label', 'Номинална моќност');
  await page.fill('#fd-key', 'ratedKw');
  await page.selectOption('#fd-type', 'number');
  await page.fill('#fd-unit', 'kW');
  await page.check('form[data-submit="addField"] input[name="required"]');
  await page.click('form[data-submit="addField"] button[type="submit"]');
  await page.waitForSelector('td:has-text("ratedKw")');
  await page.click('button[data-action="addModel"]');
  await page.fill('#f-manufacturer', 'Sungrow');
  await page.fill('#f-model', 'SC1000UD');
  await page.fill('#f-sp_warrantyYears', '5');
  await submitDialog(page);
  await page.waitForSelector('#f-sp_ratedKw-err:has-text("required")');
  await page.fill('#f-sp_ratedKw', '1000');
  await submitDialog(page);
  await page.waitForSelector('h1:has-text("Sungrow SC1000UD")');
  assert.ok((await page.textContent('main')).includes('1,000 kW'));
  await go(page, '#/equipment?tab=register', 'table.dt');
  assert.ok((await page.$$eval('#rg-typeId option', (o) => o.map((x) => x.textContent))).includes('Battery inverter'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('unit corrections from the unit page; technicians cannot manage the catalogue', async () => {
  const { page, ctx } = await open();
  await go(page, '#/units/eq_dev_sk01_mtr1');
  await act(page, 'button[data-action="editUnit"]');
  await page.fill('#f-sp_calibrationDue', '2027-06-30');
  await submitDialog(page);
  await toast(page, 'Changes saved');
  assert.ok((await page.textContent('main')).includes('30 Jun 2027'));
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, '#/catalog');
  assert.equal(await page.isVisible('button[data-action="newModel"]'), false);
  await ctx.close();
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const h of ['#/equipment?tab=register', '#/catalog', '#/units/eq_dev_sk01_tr1']) {
    await go(m.page, h);
    assert.ok(await m.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), h);
  }
  await m.ctx.close();
});
