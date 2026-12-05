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

test('Feedback and support: technician rates an article, asks the Owner from it, Owner is notified, answers; technician sees the answer', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.goto(`${base}#/kb/kba_man_wo-update`);
  await page.waitForSelector('.kb-feedback');
  await page.click('[data-action="kbFeedback"][data-helpful="0"]');
  await page.fill('#f-comment', 'The permit to work is not explained enough');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('.kb-feedback [aria-pressed="true"]');
  assert.match(await page.textContent('.kb-feedback'), /Thank you/);
  await page.click('.kb-feedback a:has-text("Ask the Owner")');
  await page.waitForSelector('#sup-form');
  assert.match(await page.inputValue('#sup-subject'), /Updating and completing a work order/);
  await page.fill('#sup-msg', 'I cannot start the work order, the Start button is not available.');
  await page.selectOption('#sup-cat', 'problem');
  await page.click('#sup-form button[type="submit"]');
  await page.waitForSelector('.sup-thread');
  const number = (await page.textContent('.page-head .mono')).trim();
  assert.match(number, /^SUP-\d{6}$/);
  // the Owner is notified, sees the request waiting, and the feedback
  await switchUser(page, 'usr_admin', 'Александар');
  await page.click('.bell-btn');
  assert.ok(await page.isVisible('#menu-notif :text("New support request")'));
  await page.goto(`${base}#/support`);
  await page.waitForSelector(`a:has-text("${number}")`);
  assert.ok(await page.isVisible('tr:has-text("Waiting for the Owner")'));
  await page.click(`a.mono:has-text("${number}")`);
  await page.fill('#sup-reply', 'Fill in every item of the permit to work first; then Start work appears.');
  await page.click('form[data-submit="supReply"] button[type="submit"]');
  await page.waitForSelector('.sup-msg.is-owner');
  assert.match(await page.textContent('.page-head .sub'), /In progress/);
  await page.goto(`${base}#/knowledge`);
  await page.waitForSelector('table.dt');
  assert.ok(await page.isVisible('tr:has-text("Updating and completing a work order") td:has-text("0 / 1")'));
  await page.goto(`${base}#/knowledge/kba_man_wo-update`);
  await page.waitForSelector('[data-fb="no"]');
  assert.match(await page.textContent('[data-fb="no"]'), /permit to work is not explained/);
  // the technician sees the answer
  await switchUser(page, 'usr_e1', 'Марија');
  await page.goto(`${base}#/support`);
  await page.click(`a.mono:has-text("${number}")`);
  await page.waitForSelector('.sup-msg.is-owner:has-text("permit to work first")');
  assert.equal(await page.locator('[data-action="supStatus"][data-status="resolved"]').count(), 0, 'only the Owner resolves');
  // another person cannot open it by address
  const id = (await page.evaluate((n) => window.__app.live.repo.all('supportRequests').find((r) => r.number === n).id, number));
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/support/${id}`);
  await page.waitForSelector('.empty-state, [role="alert"]');
  assert.equal(await page.locator('.sup-thread').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('News: Owner publishes; the audience sees an unread count, reads it, the count clears; others do not see it; phone in Macedonian', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_admin' });
  await page.goto(`${base}#/news?tab=manage`);
  await page.waitForSelector('#news-form');
  await page.fill('#n-t-mk', 'Одржување вечерва');
  await page.fill('#n-b-mk', 'Системот е недостапен од 22:00.');
  await page.fill('#n-t-en', 'Maintenance tonight');
  await page.fill('#n-b-en', 'The system is unavailable from 22:00.');
  await page.uncheck('#news-form input[value="viewer"]');
  await page.click('#news-form button[type="submit"]');
  await page.waitForSelector('tr[data-ann]:has-text("Maintenance tonight")');
  await switchUser(page, 'usr_e1', 'Марија');
  await page.waitForSelector('#news-dot:not([hidden])');
  assert.equal(await page.textContent('#news-dot'), '4');
  await page.goto(`${base}#/news`);
  await page.waitForSelector('.news-item.is-unread');
  assert.equal(await page.locator('.news-item.is-unread').count(), 4);
  assert.ok(await page.isVisible('.news-item:has-text("Maintenance tonight")'));
  await page.waitForSelector('#news-dot[hidden]', { state: 'attached', timeout: 8000 });
  assert.equal(await page.locator('.news-item.is-unread').count(), 0, 'read after viewing');
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/news`);
  await page.waitForSelector('.news-item');
  assert.equal(await page.locator('.news-item:has-text("Maintenance tonight")').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
  const p = await open(PHONE, { user: 'usr_e1', lang: 'mk' });
  await p.page.goto(`${base}#/news`);
  await p.page.waitForSelector('.news-item');
  assert.ok(await p.page.isVisible('h1:has-text("Што е ново")'));
  await p.page.goto(`${base}#/support/new`);
  await p.page.waitForSelector('#sup-form');
  assert.equal(await p.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});
