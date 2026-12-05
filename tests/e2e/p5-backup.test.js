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
import { readFile } from 'node:fs/promises';

const submit = (page) => page.click('dialog[open] button[type="submit"]');
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`, { timeout: 60000 });
const download = async (page, click) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), click()]);
  return { name: dl.suggestedFilename(), buf: await readFile(await dl.path()) };
};

test('owner: create, verify and list a backup; the file is a real zip with the manifest', async () => {
  const { page, ctx, errors } = await open();
  await page.click('.sidebar a[href="#/backups"]');
  await page.waitForSelector('h1:has-text("Backup & restore")');
  const dl = await download(page, async () => { await page.click('button[data-action="bkCreate"]'); await submit(page); });
  assert.match(dl.name, /^solarops-backup-\d{8}-\d{4}\.zip$/);
  assert.equal(dl.buf.slice(0, 2).toString('latin1'), 'PK');
  assert.ok(dl.buf.length > 100000);
  await toast(page, 'created, verified and downloaded');
  await page.waitForSelector('table.dt tbody tr:has-text("BK-000001")');
  const row = await page.textContent('table.dt tbody tr');
  assert.match(row, /Verified/);
  assert.match(row, /Kept here/);
  const rec = await ev(page, () => { const b = window.__app.repo.all('backups')[0]; return [b.type, b.status, b.encrypted, b.verification.checks.map((c) => c.key).join(), b.manifest.totalRecords > 20000]; });
  assert.deepEqual(rec, ['backup', 'verified', false, 'file,hashes,counts,schema,migrate,integrity,documents,admin', true]);
  await page.click('table.dt tbody tr a:has-text("BK-000001")');
  await page.waitForSelector('h1:has-text("BK-000001")');
  assert.ok(await page.isVisible('.bak-checks'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('passphrase: mismatch refused, encrypted file cannot be opened without it, wrong passphrase fails, right one verifies', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/backups`);
  await page.waitForSelector('button[data-action="bkCreate"]');
  await page.click('button[data-action="bkCreate"]');
  await page.fill('#f-passphrase', 'correct horse battery');
  await page.fill('#f-again', 'something else here');
  await submit(page);
  await toast(page, 'passphrases differ');
  assert.equal(await ev(page, () => window.__app.repo.count('backups')), 0);
  await page.click('button[data-action="bkCreate"]');
  await page.fill('#f-passphrase', 'correct horse battery');
  await page.fill('#f-again', 'correct horse battery');
  const dl = await download(page, () => submit(page));
  assert.match(dl.name, /\.sobk$/);
  assert.equal(dl.buf.slice(0, 5).toString('latin1'), 'SOBK1');
  assert.ok(!dl.buf.includes(Buffer.from('manifest.json')), 'nothing readable inside');
  await toast(page, 'created, verified');
  await page.waitForSelector('tr:has-text("BK-000001"):has-text("Encrypted")');
  await page.click('button[data-action="bkVerify"]');
  await page.fill('#f-passphrase', 'wrong passphrase!');
  await submit(page);
  await toast(page, 'has problems');
  await page.click('button[data-action="bkVerify"]');
  await page.fill('#f-passphrase', 'correct horse battery');
  await submit(page);
  await toast(page, 'passed all checks');
  const recs = await ev(page, () => window.__app.repo.all('backups').map((b) => [b.type, b.verification?.ok]));
  assert.deepEqual(recs, [['backup', true], ['verify', false], ['verify', true]]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('restore: PIN and confirmation required; a safety backup is made; data and relationships come back; logs are kept', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/backups`);
  await page.waitForSelector('button[data-action="bkCreate"]');
  const first = await download(page, async () => { await page.click('button[data-action="bkCreate"]'); await submit(page); });
  await toast(page, 'created, verified');
  const before = await ev(page, () => {
    const r = window.__app.repo;
    const st = r.all('positions').find((p) => p.code === 'SK01-TR1');
    return { part: r.all('parts')[0].id, partName: r.all('parts')[0].name, links: r.all('connections').filter((c) => c.toId === st.id && !c.to).length, wos: r.count('workOrders') };
  });
  // Damage the data.
  await ev(page, ({ part }) => {
    const a = window.__app, r = a.repo;
    r.remove('parts', part);
    const st = r.all('positions').find((p) => p.code === 'SK01-TR1');
    for (const c of r.all('connections').filter((x) => x.toId === st.id && !x.to).slice(0, 4)) a.run('connection.end', { connectionId: c.id, reason: 'oops' });
    a.run('wo.create', { positionId: r.all('positions').find((p) => p.kind === 'inverter').id, title: 'After backup', description: 'x', type: 'corrective' });
  }, before);
  const auditBefore = await ev(page, () => window.__app.repo.count('audit'));
  // Wrong PIN: refused, nothing changes.
  await page.click('tr:has-text("BK-000001") button[data-action="bkRestoreStored"]');
  await page.waitForSelector('dialog[open] .bak-checks');
  assert.ok(await page.isVisible('dialog[open] :text("parts")'), 'the change summary lists what differs');
  await page.fill('#f-pin', '9999');
  await page.fill('#f-confirm', 'RESTORE');
  await download(page, () => submit(page)).catch(() => null);
  await page.waitForSelector('.toast:has-text("PIN is not correct")', { timeout: 60000 });
  assert.equal(await ev(page, (p) => window.__app.repo.get('parts', p), before.part), null, 'wrong PIN restored nothing');
  // Right PIN: safety backup + restore.
  await page.click('tr:has-text("BK-000001") button[data-action="bkRestoreStored"]');
  await page.waitForSelector('dialog[open] .bak-checks');
  await page.fill('#f-pin', '1234');
  await page.fill('#f-confirm', 'RESTORE');
  await submit(page);
  await toast(page, 'completed');
  const after = await ev(page, ({ part }) => {
    const r = window.__app.repo;
    const st = r.all('positions').find((p) => p.code === 'SK01-TR1');
    return { part: r.get('parts', part)?.name, links: r.all('connections').filter((c) => c.toId === st.id && !c.to).length, wos: r.count('workOrders'), audit: r.count('audit'),
      bk: r.all('backups').map((b) => [b.number, b.type, b.status]), files: r.count('backupFiles') };
  }, before);
  assert.equal(after.part, before.partName, 'deleted part is back');
  assert.equal(after.links, before.links, 'station links are back');
  assert.equal(after.wos, before.wos, 'the work order made after the backup is gone');
  assert.ok(after.audit > auditBefore, 'audit log kept and extended');
  assert.deepEqual(after.bk.filter((b) => b[1] === 'restore').map((b) => b[2]), ['restored']);
  assert.ok(after.bk.filter((b) => b[1] === 'backup').length >= 2, 'a safety backup was created');
  assert.equal(first.buf.slice(0, 2).toString('latin1'), 'PK');
  await page.waitForSelector('h1:has-text("Backup & restore")');
  await page.waitForSelector('.pill:has-text("History intact"), .badge:has-text("History intact")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('restore from an uploaded file; a damaged or foreign file is refused with the failed checks', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/backups`);
  await page.waitForSelector('button[data-action="bkCreate"]');
  const dl = await download(page, async () => { await page.click('button[data-action="bkCreate"]'); await submit(page); });
  await toast(page, 'created, verified');
  const dmg = Buffer.from(dl.buf);
  dmg[Math.floor(dmg.length / 2)] ^= 0xff;
  await page.setInputFiles('input[data-change="bkFileRestore"]', { name: 'damaged.zip', mimeType: 'application/zip', buffer: dmg });
  await page.waitForSelector('dialog[open] :text("cannot be restored")');
  assert.ok(await page.isVisible('dialog[open] .badge-danger'));
  await page.click('dialog[open] button[data-dlg="cancel"]');
  await page.setInputFiles('input[data-change="bkFileRestore"]', { name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip at all, just text') });
  await page.waitForSelector('dialog[open] :text("cannot be restored")');
  await page.click('dialog[open] button[data-dlg="cancel"]');
  const verifies = await ev(page, () => window.__app.repo.all('backups').filter((b) => b.type === 'verify').map((b) => b.status));
  assert.deepEqual(verifies, ['failed', 'failed'], 'both attempts are in the history');
  await page.setInputFiles('input[data-change="bkFileRestore"]', { name: dl.name, mimeType: 'application/zip', buffer: dl.buf });
  await page.waitForSelector('dialog[open] :text("equals the current data")');
  await page.click('dialog[open] button[data-dlg="cancel"]');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('technician and viewer: no backup pages; creating can be granted, restoring cannot', async () => {
  const t = await open({}, { user: 'usr_e1' });
  assert.equal(await t.page.isVisible('.sidebar a[href="#/backups"]'), false);
  await t.page.goto(`${base}#/backups`);
  await t.page.waitForSelector('.empty-state[role="alert"]');
  await t.ctx.close();
  const o = await open();
  await o.page.evaluate(() => window.__app.run('employee.setOverrides', { userId: 'usr_e1', overrides: { createBackup: true } }));
  const refused = await o.page.evaluate(() => window.__app.run('employee.setOverrides', { userId: 'usr_e1', overrides: { restoreBackup: true } }));
  assert.equal(refused.error, 'not_delegable');
  await o.page.click('[data-menu="user"]');
  await o.page.click('[data-action="signOut"]');
  await signIn(o.page, 'usr_e1');
  await o.page.goto(`${base}#/backups`);
  await o.page.waitForSelector('button[data-action="bkCreate"]');
  assert.equal(await o.page.locator('button[data-action="bkRestoreStored"], input[data-change="bkFileRestore"]').count(), 0, 'no restore controls');
  assert.ok(await o.page.isVisible(':text("reserved for the Owner")'));
  const r = await o.page.evaluate(() => window.__app.run('backup.restore', { collections: {}, pin: '1234', confirm: 'RESTORE', preRestoreId: 'x' }));
  assert.equal(r.error, 'forbidden');
  await o.ctx.close();
});

test('Import & export history: filters, detail with counts, retained file, error report, record integrity', async () => {
  const { page, ctx, errors } = await open();
  // One export (with a retained file) and one failed import.
  await page.goto(`${base}#/export`);
  await page.waitForSelector('button[data-action="exDownload"]');
  await download(page, () => page.click('button[data-action="exDownload"]'));
  await toast(page, 'recorded');
  await ev(page, () => window.__app.dispatcher.dispatch('import.fail', { kind: 'units', fileName: 'bad.csv', total: 3, errors: [{ row: 2, ref: 'X-1', reason: 'serial: required' }, { row: 3, ref: 'X-2', reason: 'model: unknown model' }] }, window.__app.user));
  await page.click('.sidebar a[href="#/history"]');
  await page.waitForSelector('h1:has-text("Import & export history")');
  await page.waitForSelector('table.dt tbody tr');
  assert.equal(await page.locator('table.dt tbody tr').count(), 2);
  assert.ok(await page.isVisible('.pill:has-text("History intact"), .badge:has-text("History intact")'));
  await page.selectOption('#hf-type', 'import');
  await page.waitForFunction(() => document.querySelectorAll('table.dt tbody tr').length === 1);
  await page.click('table.dt a.mono');
  await page.waitForSelector('h1:has-text("OP-000002")');
  assert.ok(await page.isVisible('.pill:has-text("Failed"), .badge:has-text("Failed")'));
  assert.ok(await page.isVisible('h2:has-text("Errors (2)")'));
  assert.ok(await page.isVisible('td:has-text("model: unknown model")'));
  assert.ok(await page.isVisible(':text("This record is unchanged")'));
  const csv = await download(page, () => page.click('button[data-action="histErrors"]'));
  assert.match(csv.name, /OP-000002-errors\.csv/);
  assert.match(csv.buf.toString('utf8'), /serial: required/);
  await page.goto(`${base}#/history`);
  await page.waitForSelector('table.dt a.mono:has-text("OP-000001")');
  await page.click('table.dt a.mono:has-text("OP-000001")');
  await page.waitForSelector('h1:has-text("OP-000001")');
  const file = await download(page, () => page.click('button[data-action="histDownload"]'));
  assert.match(file.name, /\.xlsx$/);
  // A tampered record is flagged (the chain and the record page both say so).
  await ev(page, () => { const r = window.__app.repo; const o = r.all('operations')[0]; r.put('operations', { ...o, counts: { ...o.counts, processed: 1 } }); });
  await page.goto(`${base}#/history`);
  await page.waitForSelector('.pill:has-text("History changed"), .badge:has-text("History changed")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('history needs its own permission and nobody can edit a record through the actions', async () => {
  const t = await open({}, { user: 'usr_e1' });
  assert.equal(await t.page.isVisible('.sidebar a[href="#/history"]'), false);
  await t.page.goto(`${base}#/history`);
  await t.page.waitForSelector('.empty-state[role="alert"]');
  const r = await ev(t.page, () => window.__app.run('op.delete', { id: 'x' }));
  assert.equal(r.error, 'unknown_action');
  await t.ctx.close();
});

test('Macedonian phone: backup and history pages fit the screen', async () => {
  const { page, ctx, errors } = await open(PHONE, { lang: 'mk' });
  await page.goto(`${base}#/backups`);
  await page.waitForSelector('h1:has-text("Резервна копија и враќање")');
  await page.waitForTimeout(200);
  for (const hash of ['#/backups', '#/history']) {
    await page.goto(`${base}${hash}`);
    await page.waitForSelector('h1');
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `overflow ${overflow} at ${hash}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
