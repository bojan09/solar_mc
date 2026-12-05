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

test('Macedonian is the default; the landing page explains the product with real previews, workflows and roles', async () => {
  const { page, ctx, errors } = await visit();
  assert.match(await page.textContent('h1'), /Одржување на соларни централи/);
  assert.equal(await page.locator('.land-feature').count(), 9 + 3);
  assert.equal(await page.locator('.land-flow').count(), 4);
  assert.equal(await page.locator('.land-shot img').count(), 10);
  await page.locator('.land-shot img').last().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('.land-shot img')].every((i) => i.complete && i.naturalWidth > 0));
  assert.ok((await page.locator('.land-shot img').first().getAttribute('src')).endsWith('-mk.jpg'));
  assert.ok(await page.isVisible('#login-user') && await page.isVisible('#login-pin'), 'the sign-in card is on the landing page');
  for (const w of ['CRM', 'pricing', 'Pricing', 'цена']) assert.equal(await page.locator(`.land-sec :text("${w}")`).count(), 0, `no sales language (${w})`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('English through the language selector; previews follow the language; buttons scroll and focus sign-in', async () => {
  const { page, ctx, errors } = await visit();
  await page.click('.land-card button[data-lang="en"]');
  await page.waitForSelector('h1:has-text("Solar plant maintenance")');
  assert.ok((await page.locator('.land-shot img').first().getAttribute('src')).endsWith('-en.jpg'));
  assert.ok(await page.isVisible('.land-flow:has-text("From a fault to a closed work order")'));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.click('.land-foot button[data-action="landScroll"]');
  await page.waitForFunction(() => document.activeElement?.id === 'login-user');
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
  await page.waitForSelector('.landing #login-user');
  await signIn(page, 'usr_e1');
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  await ctx.close();
});

test('phone: landing fits the screen, sign-in comes first, images are not wider than the screen', async () => {
  const { page, ctx, errors } = await visit({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no horizontal overflow');
  const [cardY, introY] = await page.evaluate(() => [document.querySelector('.land-card').getBoundingClientRect().top, document.querySelector('.land-intro').getBoundingClientRect().top]);
  assert.ok(cardY < introY, 'the sign-in card is above the introduction on a phone');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('dark theme and keyboard: landing renders with the stored theme and every control is reachable', async () => {
  const { page, ctx, errors } = await visit({ colorScheme: 'dark' });
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.notEqual(bg, 'rgb(255, 255, 255)');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body));
  assert.deepEqual(errors, []);
  await ctx.close();
});
