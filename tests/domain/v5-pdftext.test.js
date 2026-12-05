import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pdfText } from '../../js/core/pdfText.js';
import { tinyPdf } from '../../js/seed/documents.js';
import { loadFont, PdfDoc } from '../../js/core/pdfDoc.js';
import { scanText } from '../../js/domain/pdfScan.js';
import { fixture } from './fixture.js';

const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

test('PDF text: plain content streams are read; non-PDF and empty PDFs are reported, not guessed', async () => {
  const r = await pdfText(bytes(tinyPdf(['SK01-A-INV01 HV21967511624', 'Second (line)'])));
  assert.equal(r.ok, true);
  assert.deepEqual(r.lines, ['SK01-A-INV01 HV21967511624', 'Second (line)']);
  assert.equal((await pdfText(bytes('hello'))).reason, 'not_pdf');
  assert.equal((await pdfText(bytes(tinyPdf([])))).reason, 'no_text');
});

test('PDF text: compressed Identity-H text with a ToUnicode map (as the app’s own reports) is read, Cyrillic included', async () => {
  const reg = readFileSync(new URL('../../fonts/LiberationSans-Regular.ttf', import.meta.url)), bold = readFileSync(new URL('../../fonts/LiberationSans-Bold.ttf', import.meta.url));
  const doc = new PdfDoc({ regular: loadFont(new Uint8Array(reg), 'Regular'), bold: loadFont(new Uint8Array(bold), 'Bold'), title: 'Регистар', company: 'Сонце' });
  doc.title('Регистар на опрема');
  doc.paragraph('Инвертор SK01-A-INV01 сериски HV21967511624');
  const r = await pdfText(await doc.build());
  assert.equal(r.ok, true);
  assert.match(r.text.replace(/\s+/g, ' '), /SK01-A-INV01/);
  assert.match(r.text, /Регистар/);
});

test('scan: codes and serials in the text are matched to the register; unknown serial-like values are listed, nothing is created', async () => {
  const f = await fixture();
  const inv = f.repo.all('positions').find((p) => p.kind === 'inverter');
  const eq = f.repo.all('equipment').find((e) => e.serial);
  const before = f.repo.all('equipment').length;
  const s = scanText(f.repo, `Inverter ${inv.code} serial ${eq.serial}; spare XX99ZZ12345; page 12`);
  assert.deepEqual(s.positions.map((p) => p.id), [inv.id]);
  assert.deepEqual(s.units.map((u) => u.id), [eq.id]);
  assert.deepEqual(s.unknown, ['XX99ZZ12345']);
  assert.equal(f.repo.all('equipment').length, before);
});
