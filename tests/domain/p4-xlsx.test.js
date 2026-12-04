import test from 'node:test';
import assert from 'node:assert/strict';
import { buildXlsx, sheetNames, XLSX_MAX_ROWS } from '../../js/core/xlsxWrite.js';
import { readXlsx } from '../../js/core/xlsx.js';

const read = async (bytes, opts) => readXlsx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), opts);

test('round trip: text (Cyrillic, markup characters), numbers and dates survive in two sheets', async () => {
  const cols = [{ label: 'Код', key: 'code' }, { label: 'Моќност kW', key: 'kw', type: 'number' }, { label: 'Датум', key: 'on', type: 'date' }];
  const bytes = await buildXlsx([
    { name: 'Опрема', columns: cols, rows: [{ code: 'SK01-INV <01> & "A"', kw: 110.5, on: '2026-03-15' }, { code: 'ѓѕјљњќџ', kw: 0, on: '' }, ['arr', 7, '2024-02-29']] },
    { name: 'Second', columns: [{ label: 'x', key: 'x' }], rows: [{ x: 'only' }] },
  ], { title: 'Test', creator: 'SolarOps' });
  const a = await read(bytes);
  assert.deepEqual(a[0], ['Код', 'Моќност kW', 'Датум']);
  assert.deepEqual(a[1], ['SK01-INV <01> & "A"', '110.5', '2026-03-15']);
  assert.deepEqual(a[2].slice(0, 2), ['ѓѕјљњќџ', '0']);
  assert.ok(!a[2][2], 'an empty date stays empty');
  assert.deepEqual(a[3], ['arr', '7', '2024-02-29'], 'array rows follow column order; leap day kept');
  const b = await read(bytes, { sheet: 1 });
  assert.deepEqual(b, [['x'], ['only']]);
});

test('file is a real compressed workbook: signature, content types, smaller than its XML', async () => {
  const rows = Array.from({ length: 2000 }, (_, i) => ({ code: `ROW-${i}`, v: i }));
  const bytes = await buildXlsx([{ name: 'r', columns: [{ label: 'code', key: 'code' }, { label: 'v', key: 'v', type: 'number' }], rows }]);
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const text = new TextDecoder('latin1').decode(bytes);
  for (const n of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', '_rels/.rels']) assert.ok(text.includes(n), n);
  assert.ok(bytes.length < 2000 * 40, `compressed (${bytes.length} bytes)`);
  assert.equal((await read(bytes)).length, 2001);
});

test('sheet names are valid and unique; empty input and oversized sheets are refused', async () => {
  assert.deepEqual(sheetNames(['a/b:c*d?', 'A/B:C*D?', 'x'.repeat(40), '']), ['a b c d', 'A B C D 2', 'x'.repeat(31), 'Sheet4']);
  await assert.rejects(() => buildXlsx([]), { code: 'no_sheets' });
  await assert.rejects(() => buildXlsx([{ name: 'big', columns: [{ label: 'a', key: 'a' }], rows: { length: XLSX_MAX_ROWS + 1 } }]), { code: 'too_many_rows' });
});

test('performance: 19,000 rows × 12 columns build in a few seconds and read back', async () => {
  const columns = Array.from({ length: 12 }, (_, i) => ({ label: `c${i}`, key: `c${i}`, type: i % 3 === 2 ? 'number' : 'text' }));
  const rows = Array.from({ length: 19000 }, (_, r) => Object.fromEntries(columns.map((c, i) => [c.key, i % 3 === 2 ? r + i : `v${r}-${i}`])));
  const t0 = performance.now();
  const bytes = await buildXlsx([{ name: 'big', columns, rows }]);
  const ms = performance.now() - t0;
  assert.ok(ms < 8000, `${ms.toFixed(0)} ms`);
  const back = await read(bytes);
  assert.equal(back.length, 19001);
  assert.equal(back[19000][0], 'v18999-0');
});
