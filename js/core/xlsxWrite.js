// Minimal .xlsx writer (V2.5 P4). Sheets of typed columns → a compressed workbook. No dependencies.
// sheet: { name, columns: [{ label, key, type?: 'text'|'number'|'date', width? }], rows: [object | array] }
import { buildZip, crc32 } from './zip.js';

export const XLSX_MAX_ROWS = 1048575;
const enc = new TextEncoder();
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const dateSerial = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) + 25569 : null; };

async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function part(name, text) {
  const raw = enc.encode(text);
  return { name, data: await deflateRaw(raw), method: 8, usize: raw.length, crc: crc32(raw) };
}

// Valid, unique Excel sheet names (31 characters, no []:*?/\).
export function sheetNames(names) {
  const used = new Set();
  return names.map((n, i) => {
    let base = String(n || `Sheet${i + 1}`).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Sheet${i + 1}`;
    let name = base, k = 2;
    while (used.has(name.toLowerCase())) name = `${base.slice(0, 31 - String(k).length - 1)} ${k++}`;
    used.add(name.toLowerCase());
    return name;
  });
}

function sheetXml(sheet) {
  const cols = sheet.columns;
  const out = [];
  const widths = cols.map((c) => c.width || Math.min(48, Math.max(10, String(c.label).length + 2)));
  const cell = (r, c, v, type, style) => {
    if (v === null || v === undefined || v === '') return '';
    const ref = `${col(c)}${r}`;
    if (type === 'number' && Number.isFinite(Number(v))) return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${Number(v)}</v></c>`;
    if (type === 'date') { const n = dateSerial(v); if (n !== null) return `<c r="${ref}" s="2"><v>${n}</v></c>`; }
    return `<c r="${ref}"${style ? ` s="${style}"` : ''} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  out.push(`<dimension ref="A1:${col(Math.max(0, cols.length - 1))}${sheet.rows.length + 1}"/>`);
  out.push('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
  out.push(`<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>`);
  out.push(`<row r="1">${cols.map((c, i) => cell(1, i, c.label, 'text', 1)).join('')}</row>`);
  sheet.rows.forEach((row, ri) => {
    const r = ri + 2;
    const cells = cols.map((c, i) => cell(r, i, Array.isArray(row) ? row[i] : row[c.key], c.type || 'text', 0)).join('');
    out.push(`<row r="${r}">${cells}</row>`);
  });
  out.push('</sheetData>');
  if (sheet.rows.length) out.push(`<autoFilter ref="A1:${col(cols.length - 1)}${sheet.rows.length + 1}"/>`);
  out.push('</worksheet>');
  return out.join('');
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export async function buildXlsx(sheets, { title = '', creator = '' } = {}) {
  if (!sheets.length) throw Object.assign(new Error('no_sheets'), { code: 'no_sheets' });
  for (const s of sheets) if (s.rows.length > XLSX_MAX_ROWS) throw Object.assign(new Error('too_many_rows'), { code: 'too_many_rows' });
  const names = sheetNames(sheets.map((s) => s.name));
  const files = [];
  files.push(await part('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + `${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`));
  files.push(await part('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'));
  files.push(await part('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(creator)}</dc:creator></cp:coreProperties>`));
  files.push(await part('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`));
  files.push(await part('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`));
  files.push(await part('xl/styles.xml', STYLES));
  for (let i = 0; i < sheets.length; i++) files.push(await part(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheets[i])));
  return buildZip(files);
}
