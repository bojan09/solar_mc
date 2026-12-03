import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.qrcode = require('../../js/vendor/qrcode.js');
const { qrMatrix, qrSvgString } = await import('../../js/ui/components/qr.js');

test('QR for a record URL is a valid square matrix with finder patterns', () => {
  const { n, dark } = qrMatrix('https://ops.example/index.html#/q/pos_01KDZ4R2W9ABCDEFGHJKMNPQRS');
  assert.ok(n >= 21 && (n - 17) % 4 === 0, String(n));
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    assert.equal(dark(r, c), true);
    assert.equal(dark(r + 1, c + 1), false);
    assert.equal(dark(r + 3, c + 3), true);
  }
});

test('SVG output escapes the label and has a white background', () => {
  const svg = qrSvgString('x', { label: '<INV01>' });
  assert.match(svg, /^<svg xmlns/);
  assert.ok(svg.includes('&lt;INV01&gt;'));
  assert.ok(svg.includes('fill="#fff"'));
});
