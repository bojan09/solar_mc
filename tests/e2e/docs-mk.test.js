import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser, act } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

async function open(locale = 'en-GB', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale, acceptDownloads: true, ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, locale.startsWith('mk') ? null : 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page);
  await page.waitForSelector('.kpi-value', { timeout: 30000 });
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');

test('macedonian: data in Cyrillic, dates dd.mm.yyyy, money in ден., no English seed text', async () => {
  const { page, ctx, errors } = await open('mk-MK');
  const wo = await ev(page, () => window.__app.repo.all('workOrders').find((w) => w.status === 'closed').id);
  await go(page, `#/work-orders/${wo}`, ".wo-head");
  const text = await page.textContent('main');
  assert.doesNotMatch(text, /\d{4} M\d{2}/, 'no broken Intl dates');
  assert.match(text, /\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/);
  assert.match(text, /ден\./);
  await go(page, '#/inventory', 'table.dt');
  assert.match(await page.textContent('main'), /Надворешен вентилатор Huawei SUN2000/, 'part names');
  await go(page, '#/');
  assert.match(await page.textContent('#dash-site'), /Скопје – Илинден/, 'site names');
  assert.match(await page.textContent('.userbtn'), /Александар Петровски/, 'user names');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('documents: admin uploads, opens list, downloads and deletes; technician attaches photos and inspection reports only', async () => {
  const { page, ctx, errors } = await open();
  const site = await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id);
  await go(page, `#/sites/${site}?tab=documents`, '.doc-upload');
  assert.equal(await page.$$eval('main table.dt tbody tr', (r) => r.length), 4, 'seeded placeholders and the generated layout drawing');
  await page.selectOption('#doc-kind', 'datasheet');
  await page.setInputFiles('input[data-change="docFile"]', { name: 'Huawei-SUN2000-datasheet.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.waitForSelector('.toast:has-text("Document uploaded")');
  await page.waitForSelector('main button.link-btn:has-text("Huawei-SUN2000-datasheet")');
  const dl = page.waitForEvent('download');
  await page.click('main tr:has-text("Huawei-SUN2000-datasheet") button[data-action="docDownload"]');
  assert.equal((await dl).suggestedFilename(), 'Huawei-SUN2000-datasheet.pdf');
  await page.click('main tr:has-text("Huawei-SUN2000-datasheet") button[data-action="docRemove"]');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Document deleted")');
  assert.equal(await page.$$eval('main table.dt tbody tr', (r) => r.length), 4);

  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, `#/sites/${site}?tab=documents`, '.card');
  const kinds = await page.$$eval('#doc-kind option', (o) => o.map((x) => x.value));
  assert.deepEqual(kinds.sort(), ['inspection_report', 'photo'], 'technicians attach photos and inspection reports only');
  assert.equal(await page.isVisible('button[data-action="docRemove"]'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('QR is one click away on sites, blocks, inverters and units', async () => {
  const { page, ctx, errors } = await open();
  const ids = await ev(page, () => {
    const a = window.__app;
    const blk = a.repo.all('positions').find((p) => p.code === 'SK01-A');
    const inv = a.repo.all('positions').find((p) => p.code === 'SK01-A-INV01');
    const i = a.repo.all('installations').find((n) => n.positionId === inv.id && !n.to);
    return { site: blk.parentId, block: blk.id, inv: inv.id, unit: i.equipmentId };
  });
  for (const hash of [`#/sites/${ids.site}`, `#/blocks/${ids.block}`, `#/positions/${ids.inv}`, `#/units/${ids.unit}`]) {
    await go(page, hash);
    await act(page, '.page-actions a:has-text("QR code")');
    await page.waitForSelector('.qr-panel svg');
    assert.ok(page.url().endsWith('?tab=qr'), hash);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
