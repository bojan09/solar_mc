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
const submit = (page) => page.click('dialog[open] button[type="submit"]');
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 test').toString('base64')}`;
const DXF = `data:application/dxf;base64,${Buffer.from('0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n10\n0\nLINE\n8\n0\n10\n10\n20\n10\n11\n20\n21\n0\n0\nENDSEC\n0\nEOF\n').toString('base64')}`;

// Uploads a diagram to SK01 and links it to the SK01 transformer station (as the signed-in user).
async function makeDiagram(page, { name = 'SK01 single line.png', dataUrl = PNG, kind = 'single_line' } = {}) {
  return page.evaluate(({ name, dataUrl, kind }) => {
    const r = window.__app.repo;
    const site = r.all('positions').find((p) => p.code === 'SK01');
    const st = r.all('positions').find((p) => p.code === 'SK01-TR1');
    const up = window.__app.run('doc.upload', { ownerType: 'position', ownerId: site.id, kind, name, dataUrl });
    window.__app.run('doc.link', { docId: up.result.id, ownerType: 'position', ownerId: st.id });
    return { id: up.result.id, stationId: st.id };
  }, { name, dataUrl, kind });
}
const scaleOf = (page) => page.$eval('.dv-layer', (l) => new DOMMatrix(getComputedStyle(l).transform).a);

