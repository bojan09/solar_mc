import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { fixture } from './fixture.js';
import { resolveQr, extractId, tokenFor, qrBase, qrTargetUrl, validQrBase, printIndex } from '../../js/domain/qr.js';
import { paginate, perPage, LAYOUTS, labelFor } from '../../js/domain/labels.js';
import { buildPdf, mmToPt } from '../../js/core/pdf.js';
import { buildZip, crc32 } from '../../js/core/zip.js';
import * as H from '../../js/domain/hierarchy.js';

test('QR identity: units by asset ID (any case), positions by id, old eq_ URLs still resolve; stable across moves', async () => {
  const { repo, d, admin } = await fixture();
  const e = repo.all('equipment').find((x) => x.assetCode && H.currentPosition(repo, x.id));
  assert.equal(tokenFor('equipment', e), e.assetCode);
  assert.equal(resolveQr(repo, e.assetCode.toLowerCase()).record.id, e.id);
  assert.equal(resolveQr(repo, e.id).record.id, e.id);
  assert.equal(resolveQr(repo, extractId(`https://old.example/app/#/q/${e.id}`)).record.id, e.id);
  const pos = repo.all('positions').find((p) => p.kind === 'inverter');
  assert.equal(resolveQr(repo, tokenFor('position', pos)).type, 'position');
  assert.equal(resolveQr(repo, 'NOPE-1'), null);
  const url = qrTargetUrl({}, 'https://app.example/x/?a=1#/sites', 'equipment', e);
  assert.equal(url, `https://app.example/x/#/q/${e.assetCode}`);
  assert.equal(qrTargetUrl({ qrBaseUrl: 'https://qr.example.mk/' }, 'https://app/', 'equipment', e), `https://qr.example.mk/#/q/${e.assetCode}`);
  assert.equal(qrBase({}, 'https://a/b#/c'), 'https://a/b');
  // Moving the unit keeps the token.
  const free = repo.all('positions').find((p) => p.kind === 'module' && !H.currentEquipment(repo, p.id));
  const mod = repo.all('equipment').find((x) => x.assetCode && H.currentPosition(repo, x.id)?.kind === 'module');
  if (free) {
    assert.ok(d.dispatch('equipment.transfer', { equipmentId: mod.id, toPositionId: free.id, reason: 'test' }, admin).ok);
    assert.equal(resolveQr(repo, tokenFor('equipment', repo.get('equipment', mod.id))).record.id, mod.id);
  }
});

test('QR address validation', () => {
  for (const ok of ['', 'https://qr.example.mk/', 'https://a.b/c', 'http://localhost:8080/']) assert.ok(validQrBase(ok), ok);
  for (const bad of ['ftp://x', 'http://example.com', 'https://a/#/q', 'javascript:alert(1)', 'not a url']) assert.ok(!validQrBase(bad), bad);
});

test('layouts paginate into the right slots', () => {
  assert.equal(perPage('a4_24'), 24);
  const pages = paginate(Array.from({ length: 50 }, (_, i) => i), 'a4_24');
  assert.equal(pages.length, 3);
  assert.equal(pages[2].length, 2);
  const last = pages[0][23];
  assert.ok(last.x + last.w <= 210 + 1e-9 && last.y + last.h <= 297 + 1e-9);
  const big = paginate([1, 2, 3], 'a4_10')[0][2];
  assert.deepEqual([big.x, big.y], [5.9, 63]);
  assert.equal(paginate([1, 2], 'single_50x30').length, 2);
  for (const L of Object.values(LAYOUTS)) assert.ok(L.origin[0] * 2 + L.cols * L.label[0] <= L.page[0] + 0.01 && L.origin[1] * 2 + L.rows * L.label[1] <= L.page[1] + 0.01);
});

test('label content: unit shows asset ID, serial, model, plant · position', async () => {
  const { repo } = await fixture();
  const e = repo.all('equipment').find((x) => H.currentPosition(repo, x.id)?.kind === 'inverter');
  const l = labelFor(repo, 'equipment', e, { company: 'Co' });
  assert.equal(l.title, e.assetCode);
  assert.match(l.line1, new RegExp(e.serial));
  assert.ok(l.line3.startsWith(H.siteOf(repo, H.currentPosition(repo, e.id).id).code));
  const site = repo.all('positions').find((p) => p.kind === 'site');
  assert.equal(labelFor(repo, 'position', site, { kindLabel: () => 'Plant' }).title, site.code);
});

