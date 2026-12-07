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

test('reliability page: tagged figures with sample sizes, thin samples withheld, filters, CSV', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/reliability`);
  await page.waitForSelector('.kpi.metric');
  const tags = await page.$$eval('.kpi.metric .prov', (els) => els.map((e) => e.textContent.trim()));
  // V5.2: lost production is calculated from recorded stops (it was the work-order estimate, tagged "Entered").
  assert.deepEqual([...new Set(tags)].sort(), ['Calculated', 'Recorded']);
  assert.ok(await page.isVisible('.kpi.metric:has-text("Lost production (period)")'));
  assert.ok(await page.isVisible('h2:has-text("Production loss")'));
  assert.ok((await page.$$eval('.kpi.metric', (els) => els.every((e) => /n = \d+|Not enough data/.test(e.textContent)))));
  // Type table: modules have too few failures for an MTBF and say so.
  await page.waitForSelector('h2:has-text("By equipment type")');
  assert.ok(await page.isVisible('td:has-text("Not enough data")'));
  assert.ok(await page.isVisible('h2:has-text("Repeated failures")'));
  assert.ok(await page.isVisible('.bc-cols b:not(.bc-nil)'));
  // Plant filter changes the failure count and lands in the URL.
  const before = await page.textContent('.kpi.metric:has-text("Failures") .kpi-value');
  const site = await ev(page, () => window.__app.repo.all('positions').find((p) => p.kind === 'site' && p.code === 'BT01').id);
  await page.selectOption('#rf-site', site);
  await page.waitForFunction((s) => location.hash.includes(`site=${s}`), site);
  await page.waitForFunction((b) => document.querySelector('.kpi.metric .kpi-value').textContent.trim() !== b, before);
  const d = page.waitForEvent('download');
  await page.click('button[data-action="relCsv"]');
  const dl = await d;
  assert.match(dl.suggestedFilename(), /^reliability-units-/);
  assert.match(await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'), /asset;model;failures;repeatsWithinDays/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('plant overview: fault distribution and maintenance history; company dashboard additions follow capabilities', async () => {
  const { page, ctx, errors } = await open();
  const site = await ev(page, () => window.__app.repo.all('positions').find((p) => p.kind === 'site' && window.__app.repo.all('faults').some((f) => f.siteId === p.id)).id);
  await page.goto(`${base}#/sites/${site}`);
  await page.waitForSelector('h2:has-text("Fault distribution")');
  assert.ok(await page.isVisible('h2:has-text("Maintenance history")'));
  assert.ok(await page.isVisible('h2:has-text("Maintenance cost")'));
  await page.goto(`${base}#/`);
  await page.waitForSelector('.kpi:has-text("Installed equipment")');
  assert.ok(await page.isVisible('.kpi:has-text("PM completion")'));
  assert.ok(await page.isVisible('.kpi:has-text("Maintenance cost (12 mo)")'));
  await ctx.close();
  const wh = await open({}, { user: 'usr_v1' });
  await wh.page.waitForSelector('.kpi:has-text("Installed equipment")');
  assert.equal(await wh.page.isVisible('.kpi:has-text("Maintenance cost (12 mo)")'), false);
  assert.deepEqual([...errors, ...wh.errors], []);
  await wh.ctx.close();
});

test('Macedonian phone: reliability and plant cards fit the screen', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: 'mk' });
  await page.goto(`${base}#/reliability`);
  await page.waitForSelector('h1:has-text("Доверливост на опремата")');
  await page.waitForSelector('.kpi.metric');
  assert.equal(await ev(page, () => document.documentElement.scrollWidth > window.innerWidth), false);
  const site = await ev(page, () => window.__app.repo.all('positions').find((p) => p.kind === 'site').id);
  await page.goto(`${base}#/sites/${site}`);
  await page.waitForSelector('h2:has-text("Историја на одржување")');
  assert.equal(await ev(page, () => document.documentElement.scrollWidth > window.innerWidth), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});
