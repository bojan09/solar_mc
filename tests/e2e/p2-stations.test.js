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
const submit = (page) => page.click('dialog[open] button[type="submit"]');
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);

test('owner: list, filters, profile tabs, associated inverter opens its profile', async () => {
  const { page, ctx, errors } = await open();
  await page.click('.sidebar a[href="#/stations"]');
  await page.waitForSelector('h1:has-text("Transformer stations")');
  await page.waitForSelector('table.dt tbody tr');
  assert.equal(await page.locator('table.dt tbody tr').count(), 5, 'one transformer station per plant');
  await page.selectOption('#stf-site', await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id));
  await page.waitForFunction(() => location.hash.includes('site='));
  assert.equal(await page.locator('table.dt tbody tr').count(), 1);
  await page.click('table.dt a:has-text("SK01-TR1")');
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  assert.ok(await page.isVisible('dt:has-text("Station name")'));
  assert.ok(await page.isVisible('dt:has-text("Asset ID") + dd a.mono'));
  await page.click('.tabs a:has-text("Associated equipment")');
  await page.waitForSelector('h2:has-text("Inverters")');
  const rows = await page.locator('main table.dt tbody tr').count();
  assert.ok(rows >= 5, `inverters listed (${rows})`);
  await page.click('main table.dt tbody tr:first-child a.mono');
  await page.waitForFunction(() => /INV/.test(document.querySelector('h1.mono')?.textContent || ''));
  assert.match(await page.textContent('h1'), /^SK01-.*INV/);
  await page.goBack();
  for (const tab of ['Maintenance', 'Documentation', 'History', 'QR code']) {
    await page.click(`.tabs a:has-text("${tab}")`);
    await page.waitForSelector(`.tabs a[aria-current="page"]:has-text("${tab}")`);
  }
  await page.waitForSelector('.qr-panel svg, .qr-panel img');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('QR landing and old position links open the station profile', async () => {
  const { page, ctx, errors } = await open();
  const id = await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'BT01-TR1').id);
  await page.goto(`${base}#/q/${id}`);
  await page.waitForSelector('h1:has-text("BT01-TR1")');
  assert.ok(page.url().includes(`#/stations/${id}`));
  await page.goto(`${base}#/positions/${id}`);
  await page.waitForFunction((i) => location.hash.startsWith(`#/stations/${i}`), id);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('owner registers a station, then moves inverters to it', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/stations`);
  await page.click('button[data-action="newStation"]');
  const sk = await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id);
  await page.selectOption('#f-parentId', sk);
  await page.fill('#f-name', 'Станица 2');
  await page.selectOption('#f-modelId', 'mdl_trf_10');
  await page.fill('#f-serial', 'E2E-TRF-0001');
  await submit(page);
  await toast(page, 'Station registered');
  await page.waitForSelector('h1:has-text("SK01-TR2")');
  const stationId = page.url().split('/stations/')[1].split('?')[0];
  // Release one inverter from TR1, then link it to the new station through the dialog.
  const inv = await ev(page, () => { const r = window.__app.repo; const p = r.all('positions').find((x) => x.kind === 'inverter' && x.code.startsWith('SK01')); return { id: p.id, code: p.code }; });
  await ev(page, (i) => { const r = window.__app.repo; const c = r.all('connections').find((x) => x.fromId === i && !x.to && x.kind === 'ac'); return window.__app.run('connection.end', { connectionId: c.id, reason: 'e2e' }); }, inv.id);
  await page.click('.tabs a:has-text("Associated equipment")');
  await page.click('button[data-action="stationAssociate"]');
  await page.selectOption('#f-pick', inv.id);
  await page.fill('#f-reason', 'Feeds the new station');
  await submit(page);
  await toast(page, 'inverter(s) linked');
  await page.waitForSelector(`main table.dt a.mono:has-text("${inv.code}")`);
  assert.equal(await ev(page, (s) => window.__app.repo.all('connections').filter((c) => c.toId === s && !c.to).length, stationId), 1);
  // End the link from the table.
  await page.click(`main tr:has-text("${inv.code}") button[data-action="stationDissociate"]`);
  await page.fill('#f-reason', 'Back to TR1');
  await submit(page);
  await toast(page, 'Link ended');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technician sees stations read-mostly; viewer is read-only', async () => {
  const t = await open({}, { user: 'usr_e1' });
  await t.page.goto(`${base}#/stations`);
  await t.page.waitForSelector('table.dt');
  assert.equal(await t.page.isVisible('button[data-action="newStation"]'), false, 'registering equipment is Owner-only');
  assert.ok(await t.page.isVisible('.sidebar a[href="#/stations"]'));
  await t.page.click('table.dt a:has-text("SK01-TR1")');
  await t.page.waitForSelector('h1:has-text("SK01-TR1")');
  assert.equal(await t.page.isVisible('button[data-action="replace"]'), false);
  assert.ok(await t.page.isVisible('a:has-text("Report fault")'));
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
  const v = await open({}, { user: 'usr_v1' });
  await v.page.goto(`${base}#/stations`);
  await v.page.waitForSelector('table.dt');
  assert.equal(await v.page.isVisible('button[data-action="newStation"]'), false);
  await v.page.click('table.dt a:has-text("SK01-TR1")');
  await v.page.waitForSelector('h1:has-text("SK01-TR1")');
  for (const sel of ['button[data-action="replace"]', 'button[data-action="changeStatus"]', 'button[data-action="edit"]', 'a:has-text("Report fault")']) assert.equal(await v.page.isVisible(sel), false, `viewer has no ${sel}`);
  await v.ctx.close();
});

test('Macedonian phone: list and profile fit the screen', async () => {
  const { page, ctx, errors } = await open(PHONE, { lang: 'mk' });
  const id = await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01-TR1').id);
  for (const hash of ['#/stations', `#/stations/${id}`, `#/stations/${id}?tab=equipment`, `#/stations/${id}?tab=maintenance`]) {
    await page.goto(`${base}${hash}`);
    await page.waitForSelector('h1');
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `overflow ${overflow} at ${hash}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