test('owner: open a diagram, zoom, mark the station and an inverter, open their profiles', async () => {
  const { page, ctx, errors } = await open();
  const doc = await makeDiagram(page);
  await page.goto(`${base}#/documents/${doc.id}`);
  await page.waitForSelector('.dv-stage');
  await page.waitForFunction(() => document.querySelector('.dv-layer')?.offsetHeight > 0);
  const k0 = await scaleOf(page);
  await page.click('button[data-action="dvZoom"][data-dir="in"]');
  assert.ok(await scaleOf(page) > k0, 'zoom in enlarges the drawing');
  await page.click('button[data-action="dvZoom"][data-dir="fit"]');
  await page.click('button[data-action="dvEdit"]');
  await page.waitForSelector('.dv-stage.dv-editing');
  const box = await page.locator('.dv-layer').boundingBox();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.fill('#f-code', 'SK01-TR1');
  await page.fill('#f-label', 'Transformer');
  await submit(page);
  await toast(page, 'Marker added');
  await page.waitForSelector('.dv-pin');
  const box2 = await page.locator('.dv-layer').boundingBox();
  await page.mouse.click(box2.x + box2.width * 0.7, box2.y + box2.height * 0.6);
  await page.fill('#f-code', await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01')).code));
  await submit(page);
  await toast(page, 'Marker added');
  assert.equal(await page.locator('.dv-pin').count(), 2);
  assert.equal(await page.locator('.card:has(h2:has-text("Marked equipment")) tbody tr').count(), 2);
  // Select the station marker: details and the station page.
  await page.click('button[data-action="dvEdit"]');
  await page.click('.dv-pin:has-text("Transformer")');
  await page.waitForSelector('.card:has(h2:has-text("Selected equipment")) h3.mono:has-text("SK01-TR1")');
  await page.click('.card:has(h2:has-text("Selected equipment")) a:has-text("Open profile")');
  await page.waitForSelector('h1:has-text("SK01-TR1")');
  assert.ok(page.url().includes('#/stations/'));
  // The station lists the diagram and opens it centred on the marker.
  await page.click('.tabs a:has-text("Documentation")');
  await page.waitForSelector('h2:has-text("Appears on diagrams")');
  await page.click('a:has-text("Open on diagram")');
  await page.waitForSelector('.card:has(h2:has-text("Selected equipment")) h3.mono:has-text("SK01-TR1")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technician edits markers; viewer sees them read-only; PDF lists references; DXF is drawn', async () => {
  const o = await open();
  const img = await makeDiagram(o.page);
  const pdf = await makeDiagram(o.page, { name: 'SK01 diagram.pdf', dataUrl: PDF, kind: 'electrical_diagram' });
  const dxf = await makeDiagram(o.page, { name: 'SK01 plan.dxf', dataUrl: DXF, kind: 'drawing' });
  await o.page.evaluate(({ img, st }) => window.__app.run('doc.hotspotAdd', { docId: img, x: 0.5, y: 0.5, targetType: 'position', targetId: st, label: 'TR1' }), { img: img.id, st: img.stationId });
  await o.page.goto(`${base}#/documents/${dxf.id}`);
  await o.page.waitForSelector('.dv-layer svg');
  await o.page.goto(`${base}#/documents/${pdf.id}`);
  await o.page.waitForSelector('object.dv-pdfobj');
  await o.page.click('button[data-action="dvAddRef"]');
  await o.page.fill('#f-code', 'SK01-TR1');
  await submit(o.page);
  await toast(o.page, 'Marker added');
  await o.page.waitForSelector('.card:has(h2:has-text("Marked equipment")) a.mono:has-text("SK01-TR1")');
  assert.deepEqual(o.errors, []);
  await o.ctx.close();
  // The documents live in the browser store of that context, so the technician and viewer check seeds their own.
  const t = await open({}, { user: 'usr_e1' });
  const td = await makeDiagram(t.page);
  await t.page.evaluate(({ id, st }) => window.__app.run('doc.hotspotAdd', { docId: id, x: 0.4, y: 0.4, targetType: 'position', targetId: st }), { id: td.id, st: td.stationId });
  await t.page.goto(`${base}#/documents/${td.id}`);
  await t.page.waitForSelector('button[data-action="dvEdit"]');
  await t.page.click('button[data-action="dvEditMarker"]');
  await t.page.fill('#f-label', 'Station');
  await submit(t.page);
  await toast(t.page, 'Marker saved');
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
  const v = await open({}, { user: 'usr_v1' });
  const vid = await v.page.evaluate(() => {
    const r = window.__app.repo;
    const site = r.all('positions').find((p) => p.code === 'SK01');
    const st = r.all('positions').find((p) => p.code === 'SK01-TR1');
    const admin = r.get('users', 'usr_admin');
    // Seeds through the dispatcher as the owner would have, without changing who is signed in.
    return { site: site.id, st: st.id, hasDiagram: r.all('documents').some((d) => ['single_line', 'electrical_diagram'].includes(d.kind) && d.current !== false), admin: !!admin };
  });
  assert.ok(vid.hasDiagram, 'the seed already has a single-line diagram');
  const seeded = await v.page.evaluate(() => window.__app.repo.all('documents').find((d) => d.kind === 'single_line' && d.current !== false).id);
  await v.page.goto(`${base}#/documents/${seeded}`);
  await v.page.waitForSelector('.dv');
  assert.equal(await v.page.isVisible('button[data-action="dvEdit"]'), false);
  assert.equal(await v.page.isVisible('button[data-action="dvRemoveMarker"]'), false);
  await v.ctx.close();
});

test('a new version starts with carried markers that the user confirms', async () => {
  const { page, ctx, errors } = await open();
  const doc = await makeDiagram(page);
  await page.evaluate(({ id, st }) => {
    window.__app.run('doc.hotspotAdd', { docId: id, x: 0.5, y: 0.5, targetType: 'position', targetId: st, label: 'TR1' });
    window.__app.run('doc.newVersion', { docId: id, name: 'v2.png', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', revision: 'B' });
  }, { id: doc.id, st: doc.stationId });
  await page.goto(`${base}#/documents/${doc.id}`);
  await page.waitForSelector('.card:has(h2:has-text("Marked equipment"))');
  assert.ok(await page.isVisible('.card:has(h2:has-text("Marked equipment")) :text("Copied from earlier version")'));
  await page.click('button[data-action="dvEditMarker"]');
  await page.fill('#f-label', 'TR1 (checked)');
  await submit(page);
  await toast(page, 'Marker saved');
  assert.equal(await page.locator('.card:has(h2:has-text("Marked equipment")) :text("Copied from earlier version")').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Macedonian phone: diagram page fits the screen', async () => {
  const { page, ctx, errors } = await open(PHONE, { lang: 'mk' });
  const doc = await makeDiagram(page);
  await page.evaluate(({ id, st }) => window.__app.run('doc.hotspotAdd', { docId: id, x: 0.5, y: 0.5, targetType: 'position', targetId: st, label: 'TR1' }), { id: doc.id, st: doc.stationId });
  await page.goto(`${base}#/documents/${doc.id}`);
  await page.waitForSelector('.dv-pin');
  await page.waitForTimeout(200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `overflow ${overflow}`);
  const pin = await page.$eval('.dv-pin', (e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); });
  assert.ok(pin >= 24, `marker tap target ${pin}`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('mouse: wheel zooms, dragging pans, dragging a marker in edit mode moves it', async () => {
  const { page, ctx, errors } = await open();
  const doc = await makeDiagram(page);
  await page.evaluate(({ id, st }) => window.__app.run('doc.hotspotAdd', { docId: id, x: 0.5, y: 0.5, targetType: 'position', targetId: st, label: 'TR1' }), { id: doc.id, st: doc.stationId });
  await page.goto(`${base}#/documents/${doc.id}`);
  await page.waitForSelector('.dv-pin');
  await page.waitForFunction(() => document.querySelector('.dv-layer')?.offsetHeight > 0);
  const stage = await page.locator('.dv-stage').boundingBox();
  const k0 = await scaleOf(page);
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction((k) => new DOMMatrix(getComputedStyle(document.querySelector('.dv-layer')).transform).a > k, k0);
  const before = await page.$eval('.dv-layer', (l) => { const m = new DOMMatrix(getComputedStyle(l).transform); return [m.e, m.f]; });
  await page.mouse.move(stage.x + 20, stage.y + 20);
  await page.mouse.down();
  await page.mouse.move(stage.x + 120, stage.y + 90, { steps: 5 });
  await page.mouse.up();
  const after = await page.$eval('.dv-layer', (l) => { const m = new DOMMatrix(getComputedStyle(l).transform); return [m.e, m.f]; });
  assert.ok(Math.abs(after[0] - before[0] - 100) < 2 && Math.abs(after[1] - before[1] - 70) < 2, `panned by the drag (${after} vs ${before})`);
  await page.click('button[data-action="dvZoom"][data-dir="fit"]');
  await page.click('button[data-action="dvEdit"]');
  const pin = await page.locator('.dv-pin').boundingBox();
  const layer = await page.locator('.dv-layer').boundingBox();
  await page.mouse.move(pin.x + pin.width / 2, pin.y + pin.height / 2);
  await page.mouse.down();
  await page.mouse.move(layer.x + layer.width * 0.8, layer.y + layer.height * 0.2, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction((id) => { const m = window.__app.repo.get('documents', id).hotspots[0]; return Math.abs(m.x - 0.8) < 0.03 && Math.abs(m.y - 0.2) < 0.03; }, doc.id);
  assert.deepEqual(errors, []);
  await ctx.close();
});
