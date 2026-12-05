import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser, navTo, act } from './helpers.js';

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
  // Block external fonts: tests must not depend on the network, and the app must work without them.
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
const kpi = (page, label) => page.locator('.kpi', { has: page.locator('.kpi-label', { hasText: new RegExp(`^${label}$`) }) }).first().locator('.kpi-value');

test('dashboard shows counts derived from records, no console errors', async () => {
  const { page, ctx, errors } = await open();
  assert.equal((await kpi(page, 'Inverters').textContent()).trim(), '94');
  assert.equal((await kpi(page, 'Sites').textContent()).trim(), '5');
  assert.equal((await kpi(page, 'Modules').textContent()).trim(), '4,400');
  const statusTotal = (await Promise.all(['Operational', 'Warning', 'In maintenance', 'Faulty', 'Out of service']
    .map(async (l) => Number((await page.locator('section[aria-label="Inverter status"] .kpi', { hasText: l }).locator('.kpi-value').textContent()).replace(/,/g, '')))))
    .reduce((a, b) => a + b, 0);
  assert.equal(statusTotal, 94);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('drill down to an inverter, change status, see it audited and persisted', async () => {
  const { page, ctx, errors } = await open();
  await navTo(page, '#/sites');
  await page.click('a.mono:text-is("SK01")');
  await act(page, '.tabs a:text-is("Blocks")');
  await page.click('a.mono:text-is("SK01-A")');
  await page.click('a.mono:text-is("SK01-A-INV01")');
  await page.click('button:has-text("Change status")');
  await page.selectOption('#f-status', { index: 1 });
  const chosen = await page.$eval('#f-status', (s) => s.options[s.selectedIndex].text);
  await page.fill('#f-reason', 'E2E check: fan noise');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Status updated")');
  assert.ok((await page.textContent('.page-head .sub')).includes(chosen));
  await act(page, '.tabs a:text-is("History")');
  assert.ok((await page.textContent('.timeline')).includes('E2E check: fan noise'));
  await page.reload();
  await page.waitForSelector('.page-head');
  assert.ok((await page.textContent('.page-head .sub')).includes(chosen));
  await page.goto(`${base}#/activity`);
  await page.waitForSelector('table.dt');
  assert.ok((await page.textContent('table.dt')).includes('SK01-A-INV01'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('required fields are validated in the dialog', async () => {
  const { page, ctx } = await open();
  await page.goto(`${base}#/equipment`);
  await page.click('table.dt tbody tr:first-child a.mono >> nth=0');
  await page.click('button:has-text("Change status")');
  await page.click('dialog button[type="submit"]');
  assert.equal(await page.textContent('#f-status-err'), 'This field is required.');
  await page.click('dialog [data-dlg="cancel"]');
  await ctx.close();
});

test('language and theme switching', async () => {
  const { page, ctx } = await open();
  await page.click('[data-menu="prefs"]');
  await page.click('[data-lang="mk"]');
  await page.waitForSelector('h1:text-is("Контролна табла")');
  assert.equal(await page.getAttribute('html', 'lang'), 'mk');
  await page.click('[data-menu="prefs"]');
  await page.click('[data-theme="dark"]');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await page.reload();
  await page.waitForSelector('h1:text-is("Контролна табла")');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await ctx.close();
});

test('equipment filters and module list pagination', async () => {
  const { page, ctx } = await open();
  await page.goto(`${base}#/equipment?type=module`);
  await page.waitForSelector('[data-role="range"]');
  assert.match(await page.textContent('[data-role="range"]'), /of 4,400/);
  await page.goto(`${base}#/equipment?type=inverter&status=attention`);
  await page.waitForSelector('[data-role="range"]');
  const rows = await page.$$eval('table.dt tbody tr .badge', (els) => els.map((e) => e.textContent.trim()));
  assert.ok(rows.length > 0 && rows.every((t) => t !== 'Operational'));
  await ctx.close();
});

test('mobile: bottom nav visible, drawer opens, no horizontal scroll', async () => {
  const { page, ctx } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  assert.ok(await page.isVisible('.bottomnav'));
  assert.ok(!(await page.isVisible('.sidebar .nav-item')));
  await page.click('.bottomnav button');
  await page.waitForSelector('.app[data-nav-open="true"]');
  await navTo(page, '#/equipment');
  await page.waitForSelector('h1:text-is("Equipment")');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `horizontal overflow ${overflow}px`);
  await ctx.close();
});

test('switching user and resetting demo data (reset is admin-only)', async () => {
  const { page, ctx } = await open();
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await page.click('[data-menu="user"]');
  assert.equal(await page.isVisible('[data-action="resetData"]'), false);
  await page.keyboard.press('Escape');
  await switchUser(page, 'usr_admin', 'Александар Петровски');
  await page.click('[data-menu="user"]');
  await page.click('[data-action="resetData"]');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Demo data restored")');
  assert.equal((await kpi(page, 'Inverters').textContent()).trim(), '94');
  await ctx.close();
});
