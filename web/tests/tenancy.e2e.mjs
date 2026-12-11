// End-to-end: real Supabase project, real Next.js server (next start), three test accounts that sign in with a password.
// Needs: npm run build first; E2E_PW (password of the e2e-*@solarops.test accounts, created and deleted around the run).
// Google and email-link sign-in cannot run unattended; the session is created with the password grant instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServerClient } from '@supabase/ssr';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://uvcirzqgxiurotiqwneq.supabase.co';
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_4ti33GlAQtm_eZC4dCrqtg_RDZlrT6M';
const PORT = 3107; const BASE = `http://localhost:${PORT}`;
let server; let browser;

// Signs in like the app would and returns the auth cookies the app reads.
async function sessionCookies(email) {
  const jar = new Map();
  const sb = createServerClient(URL_, KEY, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach(({ name, value }) => jar.set(name, value)) } });
  const { error } = await sb.auth.signInWithPassword({ email, password: process.env.E2E_PW });
  if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  return [...jar].map(([name, value]) => ({ name, value, domain: 'localhost', path: '/', httpOnly: false, sameSite: 'Lax' }));
}
async function as(email, lang = 'mk') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addCookies([...(await sessionCookies(email)), { name: 'lang', value: lang, domain: 'localhost', path: '/' }]);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}

test.before(async () => {
  server = spawn('npx', ['next', 'start', '-p', String(PORT)], { cwd: process.cwd(), env: { ...process.env, NODE_USE_ENV_PROXY: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  await new Promise((ok, fail) => { const t = setTimeout(() => fail(new Error('server did not start')), 60000); server.stdout.on('data', (d) => { if (/Ready|started|Local:/.test(String(d))) { clearTimeout(t); ok(); } }); });
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ } });

test('companies, QR join with approval, roles and invitations against the real database', async () => {
  // Signed out: the app area sends you to sign-in, which offers Google and email.
  const anon = await browser.newContext(); const ap = await anon.newPage();
  await ap.goto(`${BASE}/app`);
  await ap.waitForURL(/\/sign-in\?next=%2Fapp/);
  assert.ok(await ap.isVisible('button:has-text("Продолжи со Google")'));
  assert.ok(await ap.isVisible('form input[type="email"]'));
  await anon.close();

  // Owner opens a company.
  const o = await as('e2e-owner@solarops.test');
  await o.page.goto(`${BASE}/app?new=1`);
  await o.page.fill('#name', 'E2E Соларна ДООЕЛ');
  await o.page.click('form:has(#name) button[type="submit"]');
  await o.page.waitForURL(/\/app\/[0-9a-f-]{36}$/);
  const orgUrl = o.page.url(); const orgId = orgUrl.split('/').pop();
  assert.ok(await o.page.isVisible('h1:has-text("E2E Соларна ДООЕЛ")'));
  assert.ok(await o.page.isVisible('text=Сопственик'));
  // Creates a QR join link for a technician.
  await o.page.goto(`${orgUrl}/team`);
  await o.page.click('form:has(input[name="kind"][value="link"]) button[type="submit"]');
  await o.page.waitForSelector('[data-testid="invite-result"] svg');
  const link = (await o.page.textContent('[data-testid="invite-link"]')).trim();
  assert.match(link, /\/join\/[0-9a-f]{48}$/);

  // Technician uses the link: waits for approval and sees nothing of the company yet.
  const tc = await as('e2e-tech@solarops.test');
  await tc.page.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await tc.page.click('button:has-text("Прифати ја поканата")');
  await tc.page.waitForSelector('.notice:has-text("Чека одобрување"):has-text("E2E Соларна ДООЕЛ")');
  const r404 = await tc.page.goto(orgUrl.replace(/^https?:\/\/[^/]+/, BASE));
  assert.equal(r404.status(), 404, 'pending applicant cannot open the company');

  // Owner approves.
  await o.page.goto(`${orgUrl}/team`);
  await o.page.waitForSelector('[data-testid="pending-list"] li:has-text("e2e-tech@solarops.test")');
  await o.page.click('[data-testid="pending-list"] li:has-text("e2e-tech@solarops.test") button:has-text("Одобри")');
  await o.page.waitForSelector('[data-testid="member-list"] li:has-text("e2e-tech@solarops.test")');

  // Technician now goes straight into the company, as Technician; the team page is Owner-only.
  await tc.page.goto(`${BASE}/app`);
  await tc.page.waitForURL(new RegExp(`/app/${orgId}$`));
  assert.ok(await tc.page.isVisible('text=Техничар'));
  assert.equal((await tc.page.goto(`${BASE}/app/${orgId}/team`)).status(), 404);

  // An email invitation for another address is refused for the outsider; they never see the company.
  await o.page.fill('#e-email', 'someone.else@solarops.test');
  await o.page.click('form:has(input[name="kind"][value="email"]) button[type="submit"]');
  await o.page.waitForSelector('[data-testid="invite-result"]:has-text("/join/")');
  const mail = (await o.page.textContent('[data-testid="invite-link"]')).trim();
  const out = await as('e2e-outsider@solarops.test');
  assert.equal((await out.page.goto(`${BASE}/app/${orgId}`)).status(), 404);
  await out.page.goto(mail.replace(/^https?:\/\/[^/]+/, BASE));
  await out.page.click('button:has-text("Прифати ја поканата")');
  await out.page.waitForSelector('.error:has-text("друга е-пошта")');

  // Owner cancels the QR link; the outsider can no longer use it.
  await o.page.goto(`${orgUrl}/team`);
  await o.page.click('[data-testid="invite-list"] li:has-text("QR / link") button:has-text("Откажи")');
  await o.page.waitForSelector('[data-testid="invite-list"] li:has-text("QR / link") .badge:has-text("Откажана")');
  await out.page.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await out.page.click('button:has-text("Прифати ја поканата")');
  await out.page.waitForSelector('.error:has-text("не е важечка")');

  // English works too.
  const en = await as('e2e-tech@solarops.test', 'en');
  await en.page.goto(`${BASE}/app/${orgId}`);
  assert.ok(await en.page.isVisible('text=Technician'));

  for (const x of [o, tc, out, en]) { assert.deepEqual(x.errors, []); await x.ctx.close(); }
});
