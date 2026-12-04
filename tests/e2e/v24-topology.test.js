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

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page);
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const id = (page, code) => page.evaluate((c) => window.__app.repo.all('positions').find((p) => p.code === c).id, code);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);

test('workflow 6: plant → block → inverter → MPPT → string → panel, with location and electrical path', async () => {
  const { page, ctx, errors } = await open();
  const sk = await id(page, 'SK01');
  await go(page, `#/sites/${sk}?tab=topology`, '.tree.root');
  await page.click(`.tree-row:has(a:text-is("SK01-A")) .tree-toggle`);
  await page.click(`.tree-row:has(a:text-is("SK01-A-INV01")) .tree-toggle`);
  await page.click(`.tree-row:has(a:text-is("SK01-A-INV01-M03")) .tree-toggle`);
  await page.click(`.tree-row:has(a:text-is("SK01-A-INV01-S03")) .tree-toggle`);
  await page.click('a:text-is("SK01-A-INV01-S03-07")');
  await page.waitForSelector('h1:text-is("SK01-A-INV01-S03-07")');
  await page.click('.tabs a:has-text("Topology")');
  await page.waitForSelector('.path');
  const main = await page.textContent('main');
  for (const s of ['SK01-A-INV01-S03-T', 'Slot', '07', 'position 7 of 22', 'SK01-TR1', 'SK01-MTR1']) assert.ok(main.includes(s), s);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('physical and electrical views work from data alone', async () => {
  const { page, ctx, errors } = await open();
  const sk = await id(page, 'SK01');
  await go(page, `#/sites/${sk}?tab=topology&view=physical`, '.loc-zones');
  assert.ok(await page.isVisible('.warn-note:has-text("Schematic")'));
  await page.click('.loc-cell >> nth=0');
  await page.waitForSelector('.card h2:has-text("Маса")');
  assert.equal(await page.$$eval('main .plain-list li', (l) => l.length), 22);
  await go(page, `#/sites/${sk}?tab=topology&view=electrical`, '.tree.root');
  await page.click('.tree-row:has(a:text-is("SK01-MTR1")) .tree-toggle');
  await page.click('.tree-row:has(a:text-is("SK01-TR1")) .tree-toggle');
  await page.waitForSelector('a:text-is("SK01-A-INV01")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('builder: add an inverter to a block and its DC side; disconnect keeps history', async () => {
  const { page, ctx, errors } = await open();
  const blk = await id(page, 'KV01-A');
  await go(page, `#/blocks/${blk}`);
  await page.click('button[data-action="topoAdd"][data-kind="inverter"]');
  await page.fill('#f-name', 'Инвертор 06');
  await page.fill('#f-ratedKw', '110');
  await submitDialog(page);
  await toast(page, 'Position created');
  const inv = await id(page, 'KV01-A-INV06');
  await go(page, `#/positions/${inv}?tab=topology`);
  await page.click('button[data-action="topoBulk"]');
  await page.fill('#f-modulesPerString', '20');
  await submitDialog(page);
  await toast(page, '4 strings and 80 panel positions created');
  await page.click('.tabs a:has-text("Contents")');
  await page.waitForSelector('table.dt');
  const strPos = await id(page, 'KV01-A-INV06-S01');
  await go(page, `#/positions/${strPos}?tab=topology`, 'table.conns');
  await page.click('button[data-action="topoDisconnect"]');
  await page.fill('#f-reason', 'Connector burnt; string isolated');
  await submitDialog(page);
  await toast(page, 'Topology updated');
  await page.waitForSelector('table.conns tr.ended');
  assert.ok((await page.textContent('table.conns')).includes('Connector burnt'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('mobile: topology views have no horizontal overflow', async () => {
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const sk = await id(m.page, 'SK01');
  const panel = await id(m.page, 'SK01-A-INV01-S03-07');
  for (const h of [`#/sites/${sk}?tab=topology`, `#/sites/${sk}?tab=topology&view=physical`, `#/sites/${sk}?tab=topology&view=electrical`, `#/positions/${panel}?tab=topology`]) {
    await go(m.page, h);
    assert.ok(await m.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), h);
  }
  await m.ctx.close();
});
