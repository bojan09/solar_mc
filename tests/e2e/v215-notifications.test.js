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
const unread = (page, id) => ev(page, (u) => window.__app.repo.where('notifications', (n) => n.userId === u && !n.readAt).length, id);
const badge = async (page) => { const el = await page.$('.bell-badge'); return el ? Number((await el.textContent()).trim()) : 0; };

test('technician on a phone: badge, popover, open item marks it read and navigates, mark all read, no overflow', async () => {
  const { page, ctx, errors } = await open(PHONE, { user: 'usr_e1' });
  await page.waitForSelector('.bell-btn');
  const n0 = await unread(page, 'usr_e1');
  assert.ok(n0 >= 2);
  assert.equal(await badge(page), n0);
  await page.click('.bell-btn');
  await page.waitForSelector('#menu-notif:not([hidden]) .ntf-unread');
  const box = await page.$eval('#menu-notif', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, window.innerWidth]; });
  assert.ok(box[0] >= 0 && box[1] <= box[2], 'popover inside the viewport');
  const h = await page.$eval('#menu-notif .ntf-btn', (e) => e.getBoundingClientRect().height);
  assert.ok(h >= 48, 'touch target');
  await page.click('#menu-notif .ntf-unread .ntf-btn');
  await page.waitForFunction(() => /^#\/(work-orders|inspections)\//.test(location.hash));
  assert.equal(await unread(page, 'usr_e1'), n0 - 1);
  assert.equal(await badge(page), n0 - 1);
  await page.click('.bell-btn');
  if (n0 - 1 > 0) { await page.click('#menu-notif [data-action="notifReadAll"]'); }
  await page.waitForFunction(() => !document.querySelector('.bell-badge'));
  assert.equal(await unread(page, 'usr_e1'), 0);
  await page.goto(`${base}#/notifications`);
  await page.waitForSelector('.ntf-page .ntf');
  assert.equal(await ev(page, () => document.documentElement.scrollWidth > window.innerWidth), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('history page: tabs, category filter, preferences (assignments locked), mute persists', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.goto(`${base}#/notifications`);
  await page.waitForSelector('.ntf-page .ntf');
  const all = await page.$$eval('.ntf-page .ntf', (r) => r.length);
  await page.click('.tabs a:has-text("Unread")');
  await page.waitForSelector('.tabs a[aria-current="page"]:has-text("Unread")');
  const un = await page.$$eval('.ntf-page .ntf', (r) => r.length);
  assert.ok(un > 0 && un < all);
  await page.selectOption('#ntf-cat', 'assignments');
  await page.waitForSelector('#ntf-cat option[value="assignments"]:checked', { state: 'attached' });
  assert.ok((await page.$$eval('.ntf-page .ntf', (r) => r.length)) >= 1);
  assert.equal(await page.isDisabled('input[data-cat="assignments"]'), true);
  await page.uncheck('input[data-cat="woStatus"]');
  await page.waitForSelector('.toast:has-text("preference saved")');
  assert.deepEqual(await ev(page, () => window.__app.repo.get('users', 'usr_e1').notificationPrefs), { woStatus: false });
  assert.equal(await page.isVisible('.ntf-rules'), false, 'matrix is admin only');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('admin (Macedonian): bell, matrix on the notifications and roles pages, rule persists', async () => {
  const { page, ctx, errors } = await open({}, { lang: 'mk' });
  await page.waitForSelector('.bell-btn');
  await page.goto(`${base}#/notifications`);
  await page.waitForSelector('.ntf-rules table');
  assert.equal(await page.isDisabled('#nr-admin-woStatus'), true);
  await page.uncheck('#nr-warehouse_manager-inventory');
  await page.waitForSelector('.toast:has-text("Дозволата е ажурирана")');
  assert.equal(await ev(page, () => window.__app.repo.all('orgs')[0].settings.notificationRules.warehouse_manager.inventory), false);
  await page.goto(`${base}#/roles`);
  await page.waitForSelector('.ntf-rules table');
  assert.equal(await page.isChecked('#nr-warehouse_manager-inventory'), false);
  await page.check('#nr-warehouse_manager-inventory');
  await page.waitForSelector('.toast:has-text("Дозволата е ажурирана")');
  assert.deepEqual(await ev(page, () => window.__app.repo.all('orgs')[0].settings.notificationRules), {});
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('live delivery: assigning a work order shows on the assignee’s bell after they sign in', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e2' });
  const before = await unread(page, 'usr_e2');
  await ev(page, () => {
    const app = window.__app; const admin = app.repo.get('users', 'usr_admin');
    const pos = app.repo.all('positions').find((p) => p.kind === 'inverter');
    const id = app.dispatcher.dispatch('wo.create', { positionId: pos.id, title: 'Live test', description: 'x' }, admin).result.id;
    app.dispatcher.dispatch('wo.assign', { woId: id, assigneeId: 'usr_e2' }, admin);
  });
  await page.waitForFunction((n) => document.querySelector('.bell-badge')?.textContent.trim() === String(n), before + 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});
