import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, navTo } from './helpers.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let server, browser, base;
test.before(async () => { server = await startServer({ root: process.cwd(), port: 0 }); base = `http://localhost:${server.address().port}/`; browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); server?.close(); });
import { tinyPdf } from '../../js/seed/documents.js';
const pdf = Buffer.from(tinyPdf(['Single line SK01', 'SK01-A-INV01 to SK01-TR1', 'spare XX99ZZ12345']), 'latin1');
test('Owner: several files at once — FusionSolar list recognised and opened in the mapping step, PDF attached as reference; technicians cannot open it', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-GB' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base); await signIn(page, 'usr_admin');
  await navTo(page, '#/imports');
  await page.click('a.imp-package');
  await page.waitForSelector('#pkg-files');
  await page.setInputFiles('#pkg-files', [
    { name: 'SK01 FusionSolar devices.csv', mimeType: 'text/csv', buffer: Buffer.from('Plant Name,Device Name,Device Type,Device Model,SN\nSK01,Inverter-1,Inverter,SUN2000-100KTL-M2,HV99000000001\n') },
    { name: 'SK01 electrical drawing.pdf', mimeType: 'application/pdf', buffer: pdf },
  ]);
  await page.waitForSelector('tr[data-file="1"]');
  assert.match(await page.textContent('tr[data-file="0"]'), /FusionSolar/);
  assert.ok(await page.locator('#pkg-site option:checked').textContent().then((x) => x.includes('SK01')), 'site recognised from the file name');
  assert.match(await page.textContent('tr[data-file="1"] .pkg-scan summary'), /3 positions, 0 serial numbers, 1 unknown/);
  const before = await page.evaluate(() => window.__app.repo.all('documents').length);
  await page.click('button[data-action="pkgAttach"]');
  await page.waitForSelector('tr[data-file="1"] .badge-ok');
  assert.equal(await page.evaluate(() => window.__app.repo.all('documents').length), before + 1);
  const links = await page.evaluate(() => { const r = window.__app.repo; const d = r.all('documents').find((x) => x.name === 'SK01 electrical drawing.pdf'); return d.links.map((l) => r.get('positions', l.id).code).sort(); });
  assert.deepEqual(links, ['SK01-A-INV01', 'SK01-TR1'], 'the drawing is linked to the equipment its text names');
  await page.click('tr[data-file="0"] button[data-action="pkgReview"]');
  await page.waitForFunction(() => location.hash.startsWith('#/imports/new?kind=units'));
  await page.waitForSelector('.steps li.cur:has-text("Columns")');
  await page.click('[data-menu="user"]'); await page.click('[data-action="signOut"]'); await signIn(page, 'usr_e1');
  await page.goto(`${base}#/imports/package`);
  await page.waitForSelector('#main h1, #main .empty-state');
  assert.equal(await page.locator('#pkg-files').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
