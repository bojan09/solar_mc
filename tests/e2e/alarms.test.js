import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, navTo, switchUser } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

test('alarms: import a FusionSolar-style export (title line, mapping check), faults from major alarms, review the rest; dashboard counts them', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await signIn(page);
  const { sn, inv } = await page.evaluate(() => {
    const r = window.__app.repo; const e = r.all('equipment').find((x) => x.serial && x.status === 'operational' && x.assetCode?.startsWith('INV'));
    const i = r.all('installations').find((x) => x.equipmentId === e.id && !x.to); return { sn: e.serial, inv: r.get('positions', i.positionId).code };
  });
  await navTo(page, '#/alarms');
  await page.waitForSelector('text=No alarms yet');
  const csv = `Alarm list exported\n\nPlant Name,Device Name,ESN,Alarm ID,Alarm Name,Severity,Occurrence Time,Clearance Time\nSK01,Inv-7,${sn},2064,Abnormal residual current,Major,2026-12-08 09:12:00,\nSK01,Inv-7,${sn},2086,External fan abnormal,Minor,2026-12-08 08:00:00,2026-12-08 08:30:00\nSK01,Ghost,NOPE-1,2001,High string input voltage,Major,2026-12-08 07:00:00,\n`;
  await page.setInputFiles('input[data-change="almFile"]', { name: 'fusionsolar-alarms.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.waitForSelector('dialog[open] h2:has-text("Check the columns")');
  assert.match(await page.textContent('dialog[open]'), /FusionSolar · 3 row\(s\)/);
  assert.equal(await page.inputValue('#f-m_serial'), '2');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("3 new alarm(s): 1 fault(s) created")');
  // The major alarm on the known inverter is a fault; the unknown device and the minor alarm wait for review.
  await page.click('button[data-chip="all"]');
  await page.waitForSelector(`#alarms tr:has-text("Abnormal residual current") a[href^="#/faults/"]`);
  assert.ok(await page.isVisible(`#alarms tr:has-text("Abnormal residual current") a:has-text("${inv}")`));
  await page.click('button[data-chip="review"]');
  await page.waitForSelector('#alarms tr:has-text("Unknown device")');
  // Assign the unknown device, then turn it into a fault.
  await page.click('#alarms tr:has-text("High string input voltage") button[data-action="almAssign"]');
  await page.selectOption('#f-positionId', { index: 1 });
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Device assigned")');
  await page.click('#alarms tr:has-text("High string input voltage") button[data-action="almFault"]');
  await page.waitForSelector('.toast:has-text("Fault created from the alarm")');
  // Dismiss the fan warning with a reason.
  await page.click('#alarms tr:has-text("External fan abnormal") button[data-action="almDismiss"]');
  await page.fill('#f-reason', 'Fan already replaced');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('text=No alarms in this view.');
  // Same file again: nothing new.
  await page.setInputFiles('input[data-change="almFile"]', { name: 'fusionsolar-alarms.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("0 new alarm(s)")');
  // Demo alarms put a review item on the dashboard.
  await page.click('button[data-action="almDemo"]');
  await page.goto(`${base}#/`);
  await page.waitForSelector('.attn-card a[href="#/alarms?status=review"]');
  // A viewer sees the list but no import or review buttons.
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/alarms`);
  await page.waitForSelector('#alarms');
  assert.equal(await page.locator('input[data-change="almFile"]').count(), 0);
  assert.equal(await page.locator('button[data-action="almFault"], button[data-action="almDismiss"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
