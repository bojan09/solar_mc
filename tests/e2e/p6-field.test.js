import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, navTo } from './helpers.js';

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
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const noOverflow = async (page, where) => assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `overflow at ${where}`);

test('owner changes the permission matrix: a role grant opens the export page for technicians and can be taken back', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/roles`);
  await page.waitForSelector('#rc-technician-exportData');
  assert.equal(await page.isChecked('#rc-technician-exportData'), false, 'least-privilege default');
  assert.equal(await page.isDisabled('#rc-technician-restoreBackup'), true, 'restore cannot be delegated');
  assert.equal(await page.isDisabled('#rc-admin-exportData'), true, 'the Owner row is locked');
  await page.check('#rc-technician-exportData');
  await page.waitForSelector('.toast');
  assert.equal(await ev(page, () => window.__app.settings().roles.technician.caps.includes('exportData')), true);
  await page.click('[data-menu="user"]');
  await page.click('[data-action="signOut"]');
  await signIn(page, 'usr_e1');
  await page.waitForSelector('.sidebar a[href="#/export"]', { state: 'attached' });
  await navTo(page, '#/export');
  await page.waitForSelector('button[data-action="exDownload"]:not([disabled])');
  assert.equal(await page.isDisabled('button[data-action="exPdf"]'), true, 'PDF is a separate permission');
  await page.click('[data-menu="user"]');
  await page.click('[data-action="signOut"]');
  await signIn(page, 'usr_admin');
  await page.goto(`${base}#/roles`);
  await page.waitForSelector('#rc-technician-exportData');
  await page.uncheck('#rc-technician-exportData');
  await page.waitForFunction(() => !window.__app.settings().roles.technician.caps.includes('exportData'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('QR codes are permission-controlled: signed-out scan asks for sign-in, then opens the station', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-GB' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/q/pos_dev_sk01_tr1`);
  await page.waitForSelector('.login');
  assert.equal(await page.locator('h1:has-text("SK01-TR1")').count(), 0, 'nothing is shown before sign-in');
  await signIn(page, 'usr_e1');
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  assert.ok(page.url().includes('#/stations/pos_dev_sk01_tr1'));
  await noOverflow(page, 'station after scan');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technician on a phone: scan a station, report a fault with a photo, see it and the work orders on the station', async () => {
  const { page, ctx, errors } = await open(PHONE, { user: 'usr_e1' });
  await page.goto(`${base}#/q/pos_dev_sk01_tr1`);
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  for (const sel of ['.page-actions a:has-text("Report fault")', '.tabs a:has-text("Maintenance")']) {
    const h = await page.$eval(sel, (e) => e.getBoundingClientRect().height);
    assert.ok(h >= 36, `${sel} tap target ${h}`);
  }
  assert.equal(await page.isVisible('button[data-action="replace"]'), false, 'equipment changes stay with the Owner');
  await page.click('.page-actions a:has-text("Report fault")');
  await page.waitForSelector('#fault-form');
  await page.fill('#fr-title', 'Oil seep at the radiator');
  await page.check('input[name="severity"][value="minor"]');
  await page.selectOption('#fr-cat', 'mechanical');
  await page.fill('#fr-rec', 'Inspect gasket');
  await page.setInputFiles('input[data-change="fPhoto"]', { name: 'seep.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('#fault-form .thumb img');
  await noOverflow(page, 'fault form');
  await page.click('#fault-form button[type="submit"]');
  await page.waitForSelector('.page-head .sub:has-text("FLT-")');
  assert.ok(await page.isVisible('td:has-text("seep.png"), button:has-text("seep.png")'), 'photo attached to the fault');
  const stId = 'pos_dev_sk01_tr1';
  await page.goto(`${base}#/stations/${stId}?tab=maintenance`);
  await page.waitForSelector(':text("Oil seep at the radiator")');
  await noOverflow(page, 'station maintenance');
  // A work order on the station, created by the technician, shows under open work orders and opens.
  const wo = await ev(page, (id) => window.__app.run('wo.create', { positionId: id, title: 'Replace oil gauge', description: 'Gauge reads low', type: 'corrective' }).result.id, stId);
  await page.goto(`${base}#/stations/${stId}?tab=maintenance`);
  await page.waitForSelector('a.mono:has-text("WO-")');
  await page.click(`a[href="#/work-orders/${wo}"]`);
  await page.waitForSelector('.wo-head');
  await noOverflow(page, 'work order from station');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('viewer: read-only everywhere the new modules reach; no way into export, backup or history', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_v1' });
  await page.goto(`${base}#/stations/pos_dev_sk01_tr1`);
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  for (const sel of ['button[data-action="replace"]', 'button[data-action="changeStatus"]', 'a:has-text("Report fault")', 'button[data-action="pdfReport"]']) assert.equal(await page.isVisible(sel), false, sel);
  await page.click('.tabs a:has-text("Associated equipment")');
  await page.waitForSelector('h2:has-text("Inverters")');
  assert.equal(await page.locator('button[data-action="stationDissociate"], button[data-action="stationAssociate"]').count(), 0);
  const doc = await ev(page, () => window.__app.repo.all('documents').find((d) => d.kind === 'single_line' && d.current !== false).id);
  await page.goto(`${base}#/documents/${doc}`);
  await page.waitForSelector('.dv, h1');
  assert.equal(await page.locator('button[data-action="dvEdit"], button[data-action="dvAddRef"], button[data-action="dvRemoveMarker"]').count(), 0);
  for (const hash of ['#/export', '#/backups', '#/history', '#/imports', '#/roles', '#/costs']) {
    await page.goto(`${base}${hash}`);
    await page.waitForSelector('.empty-state[role="alert"]');
  }
  for (const [name, payload] of [['export.record', { format: 'csv', generatedName: 'x.csv' }], ['backup.record', { fileName: 'x.zip', manifest: { schemaVersion: 1 }, verification: { ok: true, checks: [] } }], ['import.fail', { kind: 'units', errors: [] }]]) {
    assert.equal((await ev(page, ([n, p]) => window.__app.run(n, p), [name, payload])).error, 'forbidden', name);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