test('PDF writer: valid structure, xref offsets, page count, image decompresses', async () => {
  const gray = new Uint8Array(20 * 10).fill(255); gray[0] = 0;
  const pdf = await buildPdf([{ wPt: mmToPt(50), hPt: mmToPt(30), width: 20, height: 10, gray }, { wPt: 100, hPt: 50, width: 20, height: 10, gray }], { title: 'T (x)' });
  const s = Buffer.from(pdf).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'));
  assert.match(s, /\/Count 2/);
  const xref = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.ok(s.slice(xref).startsWith('xref'));
  const offs = [...s.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.ok(s.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  const m = /\/Length (\d+) >>\nstream\n/.exec(s.slice(s.indexOf('/Subtype /Image')));
  const start = s.indexOf('/Subtype /Image') + m.index + m[0].length;
  const raw = inflateSync(Buffer.from(pdf.subarray(start, start + Number(m[1]))));
  assert.equal(raw.length, 200);
  assert.equal(raw[0], 0);
});

test('ZIP writer: CRC-32 and stored entries', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = buildZip([{ name: 'a.png', data: new Uint8Array([1, 2, 3]) }, { name: 'б.png', data: new Uint8Array([4]) }]);
  const b = Buffer.from(z);
  assert.equal(b.readUInt32LE(0), 0x04034b50);
  const end = b.length - 22;
  assert.equal(b.readUInt32LE(end), 0x06054b50);
  assert.equal(b.readUInt16LE(end + 10), 2);
  assert.equal(b.readUInt32LE(14), crc32(new Uint8Array([1, 2, 3])));
});

test('qr.generate records history; reprint needs a reason; the Owner prints; technician and viewer may not', async () => {
  const { repo, d, admin } = await fixture();
  const tech = admin, viewer = repo.get('users', 'usr_v1');
  assert.equal(d.dispatch('qr.generate', { targets: [], format: 'pdf' }, repo.get('users', 'usr_e1')).error, 'forbidden', 'technicians do not generate labels');
  const invs = repo.all('positions').filter((p) => p.kind === 'inverter').slice(0, 3);
  const unit = repo.all('equipment').find((e) => e.assetCode);
  const targets = [...invs.map((p) => ({ type: 'position', id: p.id })), { type: 'equipment', id: unit.id }];
  const r = d.dispatch('qr.generate', { targets, format: 'pdf', layout: 'a4_24' }, tech);
  assert.ok(r.ok, r.error);
  assert.equal(r.result.number, 'QR-000001');
  assert.equal(r.result.items.find((x) => x.type === 'equipment').token, unit.assetCode);
  assert.equal(printIndex(repo).get(`equipment:${unit.id}`).count, 1);
  const again = d.dispatch('qr.generate', { targets: [targets[0], { type: 'position', id: repo.all('positions').find((p) => p.kind === 'block').id }], format: 'pdf', layout: 'a4_10' }, tech);
  assert.equal(again.error, 'reprint_reason_required');
  assert.deepEqual(again.details, [targets[0].id]);
  assert.equal(d.dispatch('qr.generate', { targets: [targets[0]], format: 'png', reason: { code: 'other' } }, tech).error, 'reason_required');
  const ok = d.dispatch('qr.generate', { targets: [targets[0]], format: 'png', reason: { code: 'damaged', note: 'hail' } }, tech);
  assert.ok(ok.ok);
  const rec = repo.get('qrPrints', ok.result.id);
  assert.deepEqual([rec.reprints, rec.reason.code], [1, 'damaged']);
  assert.ok(repo.all('audit').some((a) => a.action === 'qr.generate' && a.summary.key === 'audit.qr.reprint' && a.entityId === targets[0].id));
  assert.equal(d.dispatch('qr.generate', { targets, format: 'pdf', layout: 'a4_24' }, viewer).error, 'forbidden');
  assert.equal(d.dispatch('qr.generate', { targets: [], format: 'pdf' }, admin).error, 'qr_empty');
  assert.equal(d.dispatch('qr.generate', { targets: [targets[0], targets[0]], format: 'pdf', reason: { code: 'lost' } }, admin).error, 'duplicate');
  assert.equal(d.dispatch('qr.generate', { targets: [{ type: 'equipment', id: invs[0].id }], format: 'pdf' }, admin).error, 'not_found');
});

test('org.setQrBase: configure only, validated, audited', async () => {
  const { repo, d, admin } = await fixture();
  const mm = repo.get('users', 'usr_mm1');
  assert.equal(d.dispatch('org.setQrBase', { url: 'https://qr.example.mk/' }, mm).error, 'forbidden');
  assert.equal(d.dispatch('org.setQrBase', { url: 'http://evil.example' }, admin).error, 'invalid_url');
  assert.ok(d.dispatch('org.setQrBase', { url: 'https://qr.example.mk/' }, admin).ok);
  assert.equal(repo.all('orgs')[0].settings.qrBaseUrl, 'https://qr.example.mk/');
});
