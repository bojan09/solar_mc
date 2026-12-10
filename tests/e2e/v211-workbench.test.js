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
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('technician on a phone: My work home, current job, stop timer → labour, photo, restart timer; field menu', async () => {
  const { page, ctx, errors } = await open(PHONE, { user: 'usr_e1' });
  await page.waitForSelector('h1:has-text("Hello, Марија")');
  await page.waitForSelector('.job-current .job-card');
  const wo = await ev(page, () => window.__app.repo.all('workOrders').find((w) => w.timers?.usr_e1).id);
  const labour = () => ev(page, (id) => window.__app.repo.where('costLines', (c) => c.workOrderId === id && c.kind === 'labour').reduce((h, c) => h + c.hours, 0), wo);
  const h0 = await labour();
  await page.click('.job-card button[data-action="timerStop"]');
  await page.waitForSelector('dialog[open] #f-hours');
  await page.fill('#f-hours', '1.5');
  await submitDialog(page);
  await toast(page, '1.5 h logged');
  assert.equal(await labour(), h0 + 1.5);
  await page.waitForSelector('.job-card button[data-action="timerStart"]');
  await page.setInputFiles('.job-card input[data-change="photo"]', { name: 'fan.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForFunction((id) => window.__app.repo.all('documents').some((d) => d.name === 'fan.png'), wo);
  await page.click('.job-card button[data-action="timerStart"]');
  await toast(page, 'Timer started');
  assert.ok(await ev(page, (id) => !!window.__app.repo.get('workOrders', id).timers.usr_e1, wo));
  // Bottom nav and the simplified menu.
  assert.ok(await page.isVisible('.bottomnav a[href="#/my"]'));
  await page.click('.menu-btn');
  const items = await page.$$eval('.sidebar .nav-item span', (els) => els.map((e) => e.textContent).filter((x) => !/^\d+$/.test(x)));
  assert.deepEqual(items, ['My work', 'Plants', 'Plant structure', 'Documents', 'Contacts', 'Equipment', 'Transformer stations', 'Inverters', 'Solar panels', 'Scan QR', 'Work Orders', 'Faults', 'Report fault', 'Inspections']);
  await page.click('.scrim');
  // WO page: equipment strip and sticky next step.
  await page.goto(`${base}#/work-orders/${wo}`);
  await page.waitForSelector('.wo-sticky');
  assert.ok(await page.isVisible('.wo-sticky button[data-action="complete"]'));
  assert.ok(await page.isVisible('.wo-sticky button[data-action="timerStop"]'));
  assert.ok(await page.isVisible('.wo-eq-strip'));
  const overflow = await ev(page, () => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('scanning a unit with my open WO opens the WO; others open the unit', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  const r = await ev(page, () => { const repo = window.__app.repo; const w = repo.all('workOrders').find((x) => x.timers?.usr_e1); return { id: w.id, code: repo.get('equipment', w.equipmentId).assetCode }; });
  await page.goto(`${base}#/scan`);
  await page.waitForSelector('#scan-code');
  await page.fill('#scan-code', r.code);
  await page.click('form[data-submit="manual"] button[type="submit"]');
  await page.waitForFunction((id) => location.hash === `#/work-orders/${id}`, r.id);
  await toast(page, 'Opened your work order');
  // QR landing route too.
  await page.goto(`${base}#/q/${r.code}`);
  await page.waitForFunction((id) => location.hash === `#/work-orders/${id}`, r.id);
  // Another technician lands on the unit page.
  await ctx.close();
  const o = await open({}, { user: 'usr_e2' });
  await o.page.goto(`${base}#/q/${r.code}`);
  await o.page.waitForFunction(() => location.hash.startsWith('#/units/'));
  assert.deepEqual([...errors, ...o.errors], []);
  await o.ctx.close();
});

test('admin: dashboard stays, My work in the menu, field mode toggled on the Roles page (Macedonian)', async () => {
  const { page, ctx, errors } = await open({}, { lang: 'mk' });
  await page.waitForSelector('.attn-card');
  assert.equal(await page.locator('.sidebar a[href="#/my"]').count(), 1, 'My work is in the Maintenance area');
  assert.equal(await page.locator('.sidebar a[href="#/faults/new"]').count(), 0, 'field-only entry hidden');
  await page.goto(`${base}#/roles`);
  await page.waitForSelector('#rf-technician');
  assert.equal(await page.isChecked('#rf-technician'), true);
  assert.equal(await page.isDisabled('#rf-admin'), true);
  await page.check('#rf-viewer');
  await toast(page, 'Дозволата е ажурирана');
  const on = await ev(page, () => window.__app.repo.all('orgs')[0].settings.roles.viewer.field);
  assert.equal(on, true);
  assert.deepEqual(errors, []);
  await ctx.close();
});
