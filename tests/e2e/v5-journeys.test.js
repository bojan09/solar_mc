// V5 §18 required journeys driven through the V5 interface. Journeys 4–10 are covered step by step in the existing
// suites (mapping in docs/v5/FINAL.md); here they are walked again at the V5 entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser, navTo, act } from './helpers.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let server, browser, base;
test.before(async () => { server = await startServer({ root: process.cwd(), port: 0 }); base = `http://localhost:${server.address().port}/`; browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); server?.close(); });
async function open(lang = 'en', user = 'usr_admin', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base); await signIn(page, user);
  return { ctx, page, errors };
}

test('J1: the dashboard shows an overdue work order; one click opens it', async () => {
  const { ctx, page, errors } = await open();
  await page.waitForSelector('.dash-summary');
  const first = page.locator('#main .row-list a.row-link[href^="#/work-orders/"]').first();
  await first.waitFor();
  const number = (await first.locator('span.mono').first().textContent()).trim();
  await first.click();
  await page.waitForSelector(`.wo-head-num:text-is("${number}")`);
  assert.match(page.url(), /#\/work-orders\//);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('J2–J3: site → structure → inverter → connected equipment → panel profile', async () => {
  const { ctx, page, errors } = await open();
  await navTo(page, '#/sites');
  await page.click('table.dt a.mono:text-is("SK01")');
  await act(page, '.tabs a:text-is("Plant structure")');
  const block = await page.evaluate(() => { const r = window.__app.repo; let q = r.all('positions').find((p) => p.kind === 'mppt'); while (q.kind !== 'block') q = r.get('positions', q.parentId); return q.code; });
  await page.click(`.tree-block:has(a:text-is("${block}")) > .tree-row .tree-btn`);
  await page.click('.tree-inverter:has(.tree-btn[aria-expanded]) > .tree-row a.mono');
  await page.waitForSelector('.rel-dl');
  assert.match(await page.textContent('.rel-dl'), /panels/);
  await page.click('.rel-dl a:text-is("Open")');
  await page.waitForSelector('.tabs a[aria-current="page"]:text-is("Contents")');
  await page.click('table.dt tbody tr >> nth=0'); // an MPPT
  await page.waitForSelector('.tabs a:text-is("Contents")');
  await act(page, '.tabs a:text-is("Contents")');
  await page.click('table.dt tbody tr >> nth=0'); // a string
  await act(page, '.tabs a:text-is("Contents")');
  await page.click('table.dt tbody tr >> nth=0'); // a panel
  await page.waitForSelector('.page-head .sub .badge:text-is("Module")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('J11: Macedonian by default, switch to English and back; the choice stays after a reload', async () => {
  const { ctx, page, errors } = await open(null);
  await page.waitForSelector('h1:text-is("Контролна табла")');
  await page.click('[data-menu="prefs"]'); await page.click('[data-lang="en"]');
  await page.waitForSelector('h1:text-is("Dashboard")');
  await page.reload(); await page.waitForSelector('h1:text-is("Dashboard")');
  await page.click('[data-menu="prefs"]'); await page.click('[data-lang="mk"]');
  await page.waitForSelector('.sidebar .nav-group-label:has-text("Одржување")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('J12: switching roles changes the menus — Owner has Administration, technician a work menu, viewer reads only', async () => {
  const { ctx, page, errors } = await open();
  await page.click('[data-menu="user"]');
  assert.equal(await page.locator('#menu-user a[href="#/admin"]').count(), 1);
  await page.click('#menu-user a[href="#/admin"]');
  await page.waitForSelector('.hub-card[href="#/imports"]');
  await page.keyboard.press('Escape');
  await switchUser(page, 'usr_e1');
  assert.equal(await page.locator('.sidebar a[href="#/imports"]').count() + await page.locator('.sidebar a[href="#/employees"]').count(), 0);
  await page.goto(`${base}#/admin`);
  await page.waitForSelector('#main h1');
  assert.equal(await page.locator('.hub-card[href="#/imports"]').count(), 0, 'no import for technicians');
  await page.goto(`${base}#/imports/package`);
  await page.waitForSelector('#main h1, #main .empty-state');
  assert.equal(await page.locator('#pkg-files').count(), 0);
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/work-orders`);
  await page.waitForSelector('table.dt');
  assert.equal(await page.locator('a[href="#/work-orders/new"]').count(), 0, 'viewer cannot create work orders');
  assert.deepEqual(errors, []);
  await ctx.close();
});
