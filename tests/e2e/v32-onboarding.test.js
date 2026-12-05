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
const stepsOf = (page) => page.locator('.onb-step');

test('Owner: banner on first sign-in, progress saved across reloads, continue, finish, restart, team view', async () => {
  const { page, ctx, errors } = await open({}, { lang: 'en' });
  await page.waitForSelector('.onb-banner');
  await page.click('.onb-banner a:has-text("Open onboarding")');
  await page.waitForSelector('h1:has-text("Onboarding")');
  assert.equal(await stepsOf(page).count(), 8);
  assert.ok(await page.isVisible('.onb-step.is-current:has-text("Find your way around")'));
  await page.click('.onb-step:nth-child(1) button[data-action="onbStep"]');
  await page.waitForSelector('.onb-step.is-done');
  assert.ok(await page.isVisible('[role="progressbar"][aria-valuenow="13"]') || await page.isVisible('[role="progressbar"][aria-valuenow="12"]'), '1 of 8 steps');
  await page.reload();
  await page.waitForSelector('.onb-step.is-done');
  assert.ok(await page.isVisible('.onb-step.is-current:has-text("Employees and permissions")'), 'continues where you stopped');
  await page.click('button[data-action="onbContinue"]');
  for (let i = 2; i <= 8; i++) await page.click(`.onb-step:nth-child(${i}) button[data-action="onbStep"][data-done="1"]`);
  await page.waitForSelector('.onb-done:has-text("Onboarding completed")');
  await page.goto(`${base}#/`);
  await page.waitForSelector('h1');
  assert.equal(await page.locator('.onb-banner').count(), 0, 'completed onboarding is not shown again');
  // Team view for the Owner.
  await page.goto(`${base}#/onboarding?tab=team`);
  await page.waitForSelector('table.dt');
  const mine = await page.textContent('tr:has(a:has-text("Александар"))');
  assert.match(mine, /Completed/);
  assert.match(await page.textContent('tr:has(a:has-text("Марија"))'), /Not started/);
  // Restart keeps the completion in the history.
  await page.goto(`${base}#/onboarding`);
  await page.click('button[data-action="onbRestart"]');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.onb-step.is-current:has-text("Find your way around")');
  assert.ok(await page.isVisible('h2:has-text("Earlier completions")'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Technician and Viewer see only their own steps, every step opens a screen they can use, no Team tab', async () => {
  for (const [user, count, forbidden] of [['usr_e1', 8, ['Employees and permissions', 'Plants and structure']], ['usr_v1', 6, ['Create a work order']]]) {
    const { page, ctx, errors } = await open({}, { lang: 'en', user });
    await page.goto(`${base}#/onboarding`);
    await page.waitForSelector('.onb-step');
    assert.equal(await stepsOf(page).count(), count, user);
    assert.equal(await page.locator('.tabs a:has-text("Team")').count(), 0);
    for (const f of forbidden) assert.equal(await page.locator(`.onb-step:has-text("${f}")`).count(), 0, `${user} is not taught "${f}"`);
    const routes = await page.$$eval('.onb-step a.btn', (a) => a.map((x) => x.getAttribute('href')));
    for (const r of routes) {
      await page.goto(`${base}${r}`);
      await page.waitForSelector('#main h1, #main .page-head, #main .empty-state');
      await page.waitForTimeout(80);
      assert.equal(await page.locator('#main .empty-state[role="alert"]').count(), 0, `${user}: ${r} opens`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('dismissing the banner persists; the user menu always leads back to onboarding; Macedonian phone fits', async () => {
  const { page, ctx, errors } = await open(PHONE, { lang: 'mk', user: 'usr_e1' });
  await page.waitForSelector('.onb-banner');
  await page.click('.onb-banner button[data-action="onbDismiss"]');
  await page.waitForFunction(() => !document.querySelector('.onb-banner'));
  await page.reload();
  await page.waitForSelector('.page-head');
  assert.equal(await page.locator('.onb-banner').count(), 0, 'dismissal is remembered');
  await page.click('[data-menu="user"]');
  await page.click('#menu-user a[href="#/onboarding"]');
  await page.waitForSelector('h1:has-text("Воведување")');
  assert.equal(await stepsOf(page).count(), 8);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no overflow');
  assert.deepEqual(errors, []);
  await ctx.close();
});
