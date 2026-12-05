// V5: a site layout diagram generated from the recorded structure (blocks and inverters), as a DXF drawing with one
// marker per inverter, so selecting an inverter on the drawing opens its profile and shows its live status.
// It is labelled as generated from the records; it is not a surveyed drawing.
const BW = 150, IW = 56, IH = 28, GAP = 24, TOP = 44, VG = 22;

export function layoutDxf(positions, site) {
  const blocks = positions.filter((p) => p.parentId === site.id && p.kind === 'block').sort((a, b) => a.code.localeCompare(b.code));
  const invOf = (b) => positions.filter((p) => p.parentId === b.id && p.kind === 'inverter').sort((a, c) => a.code.localeCompare(c.code, undefined, { numeric: true }));
  const rows = Math.max(1, ...blocks.map((b) => Math.ceil(invOf(b).length / 2)));
  const H = TOP + rows * (IH + VG) + 20, W = blocks.length * (BW + GAP) + GAP;
  const out = ['0', 'SECTION', '2', 'ENTITIES'];
  const rect = (x, y, w, h, layer) => out.push('0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1', '10', x, '20', y, '10', x + w, '20', y, '10', x + w, '20', y + h, '10', x, '20', y + h);
  const text = (x, y, h, s) => out.push('0', 'TEXT', '8', 'TEXT', '10', x, '20', y, '40', h, '1', s);
  rect(0, 0, W, H + 30, 'FRAME');
  text(GAP, H + 12, 10, `${site.code} – распоред од евидентираната структура (не е геодетски цртеж)`);
  const markers = [];
  blocks.forEach((b, bi) => {
    const bx = GAP + bi * (BW + GAP);
    rect(bx, 10, BW, H - 10, 'BLOCK');
    text(bx + 6, H - 16, 10, b.code);
    invOf(b).forEach((inv, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = bx + 12 + col * (IW + 14), y = H - TOP - row * (IH + VG);
      rect(x, y - IH, IW, IH, 'INVERTER');
      markers.push({ inv, cx: x + IW / 2, cy: y - IH / 2 });
    });
  });
  out.push('0', 'ENDSEC', '0', 'EOF');
  // marker positions as fractions of the rendered drawing (same box and padding as the DXF renderer)
  const w = W, h = H + 30, pad = Math.max(w, h) * 0.02;
  const hotspots = markers.map(({ inv, cx, cy }) => ({ id: `hs_${inv.id}`, targetType: 'position', targetId: inv.id, label: inv.code.split('-').pop(),
    x: Math.round(((cx + pad) / (w + pad * 2)) * 10000) / 10000, y: Math.round(((h - cy + pad) / (h + pad * 2)) * 10000) / 10000 }));
  return { dxf: out.join('\n'), hotspots };
}

export function layoutDoc(positions, site, orgId, at) {
  const { dxf, hotspots } = layoutDxf(positions, site);
  const bytes = new TextEncoder().encode(dxf);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  const dataUrl = `data:application/dxf;base64,${btoa(bin)}`;
  return { id: `doc_${site.code.toLowerCase()}_plan`, orgId, ownerType: 'position', ownerId: site.id, siteId: site.id, kind: 'layout', title: `Распоред на инвертори – ${site.code}`,
    name: `${site.code} layout.dxf`, number: `${site.code}-LAY-001`, revision: '1', tags: ['распоред', 'layout'], note: 'Создаден од евидентираната структура (блокови и инвертори); не е геодетски цртеж.',
    mime: 'application/dxf', dataUrl, size: bytes.length, hotspots, links: [], createdBy: 'system', createdAt: at, current: true, version: 1 };
}
