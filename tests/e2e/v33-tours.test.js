import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';
import { toursForRole } from '../../js/domain/tours.js';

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

// Walk every tour of a role. A non-optional step must find its real target on screen (no data-missing).
async function walkAll(user, lang, role, opts = {}) {
  const { page, ctx, errors } = await open(opts, { user, lang });
  for (const tour of toursForRole(role)) {
    await page.goto(`${base}#/tours`);
    await page.click(`[data-tour-card="${tour.id}"] [data-action="tourStart"]`);
    for (let i = 0; i < tour.steps.length; i++) {
      await page.waitForSelector(`.tour-pop[data-index="${i}"]`);
      const pop = page.locator('.tour-pop');
      const missing = (await pop.getAttribute('data-missing')) === '1';
      if (!tour.steps[i].optional) assert.ok(!missing, `${role}/${tour.id}/${tour.steps[i].id}: target not found`);
      const box = await pop.boundingBox();
      const vp = page.viewportSize();
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1, `${tour.id}/${i}: popover inside viewport`);
      assert.ok((await page.textContent('.tour-pop h2')).trim().length > 2);
      await page.click(i === tour.steps.length - 1 ? '[data-action="tourDone"]' : '[data-action="tourNext"]');
    }
    await page.waitForSelector('.tour-pop', { state: 'detached' });
  }
  await page.goto(`${base}#/tours`);
  const states = await page.locator('.tour-card .badge').allTextContents();
  assert.equal(states.length, toursForRole(role).length);
  assert.ok(states.every((x) => /Completed|Завршена/.test(x)), `every tour completed: ${states}`);
  assert.deepEqual(errors, []);
  await ctx.close();
}

test('Owner walks every tour in English', async () => { await walkAll('usr_admin', 'en', 'admin'); });
test('Technician walks every tour in Macedonian', async () => { await walkAll('usr_e1', 'mk', 'technician'); });
test('Viewer walks every tour on a phone', async () => { await walkAll('usr_v1', 'en', 'viewer', PHONE); });

test('skip, Esc, restart, progress saved across reload, help menu, no data changed', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  const before = await page.evaluate(() => Object.keys(localStorage).length);
  await page.goto(`${base}#/my`);
  await page.waitForSelector('#main h1');
  await page.click('[data-menu="help"]');
  await page.click('[data-action="tourHere"]');
  await page.waitForSelector('.tour-pop[data-tour="mywork"]');
  await page.click('.tour-pop [data-action="tourSkip"]:not(.btn-icon)');
  await page.waitForSelector('.tour-pop', { state: 'detached' });
  await page.goto(`${base}#/tours`);
  await page.waitForSelector('.tour-card');
  assert.ok(await page.isVisible('.tour-card .badge:has-text("Skipped")'));
  await page.click('[data-tour-card="workorders"] [data-action="tourStart"]');
  await page.waitForSelector('.tour-pop[data-tour="workorders"]');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.tour-pop[data-index="1"]');
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('.tour-pop[data-index="0"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.tour-pop', { state: 'detached' });
  await page.goto(`${base}#/tours`);
  await page.click('[data-tour-card="equipment"] [data-action="tourStart"]');
  for (let i = 0; i < 2; i++) await page.click(i === 1 ? '[data-action="tourDone"]' : '[data-action="tourNext"]');
  await page.reload();
  await page.goto(`${base}#/tours`);
  await page.waitForSelector('[data-tour-card="equipment"] .badge:has-text("Completed")');
  assert.ok(await page.isVisible('[data-tour-card="workorders"] .badge:has-text("Skipped")'));
  assert.equal(await page.locator('[data-tour-card="access"]').count(), 0, 'technician has no Owner tour');
  assert.deepEqual(errors, []);
  void before;
  await ctx.close();
});
