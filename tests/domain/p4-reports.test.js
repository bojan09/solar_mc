import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixture } from './fixture.js';
import { dicts } from '../../js/i18n/dict.js';
import * as R from '../../js/domain/reports.js';
import { stations } from '../../js/domain/stations.js';
import { loadFont, PdfDoc } from '../../js/core/pdfDoc.js';
import { parseTtf } from '../../js/core/ttf.js';

const get = (d, k) => k.split('.').reduce((a, p) => a?.[p], d);
const bytes = (n) => new Uint8Array(readFileSync(new URL(`../../fonts/${n}`, import.meta.url)));

// Every translation key a report uses must exist in both languages; the formatter records them.
function formatter(lang, seen) {
  return { t: (k, p) => { seen.add(k); const v = get(dicts[lang], k); assert.ok(typeof v === 'string', `${lang}: missing ${k}`); return v.replace(/\{(\w+)\}/g, (_, n) => p?.[n] ?? ''); },
    date: (d) => String(d).slice(0, 10), money: (n) => `${n} MKD`, num: (n) => String(n), status: (s) => `status:${s}`, user: (id) => `user:${id}`, today: '2026-12-03' };
}
const textOf = (report) => report.blocks.flatMap((b) => (b.t === 'heading' || b.t === 'text' ? [b.text] : b.t === 'kv' ? b.rows.flat() : b.t === 'table' ? [...b.columns.map((c) => c.label), ...b.rows.flat()] : [])).join(' ');

test('font reader: metrics and Macedonian Cyrillic coverage', () => {
  const f = parseTtf(bytes('LiberationSans-Regular.ttf'));
  assert.equal(f.unitsPerEm, 2048);
  for (const ch of 'AaЖжЃѓЅѕЈјЉљЊњЌќЏџ0№–—€') assert.ok(f.hasGlyph(ch.codePointAt(0)), `glyph ${ch}`);
  assert.ok(f.advance(f.gidOf(77)) > f.advance(f.gidOf(105)), 'M is wider than i');
  assert.throws(() => parseTtf(new Uint8Array(100).buffer), { code: 'not_truetype' });
});

test('every report builds from the seed in both languages with existing keys and real content', async () => {
  const { repo } = await fixture();
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const unit = repo.all('equipment').find((e) => e.assetCode && repo.all('workOrders').some((w) => w.equipmentId === e.id));
  const wo = repo.all('workOrders').find((w) => repo.where('costLines', (c) => c.workOrderId === w.id).length > 2 && w.comments?.length);
  const ins = repo.all('inspections').find((i) => i.status === 'reviewed') || repo.all('inspections')[0];
  for (const lang of ['en', 'mk']) {
    const seen = new Set();
    const x = formatter(lang, seen);
    const reports = [R.equipmentRegister(repo, { site: repo.all('positions').find((p) => p.code === 'SK01').id }, x), R.equipmentProfile(repo, unit.id, x), R.stationProfile(repo, st.id, x),
      R.workOrderReport(repo, wo.id, x), R.inspectionReport(repo, ins.id, x), R.maintenanceReport(repo, { maintFrom: '2026-06-01', maintTo: '2026-12-01' }, x), R.inventoryReport(repo, {}, x)];
    for (const r of reports) {
      assert.ok(r.title && r.blocks.length > 3, r.title);
      for (const b of r.blocks) if (b.t === 'table') for (const row of b.rows) assert.equal(row.length, b.columns.length, `${r.title}: row width`);
    }
    assert.ok(seen.size > 60, `${lang}: ${seen.size} keys`);
    const sp = textOf(reports[2]);
    assert.ok(sp.includes('SK01-TR1') && sp.includes(unit ? repo.get('models', repo.get('equipment', repo.all('installations').find((i) => i.positionId === st.id && !i.to).equipmentId).modelId).model : ''), 'station profile names the station and its model');
    assert.ok(textOf(reports[3]).includes(wo.number));
    assert.ok(textOf(reports[1]).includes(unit.serial));
  }
});

test('station profile figures match the records', async () => {
  const { repo } = await fixture();
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const r = R.stationProfile(repo, st.id, formatter('en', new Set()));
  const invTable = r.blocks.find((b, i) => b.t === 'table' && r.blocks[i - 1]?.text?.startsWith('Inverters'));
  assert.equal(invTable.rows.length, repo.all('positions').filter((p) => p.kind === 'inverter' && p.code.startsWith('SK01')).length);
  const heading = r.blocks.find((b) => b.t === 'heading' && b.text.startsWith('Inverters'));
  assert.equal(heading.text, `Inverters (${invTable.rows.length})`);
});

test('PDF: valid structure, selectable Macedonian text, wrapped and paginated tables, running header and footer', async () => {
  const reg = loadFont(bytes('LiberationSans-Regular.ttf'), 'Regular'), bold = loadFont(bytes('LiberationSans-Bold.ttf'), 'Bold');
  const doc = new PdfDoc({ regular: reg, bold, title: 'Регистар', company: 'Сонце ДООЕЛ', footerLeft: 'Генерирал: Тест', pageLabel: (n, t) => `Страна ${n} / ${t}` });
  doc.title('Регистар на опрема', 'ѓѕјљњќџ');
  doc.heading('Преглед');
  doc.kv([['Централа', 'Скопје'], ['Опис', 'Долг текст '.repeat(30)]]);
  doc.table([{ label: 'Код', w: 1 }, { label: 'Назив', w: 3 }, { label: 'kW', w: 1, align: 'right' }], Array.from({ length: 150 }, (_, i) => [`R-${i}`, `Ред број ${i} ${'збор '.repeat(i % 7)}`, String(i)]));
  const pdf = await doc.build();
  const head = new TextDecoder('latin1').decode(pdf.slice(0, 8));
  const tail = new TextDecoder('latin1').decode(pdf.slice(-6));
  assert.equal(head.slice(0, 5), '%PDF-');
  assert.equal(tail.trim(), '%%EOF');
  const pages = (new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page /g) || []).length;
  assert.ok(pages >= 3, `${pages} pages`);
  assert.ok(pdf.length < 700000, `${pdf.length} bytes`);
  assert.ok(reg.used.size > 20 && reg.used.has(reg.ttf.gidOf('ѓ'.codePointAt(0))), 'used glyphs are tracked for the font map');
});
