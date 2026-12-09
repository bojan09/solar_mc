// RFC 4180 CSV reader/writer. Delimiter is detected (`,` `;` tab): Macedonian Excel exports use `;`.
export const MAX_ROWS = 20000;

// V5.3: looks at the first 10 non-empty lines (portal exports often start with a title line that has no separators).
export function detectDelimiter(text) {
  const lines = text.slice(0, 16384).split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let best = ',', n = -1;
  for (const d of [',', ';', '\t']) {
    let most = 0;
    for (const line of lines) {
      let c = 0, q = false;
      for (const ch of line) { if (ch === '"') q = !q; else if (!q && ch === d) c++; }
      most = Math.max(most, c);
    }
    if (most > n) { n = most; best = d; }
  }
  return best;
}

// Returns string[][] (rows of cells). Blank lines are dropped.
export function parseCsv(input, { delimiter } = {}) {
  const text = String(input).replace(/^﻿/, '');
  const d = delimiter || detectDelimiter(text);
  const rows = [];
  let row = [], cell = '', q = false;
  const end = () => { row.push(cell); cell = ''; };
  const push = () => { end(); if (row.some((c) => c.trim() !== '')) rows.push(row); row = []; if (rows.length > MAX_ROWS + 1) throw Object.assign(new Error('too_many_rows'), { code: 'too_many_rows' }); };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === d) end();
    else if (ch === '\n') push();
    else if (ch === '\r') { if (text[i + 1] !== '\n') push(); }
    else cell += ch;
  }
  if (cell !== '' || row.length) push();
  return rows;
}

const esc = (v, d) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /["\r\n]/.test(s) || s.includes(d) ? `"${s.replace(/"/g, '""')}"` : s;
};
// Leading BOM so Excel opens UTF-8 (Cyrillic) correctly.
export const toCsv = (rows, d = ';') => `﻿${rows.map((r) => r.map((v) => esc(v, d)).join(d)).join('\r\n')}\r\n`;
