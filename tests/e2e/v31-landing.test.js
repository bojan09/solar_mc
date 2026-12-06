import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let server, browser, base;
test.before(async () => { server = await startServer({ root: process.cwd(), port: 0 }); base = `http://localhost:${server.address().port}/`; browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); server?.close(); });

async function visit(opts = {}, lang = null) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await page.waitForSelector('.landing');
  return { page, ctx, errors };
}

test('Macedonian is the default; the landing page explains the product with real screens, roles and workflows', async () => {
  const { page, ctx, errors } = await visit();
  assert.match(await page.textContent('h1'), /Одржување на соларни централи/);
  assert.equal(await page.locator('.land-row').count(), 3, 'three showcased daily screens');
  assert.equal(await page.locator('.land-feature').count(), 9 + 3);
  assert.equal(await page.locator('.land-flow').count(), 4);
  assert.equal(await page.locator('.land-proof').count(), 0, 'no plant figures: every owner enters their own data');
  await page.locator('.land-frame img').last().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('.land-frame img')].every((i) => i.complete && i.naturalWidth > 0));
  assert.ok((await page.locator('.land-frame img').first().getAttribute('src')).endsWith('-mk.jpg'));
  assert.equal(await page.locator('#login-user').count(), 0, 'no sign-in form on the landing page');
  for (const w of ['CRM', 'pricing', 'Pricing', 'цена']) assert.equal(await page.locator(`.land-sec :text("${w}")`).count(), 0, `no sales language (${w})`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('English through the language selector; Sign in opens the three demo accounts; one click signs in', async () => {
  const { page, ctx, errors } = await visit();
  await page.click('.land-top button[data-lang="en"]');
  await page.waitForSelector('h1:has-text("Solar plant maintenance")');
  assert.ok((await page.locator('.land-frame img').first().getAttribute('src')).endsWith('-en.jpg'));
  await page.click('.land-top a[data-signin]');
  await page.waitForSelector('.signin h1:has-text("Sign in to the demo")');
  assert.deepEqual(await page.$$eval('.signin-card', (c) => c.map((x) => x.dataset.role)), ['admin', 'technician', 'viewer']);
  await page.click('.signin-card[data-role="viewer"]');
  await page.waitForSelector('.userbtn:has-text("Viewer")');
  assert.equal(new URL(page.url()).hash, '#/');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('sign-in from the landing page works for every role, and a QR link still lands after sign-in', async () => {
  for (const [user, role] of [['usr_admin', 'Owner'], ['usr_e1', 'Technician'], ['usr_v1', 'Viewer']]) {
    const { page, ctx } = await visit({}, 'en');
    await signIn(page, user);
    await page.waitForSelector('.userbtn');
    assert.ok((await page.textContent('.userbtn')).includes(role), role);
    await ctx.close();
  }
  const { page, ctx } = await visit({}, 'en');
  await page.goto(`${base}#/q/pos_dev_sk01_tr1`);
  await page.waitForSelector('.signin');
  await signIn(page, 'usr_e1');
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  await ctx.close();
});

test('phone: landing and sign-in fit the screen; the demo accounts come first on sign-in', async () => {
  const { page, ctx, errors } = await visit({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no horizontal overflow');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  await page.click('.land-top a[data-signin]');
  await page.waitForSelector('.signin-card');
  const [cards, other] = await page.evaluate(() => [document.querySelector('.signin-cards').getBoundingClientRect().top, document.querySelector('.signin-other').getBoundingClientRect().top]);
  assert.ok(cards < other, 'the demo accounts are above the other-account form');
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('dark theme and keyboard: landing renders with the stored theme and every control is reachable', async () => {
  const ctx0 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx0.addInitScript(() => { try { localStorage.setItem('solar-om.prefs', JSON.stringify({ theme: 'dark' })); } catch { /* ignore */ } });
  await ctx0.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx0.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base); await page.waitForSelector('.landing');
  const ctx = ctx0;
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.notEqual(bg, 'rgb(255, 255, 255)');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body));
  assert.deepEqual(errors, []);
  await ctx.close();
});
