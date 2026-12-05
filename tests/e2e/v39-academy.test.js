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
const progress = (page) => page.locator('.acad-path .onb-bar').first().getAttribute('aria-valuenow');

test('Technician: learns step by step, locked module, tour lesson completes by finishing the tour, progress survives a reload', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.click('.sidebar a[href="#/academy"]');
  await page.waitForSelector('.acad-path[data-path="technician"]');
  assert.equal(await page.locator('.acad-path').count(), 1, 'only the technician path');
  assert.equal(await progress(page), '0');
  await page.click('.acad-path a:has-text("Start")');
  await page.waitForSelector('h1:has-text("Signing in, language and theme")');
  await page.click('[data-action="acadComplete"]');
  await page.waitForSelector('.badge:has-text("done")');
  await page.click('.acad-nav a:has-text("Next")');
  await page.waitForSelector('h1:has-text("Finding your way around")');
  // module 2 is locked until module 1 is complete
  await page.goto(`${base}#/academy`);
  await page.click('.acad-path a:has-text("Open path")');
  await page.waitForSelector('.acad-mod[data-module="workorders"].is-locked');
  assert.equal(await page.locator('.acad-mod[data-module="workorders"] a.acad-row').count(), 0, 'locked lessons are not links');
  // finish module 1: reading lessons by button, tour lesson through the real tour
  await page.click('.acad-mod[data-module="start"] li[data-lesson="navigation"] a');
  await page.click('[data-action="acadComplete"]');
  await page.click('.acad-nav a:has-text("Next")');
  await page.waitForSelector('[data-action="tourStart"]');
  await page.click('[data-action="tourStart"]');
  for (let i = 0; i < 5; i++) { await page.waitForSelector(`.tour-pop[data-index="${i}"]`); await page.click(i === 4 ? '[data-action="tourDone"]' : '[data-action="tourNext"]'); }
  await page.waitForSelector('.tour-pop', { state: 'detached' });
  await page.goto(`${base}#/academy`);
  await page.click('.acad-path a:has-text("Open path")');
  await page.waitForSelector('li[data-lesson="tour-app"].is-done');
  for (const key of ['academy', 'qr']) {
    await page.click(`.acad-mod[data-module="start"] li[data-lesson="${key}"] a`);
    await page.click('[data-action="acadComplete"]');
    await page.goto(`${base}#/academy`); await page.click('.acad-path a:has-text("Open path")');
  }
  await page.waitForSelector('.acad-mod[data-module="workorders"]:not(.is-locked)');
  await page.reload();
  await page.waitForSelector('.acad-mod[data-module="workorders"]:not(.is-locked)');
  assert.ok(await page.isVisible('li[data-lesson="signin"].is-done'));
  // Owner-only path is not reachable by address
  await page.goto(`${base}#/academy/lesson/lrl_owner_setup_first`);
  await page.waitForSelector('.empty-state, [role="alert"]');
  assert.equal(await page.locator('h1:has-text("Your first day as Owner")').count(), 0);
  await page.goto(`${base}#/academy?tab=manage`);
  assert.equal(await page.locator('.acad-assign').count(), 0, 'no management for technicians');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Owner assigns a path, edits a lesson; the person sees it; phone layout in Macedonian', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_admin' });
  await page.goto(`${base}#/academy?tab=manage`);
  await page.waitForSelector('.acad-assign');
  await page.selectOption('#as-user', 'usr_e1');
  await page.selectOption('#as-path', { label: 'Viewer' });
  await page.fill('#as-due', '2027-06-30');
  await page.click('.acad-assign button[type="submit"]');
  await page.waitForSelector('table.dt td:has-text("Viewer")');
  await page.click('tr[data-lesson-row="lrl_technician_workorders_update"] [data-action="acadLessonEdit"]');
  await page.fill('#f-minutes', '15');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('tr[data-lesson-row="lrl_technician_workorders_update"] td.num:has-text("15")');
  await ctx.close();
  const t = await open(PHONE, { user: 'usr_e1', lang: 'mk' });
  await t.page.goto(`${base}#/academy`);
  await t.page.waitForSelector('.acad-path');
  assert.equal(await t.page.locator('.acad-path').count(), 1, 'the assignment is per person and the store is per browser: a fresh browser has no assignment');
  assert.equal(await t.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
  await t.page.click('.acad-path a:has-text("Отвори патека")');
  await t.page.waitForSelector('h1:has-text("Техничар на терен")');
  assert.deepEqual([...errors, ...t.errors], []);
  await t.ctx.close();
});

test('Owner onboarding includes documentation and training; viewer path works', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_v1' });
  await page.goto(`${base}#/academy`);
  await page.waitForSelector('.acad-path[data-path="viewer"]');
  assert.equal(await page.locator('.acad-path').count(), 1);
  assert.equal(await page.locator('a:has-text("Manage")').count(), 0);
  await switchUser(page, 'usr_admin', 'Александар');
  await page.goto(`${base}#/academy`);
  await page.waitForSelector('.acad-path');
  assert.equal(await page.locator('.acad-path').count(), 3, 'Owner sees every path');
  await page.goto(`${base}#/onboarding`);
  await page.waitForSelector('.onb-step:has-text("Documentation and training")');
  assert.deepEqual(errors, []);
  await ctx.close();
});
