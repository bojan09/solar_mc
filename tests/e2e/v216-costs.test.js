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

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
async function open(opts = {}, { lang = 'en', user = 'usr_admin' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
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
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const kpi = async (page, label) => (await page.textContent(`.cost-tile:has(.kpi-label:has-text("${label}")) .kpi-value`)).replace(/\s+/g, ' ').trim();

test('admin: report, filters in the URL, drill-down, exports', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/costs`);
  await page.waitForSelector('.cost-cards .cost-tile');
  await page.waitForSelector('.bc-cols b');
  const total = await kpi(page, 'Net cost');
  const expected = await ev(page, () => { const r = window.__app.repo; return r.all('costLines').filter((c) => c.workOrderId && c.kind !== 'purchase').length; });
  assert.ok(expected > 0);
  // Plant filter narrows the total and lands in the URL.
  const site = await ev(page, () => window.__app.repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01').id);
  await page.selectOption('#cf-site', site);
  await page.waitForFunction((s) => location.hash.includes(`site=${s}`), site);
  await page.waitForFunction((t) => document.querySelector('[data-cost=net] .kpi-value').textContent.replace(/\s+/g, ' ').trim() !== t, total);
  const narrowed = await kpi(page, 'Net cost');
  assert.notEqual(narrowed, total);
  // Type + status combine.
  await page.selectOption('#cf-type', 'preventive');
  await page.waitForFunction(() => location.hash.includes('type=preventive'));
  await page.selectOption('#cf-range', 'all');
  await page.waitForFunction(() => location.hash.includes('range=all'));
  await page.waitForSelector('.cost-tabs');
  // Breakdown tab and drill-down.
  await page.goto(`${base}#/costs?by=tech`);
  await page.waitForSelector('.cost-tabs a[aria-current="page"]:has-text("Technician")');
  assert.ok(await page.isVisible('h2:has-text("Labour by person")'));
  await page.click('table.dt button[data-action="costDrill"] >> nth=0');
  await page.waitForFunction(() => location.hash.includes('tech='));
  // CSV exports.
  const d1 = page.waitForEvent('download');
  await page.click('button[data-action="costCsv"][data-mode="lines"]');
  const dl = await d1;
  assert.match(dl.suggestedFilename(), /^maintenance-cost-lines-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = (await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'));
  assert.match(text, /date;workOrder;status;type;plant;block;asset;assignee;kind;hours;amount;note/);
  const d2 = page.waitForEvent('download');
  await page.click('button[data-action="costCsv"][data-mode="group"]');
  assert.match((await d2).suggestedFilename(), /^maintenance-cost-by-tech-/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('unit and plant pages show the cost card with a link to the filtered report', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_admin' });
  const unit = await ev(page, () => { const r = window.__app.repo; const w = r.all('workOrders').find((x) => x.equipmentId && r.where('costLines', (c) => c.workOrderId === x.id).length); return { id: w.equipmentId, code: r.get('equipment', w.equipmentId).assetCode }; });
  await page.goto(`${base}#/units/${unit.id}`);
  await page.waitForSelector('.card:has(h2:has-text("Maintenance cost"))');
  await page.click('.card:has(h2:has-text("Maintenance cost")) a:has-text("Open report")');
  await page.waitForFunction((c) => location.hash.includes(`eq=${c}`), unit.code);
  await page.waitForSelector('.cost-cards');
  assert.equal(await page.inputValue('#cf-eq'), unit.code);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technician has no access to costs and no menu entry or cards', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.goto(`${base}#/costs`);
  await page.waitForSelector('#main .empty-state, #main [role="alert"], #main h1');
  assert.equal(await page.isVisible('.cost-cards'), false);
  assert.equal(await page.locator('.sidebar a[href="#/costs"]').count(), 0);
  const unit = await ev(page, () => window.__app.repo.all('equipment')[0].id);
  await page.goto(`${base}#/units/${unit}`);
  await page.waitForSelector('#main h1');
  assert.equal(await page.isVisible('.card:has(h2:has-text("Maintenance cost"))'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Macedonian phone: report fits the screen', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: 'mk' });
  await page.goto(`${base}#/costs`);
  await page.waitForSelector('.cost-cards .cost-tile');
  await page.waitForSelector('h1:has-text("Трошоци за одржување")');
  assert.equal(await ev(page, () => document.documentElement.scrollWidth > window.innerWidth), false);
  await page.goto(`${base}#/costs?by=equipment`);
  await page.waitForSelector('.cost-tabs');
  assert.equal(await ev(page, () => document.documentElement.scrollWidth > window.innerWidth), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});
