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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', acceptDownloads: true, ...opts });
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
const titles = (page) => page.locator('.kb-list li a strong').allTextContents();

test('Technician: sees their manual only, searches, reads, follows a related link, downloads a PDF', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.click('.nav-group a[href="#/kb"], .sidebar a[href="#/kb"]');
  await page.waitForSelector('h1:has-text("Help and manuals")');
  const all = await titles(page);
  assert.ok(all.includes('Reporting a fault') && all.includes('Updating and completing a work order'));
  assert.ok(!all.some((x) => /Backups and restore|Employees and permissions|Viewer manual/.test(x)), 'no Owner or Viewer content');
  await page.fill('#kb-q', 'complete');
  await page.press('#kb-q', 'Enter');
  await page.waitForSelector('.kb-list li');
  assert.ok((await titles(page)).includes('Updating and completing a work order'));
  await page.click('.kb-list a:has-text("Updating and completing")');
  await page.waitForSelector('article.kb-article h1');
  assert.ok(await page.isVisible('.kb-body ol'));
  await page.click('.kb-related a:has-text("Comments, photos")');
  await page.waitForSelector('h1:has-text("Comments, photos and attachments")');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="kbPdfArticle"]')]);
  assert.match(dl.suggestedFilename(), /\.pdf$/);
  // Owner-only article is not reachable by address either
  await page.goto(`${base}#/kb/kba_man_owner-backup`);
  await page.waitForSelector('.empty-state, [role="alert"]');
  assert.equal(await page.locator('article.kb-article').count(), 0);
  // Technician has no documentation management
  await page.goto(`${base}#/knowledge`);
  assert.equal(await page.locator('h1:has-text("Documentation management")').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Viewer in Macedonian on a phone: own manual, whole-manual PDF', async () => {
  const { page, ctx, errors } = await open(PHONE, { user: 'usr_v1', lang: 'mk' });
  await page.goto(`${base}#/kb`);
  await page.waitForSelector('h1:has-text("Помош и прирачници")');
  const all = await titles(page);
  assert.ok(all.includes('Прирачник за набљудувач'));
  assert.ok(!all.includes('Ажурирање и завршување на налог'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="kbPdfManual"]')]);
  assert.match(dl.suggestedFilename(), /\.pdf$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Owner: reads the Owner manual; every article in both languages opens without error', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_admin' });
  await page.goto(`${base}#/kb`);
  await page.waitForSelector('h1:has-text("Help and manuals")');
  const hrefs = await page.locator('.kb-list a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  assert.ok(hrefs.length >= 30);
  assert.ok((await titles(page)).includes('Backups and restore'));
  for (const lang of ['en', 'mk']) {
    await page.evaluate((l) => { localStorage.setItem('solar-om.prefs', JSON.stringify({ lang: l })); }, lang);
    await page.reload();
    await page.waitForSelector('.userbtn');
    for (const h of hrefs.slice(0, 40)) {
      await page.goto(`${base}${h}`);
      await page.waitForSelector('article.kb-article h1');
      assert.ok((await page.textContent('article.kb-article h1')).length > 3);
      assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Help Center: quick-answer accordions, troubleshooting, highlighted search', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.goto(`${base}#/kb`);
  await page.waitForSelector('.kb-start');
  await page.click('.kb-tile:has-text("FAQ")');
  await page.waitForSelector('details.kb-qa');
  assert.equal(await page.locator('details.kb-qa').count() >= 4, true);
  await page.click('details.kb-qa summary >> nth=0');
  assert.ok(await page.isVisible('details.kb-qa[open] .kb-body'));
  await page.fill('#kb-q', 'attachment');
  await page.press('#kb-q', 'Enter');
  await page.waitForSelector('details.kb-qa summary mark');
  assert.ok((await page.locator('details.kb-qa').count()) >= 1);
  await page.goto(`${base}#/kb?kind=troubleshooting`);
  await page.waitForSelector('details.kb-qa');
  assert.ok((await page.locator('details.kb-qa summary').allTextContents()).some((x) => /PIN/.test(x)));
  await page.goto(`${base}#/kb?q=fault`);
  await page.waitForSelector('.kb-list mark');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Contextual help: button on screens and "Help for this page" in the Help menu follow the role', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.goto(`${base}#/work-orders`);
  await page.waitForSelector('#main .ctx-help');
  await page.click('[data-menu="help"]');
  assert.ok(await page.isVisible('#help-context a:has-text("Reading work orders")'));
  await page.click('#help-context a:has-text("Reading work orders")');
  await page.waitForSelector('article.kb-article h1:has-text("Reading work orders")');
  assert.equal(await page.locator('.ctx-help').count(), 0, 'no help button on help pages');
  await page.goto(`${base}#/backups`);
  await page.waitForSelector('#main');
  assert.equal(await page.locator('#main .ctx-help').count(), 0, 'technician has no Owner help (and no access)');
  await ctx.close();
  const o = await open({}, { user: 'usr_admin' });
  await o.page.goto(`${base}#/backups`);
  await o.page.waitForSelector('#main .ctx-help');
  assert.match(await o.page.getAttribute('#main .ctx-help', 'href'), /kba_man_owner-backup/);
  assert.deepEqual([...errors, ...o.errors], []);
  await o.ctx.close();
});
