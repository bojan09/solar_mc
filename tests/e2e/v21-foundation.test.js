import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser, openSignin } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

async function ctxFor({ lang = 'en', ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const loginErr = (page) => page.textContent('#login-err');

test('Macedonian is the default on an English browser; language can be switched on the sign-in screen', async () => {
  const { page, ctx, errors } = await ctxFor({ lang: null });
  await page.goto(`${base}#/signin`);
  await page.waitForSelector('.signin h1:text-is("Најава во демото")');
  assert.equal(await page.getAttribute('html', 'lang'), 'mk');
  await page.click('.land-top [data-lang="en"]');
  await page.waitForSelector('.signin h1:text-is("Sign in to the demo")');
  await page.reload();
  await page.waitForSelector('.signin h1:text-is("Sign in to the demo")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('sign-in: wrong PIN rejected, five failures lock, correct PIN signs in, session survives reload, sign-out', async () => {
  const { page, ctx } = await ctxFor();
  await openSignin(page);
  for (let i = 1; i <= 5; i++) {
    await page.selectOption('#login-user', 'usr_e2');
    await page.fill('#login-pin', '0000');
    await page.click('form[data-submit="login"] button[type="submit"]');
    await page.waitForFunction((n) => document.querySelector('#login-err')?.textContent.trim() !== '' && document.querySelector('#login-pin').value === '', i);
  }
  assert.match(await loginErr(page), /Too many wrong attempts/);
  await page.selectOption('#login-user', 'usr_e2');
  await page.fill('#login-pin', '1234');
  await page.click('form[data-submit="login"] button[type="submit"]');
  await page.waitForFunction(() => /Too many wrong attempts/.test(document.querySelector('#login-err')?.textContent || ''));
  await signIn(page, 'usr_admin');
  await page.waitForSelector('.toast:has-text("Signed in as")');
  await page.reload();
  await page.waitForSelector('.userbtn:has-text("Александар Петровски")');
  const audit = await page.evaluate(() => window.__app.repo.all('audit').filter((a) => a.summary.key === 'audit.auth.login').length);
  assert.ok(audit >= 1);
  await page.click('[data-menu="user"]');
  await page.click('[data-action="signOut"]');
  await page.waitForSelector('.landing, .signin');
  await ctx.close();
});

test('an expired session returns to the sign-in screen', async () => {
  const { page, ctx } = await ctxFor();
  await signIn(page);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('solar-om.session')); s.expiresAt = new Date(Date.now() - 1000).toISOString(); localStorage.setItem('solar-om.session', JSON.stringify(s)); });
  await go(page, '#/work-orders', '.signin'); // a deep link goes straight to sign-in
  await ctx.close();
});

test('route guard: an employee opening an admin page sees "No access"; actions stay protected', async () => {
  const { page, ctx, errors } = await ctxFor();
  await signIn(page, 'usr_v1');
  await go(page, '#/maintenance/apply', '.empty-state[role="alert"]');
  assert.match(await page.textContent('main'), /No access/);
  const r = await page.evaluate(() => window.__app.run('sim.setDate', { date: '2027-01-01' }));
  assert.equal(r.error, 'forbidden');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('change PIN, then sign in with the new PIN', async () => {
  const { page, ctx } = await ctxFor();
  await signIn(page, 'usr_e3');
  await page.click('[data-menu="user"]');
  await page.click('[data-action="changePin"]');
  await page.fill('#f-current', '1234');
  await page.fill('#f-next', '12');
  await page.fill('#f-confirm', '12');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('#f-next-err:has-text("4 to 8 digits")');
  await page.fill('#f-next', '4826');
  await page.fill('#f-confirm', '4826');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("PIN changed")');
  await page.click('[data-menu="user"]');
  await page.click('[data-action="signOut"]');
  await signIn(page, 'usr_e3', '4826');
  await page.waitForSelector('.userbtn:has-text("Елена Димитрова")');
  await ctx.close();
});

test('search: "/" focuses the box; exact work-order number and serial come first', async () => {
  const { page, ctx, errors } = await ctxFor();
  await signIn(page);
  const ids = await page.evaluate(() => { const r = window.__app.repo; return { wo: r.all('workOrders')[0].number, serial: r.all('equipment')[3].serial }; });
  await page.click('main h1');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'gsearch');
  await page.keyboard.type(ids.wo);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.card h2:has-text("Work orders")');
  assert.equal((await page.textContent('.grid-2 .card:first-child .results li:first-child a')).trim(), ids.wo);
  await go(page, `#/search?q=${ids.serial}`, '.results');
  assert.equal((await page.textContent('.grid-2 .card:first-child .results li:first-child a')).trim(), ids.serial);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('mobile: sign-in screen and dashboard have no horizontal overflow', async () => {
  const { page, ctx } = await ctxFor({ lang: null, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(`${base}#/signin`);
  await page.waitForSelector('.signin-card');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await signIn(page);
  await page.waitForSelector('.kpi-value');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await ctx.close();
});
