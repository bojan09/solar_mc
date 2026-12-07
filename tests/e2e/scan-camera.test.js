import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const qrcode = require('../../js/vendor/qrcode.js');

let server, base;
const browsers = [];
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
});
test.after(async () => { for (const b of browsers) await b.close().catch(() => {}); server?.close(); });

// A Y4M (I420) video whose every frame shows one QR code: Chromium's fake camera plays it.
function qrVideo(text) {
  const q = qrcode(0, 'Q'); q.addData(text); q.make();
  const n = q.getModuleCount(); const W = 640; const H = 480; const scale = Math.floor(400 / (n + 8));
  const size = (n + 8) * scale; const x0 = (W - size) / 2 | 0; const y0 = (H - size) / 2 | 0;
  const Y = Buffer.alloc(W * H, 200);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.floor(y / scale) - 4; const c = Math.floor(x / scale) - 4;
    Y[(y0 + y) * W + x0 + x] = r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c) ? 16 : 235;
  }
  const UV = Buffer.alloc((W / 2) * (H / 2), 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Y, UV, UV]);
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'qrcam-')), 'qr.y4m');
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...Array(10).fill(frame)]));
  return file;
}

async function session(browser, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['camera'] });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page, 'usr_e1');
  const inv = await page.evaluate(() => window.__app.repo.all('positions').find((p) => p.code === 'SK01-A-INV01'));
  return { ctx, page, errors, inv };
}

test('scan: a photo of a label opens the record with the built-in reader (no BarcodeDetector, as on iPhone)', async () => {
  const browser = await chromium.launch(); browsers.push(browser);
  const { ctx, page, errors, inv } = await session(browser, () => { delete window.BarcodeDetector; });
  await page.goto(`${base}#/scan`);
  await page.waitForSelector('input[data-change="scanPhoto"]', { state: 'attached' });
  const b64 = await page.evaluate(async (id) => {
    const q = window.qrcode(0, 'Q'); q.addData(`${location.origin}/#/q/${id}`); q.make();
    const n = q.getModuleCount(); const s = 8; const c = document.createElement('canvas'); c.width = c.height = (n + 8) * s;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * s, (r + 4) * s, s, s);
    return c.toDataURL('image/png').split(',')[1];
  }, inv.id);
  await page.setInputFiles('input[data-change="scanPhoto"]', { name: 'label.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
  await page.waitForURL(new RegExp(`#/positions/${inv.id}`));
  assert.equal(await page.evaluate(() => typeof window.jsQR), 'function', 'built-in reader loaded on demand');
  // A photo without a code says so.
  await page.goto(`${base}#/scan`);
  await page.waitForSelector('input[data-change="scanPhoto"]', { state: 'attached' });
  const blank = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 200, 200); return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('input[data-change="scanPhoto"]', { name: 'blank.png', mimeType: 'image/png', buffer: Buffer.from(blank, 'base64') });
  await page.waitForSelector('#scan-msg:has-text("No QR code found")');
  assert.deepEqual(errors, []);
  await ctx.close(); await browser.close();
});

test('scan: the live camera reads a label and opens the record', async () => {
  // The fake camera file is a launch option, so the label carries a stable asset ID (seed numbering), not a generated record id.
  const video = qrVideo(`${base}#/q/INV-000012`);
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] });
  browsers.push(browser);
  const { ctx, page, errors } = await session(browser, () => { delete window.BarcodeDetector; });
  const unit = await page.evaluate(() => window.__app.repo.all('equipment').find((e) => e.assetCode === 'INV-000012').id);
  await page.goto(`${base}#/scan`);
  await page.click('button[data-action="camera"]');
  await page.waitForURL(new RegExp(`#/units/${unit}`), { timeout: 20000 });
  assert.deepEqual(errors, []);
  await ctx.close(); await browser.close();
});
