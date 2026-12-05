import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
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

test('Owner writes, translates, adds an image, publishes, edits to a new version, unpublishes; others read only published', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/knowledge`);
  await page.waitForSelector('h1:has-text("Documentation management")');
  await page.click('a:has-text("New article")');
  await page.waitForSelector('#kb-form');
  await page.selectOption('#kb-cat', 'kbc_work');
  await page.fill('#kb-mk-title', 'Како да пријавите дефект');
  await page.fill('#kb-mk-body', '## Чекори\n\n1. Отворете **Дефекти**.\n2. Притиснете „Нов“.');
  await page.fill('#kb-en-title', 'How to report a fault');
  await page.fill('#kb-en-body', '## Steps\n\n1. Open **Faults**.');
  await page.fill('#kb-tags', 'fault, quick');
  await page.click('button[data-then="save"]');
  await page.waitForSelector('h1:has-text("Edit article")');
  await page.setInputFiles('#kb-img-file', { name: 'shot.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('.kb-imgs li');
  await page.focus('#kb-en-body');
  await page.click('[data-action="kbInsert"]');
  assert.match(await page.inputValue('#kb-en-body'), /!\[shot\.png\]\(img:kbi_/);
  await page.click('button[data-then="publish"]');
  await page.waitForSelector('.badge:has-text("Published")');
  await page.waitForSelector('tr[data-rev="1"]');
  const id = page.url().split('/knowledge/')[1].split('?')[0];

  // Technician and viewer read the published version; cannot manage.
  await switchUser(page, 'usr_e1', 'Марија');
  await page.goto(`${base}#/kb/${id}`);
  await page.waitForSelector('article.kb-article h1:has-text("How to report a fault")');
  assert.equal(await page.locator('.kb-body img.kb-img').count(), 1);
  assert.equal(await page.locator('.kb-mgr').count(), 0, 'no management bar for staff');
  await page.goto(`${base}#/knowledge`);
  await page.waitForSelector('[role="alert"], .empty-state');
  assert.equal(await page.locator('h1:has-text("Documentation management")').count(), 0);
  assert.equal(await page.locator('.nav-group a:has-text("Documentation")').count(), 0);

  // New version stays a draft; staff still see v1.
  await switchUser(page, 'usr_admin', 'Александар');
  await page.goto(`${base}#/knowledge/${id}`);
  await page.fill('#kb-en-title', 'How to report a fault (updated)');
  await page.click('button[data-then="save"]');
  await page.waitForSelector('.badge:has-text("draft v2")');
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/kb/${id}`);
  await page.waitForSelector('article.kb-article h1');
  assert.equal(await page.textContent('article.kb-article h1'), 'How to report a fault');

  // Unpublish hides it from staff.
  await switchUser(page, 'usr_admin', 'Александар');
  await page.goto(`${base}#/knowledge/${id}`);
  await page.click('[data-action="kbUnpublish"]');
  await page.waitForSelector('[data-action="kbRepublish"]');
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/kb/${id}`);
  await page.waitForSelector('.empty-state, [role="alert"]');
  assert.equal(await page.locator('article.kb-article').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('editor works on a phone in Macedonian', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: 'mk' });
  await page.goto(`${base}#/knowledge/new`);
  await page.waitForSelector('#kb-form');
  assert.ok(await page.isVisible('#kb-mk-title') && await page.isVisible('#kb-en-title'));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert.equal(overflow, false, 'no horizontal page scroll');
  await page.fill('#kb-mk-title', 'Тест');
  await page.fill('#kb-mk-body', 'Текст');
  await page.click('button[data-then="save"]');
  await page.waitForSelector('h1:has-text("Уреди напис")');
  assert.deepEqual(errors, []);
  await ctx.close();
});
