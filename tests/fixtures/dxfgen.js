// Generated (synthetic) DXF drawings for tests: zones as closed polylines with a text label,
// tables either as block inserts with an ID attribute or as closed polylines with a text label.
export function dxf({ zones = [], tables = [], mode = 'insert', units = 6 }) {
  const L = [];
  const p = (c, v) => L.push(String(c), String(v));
  const rect = (layer, x, y, w, h) => { p(0, 'LWPOLYLINE'); p(8, layer); p(90, 4); p(70, 1); for (const [a, b] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) { p(10, a); p(20, b); } };
  const text = (layer, x, y, h, s) => { p(0, 'TEXT'); p(8, layer); p(10, x); p(20, y); p(40, h); p(1, s); };
  p(999, 'synthetic test drawing');
  p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$ACADVER'); p(1, 'AC1015'); p(9, '$INSUNITS'); p(70, units); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'BLOCKS');
  p(0, 'BLOCK'); p(8, '0'); p(2, 'PVTABLE'); p(70, 2); p(10, 0); p(20, 0);
  rect('0', 0, 0, 10, 4);
  p(0, 'LINE'); p(8, '0'); p(10, 5); p(20, 0); p(11, 5); p(21, 4);
  p(0, 'ATTDEF'); p(8, '0'); p(10, 1); p(20, 1); p(40, 1); p(1, ''); p(2, 'ID'); p(3, 'Table ID');
  p(0, 'ENDBLK'); p(8, '0');
  p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'ENTITIES');
  for (const z of zones) { rect('ZONES', z.x, z.y, z.w, z.h); text('LABELS', z.x + 1, z.y + z.h - 4, 3, z.label); }
  for (const t of tables) {
    if (mode === 'insert') {
      p(0, 'INSERT'); p(8, 'TABLES'); p(66, 1); p(2, 'PVTABLE'); p(10, t.x); p(20, t.y); p(41, 1); p(42, 1); p(50, t.rot || 0);
      p(0, 'ATTRIB'); p(8, 'TABLES'); p(10, t.x + 1); p(20, t.y + 1); p(40, 1); p(1, t.label); p(2, 'ID'); p(70, 0);
      p(0, 'SEQEND'); p(8, 'TABLES');
    } else {
      rect('TABLES', t.x, t.y, 10, 4);
      if (t.label) text('LABELS', t.x + 2, t.y + 1.5, 1, t.label);
    }
  }
  p(0, 'CIRCLE'); p(8, 'FENCE'); p(10, 0); p(20, 0); p(40, 2);
  p(0, 'HATCH'); p(8, 'FILL'); p(2, 'SOLID');
  p(0, 'ENDSEC'); p(0, 'EOF');
  return `${L.join('\r\n')}\r\n`;
}

// SK01-like layout from repo-independent lists: blocks → zones, strings → tables (labels without the plant prefix).
export function plantDxf(siteCode, strings, { mode = 'insert', extra = [] } = {}) {
  const blocks = [...new Set(strings.map((s) => s.split('-').slice(0, 2).join('-')))];
  const zones = blocks.map((b, i) => ({ x: i * 200, y: 0, w: 180, h: 400, label: `${b.slice(siteCode.length + 1)}-Z` }));
  const tables = [];
  strings.forEach((s) => {
    const bi = blocks.indexOf(s.split('-').slice(0, 2).join('-'));
    const k = tables.filter((t) => t.bi === bi).length;
    tables.push({ bi, x: bi * 200 + 10 + (k % 12) * 14, y: 10 + Math.floor(k / 12) * 8, label: `${s.slice(siteCode.length + 1)}-T` });
  });
  for (const e of extra) tables.push(e);
  return dxf({ zones, tables, mode });
}
