// Initial topology derived from the registered structure (seed v10 and migration v6). SYNTHETIC: no coordinates are
// invented (V2 §3). Physical = zone per block, one table per string, a substation building per plant.
// Electrical = explicit string → MPPT (DC), inverter → transformer → meter → plant grid point (AC), devices → logger (comm).
export function buildTopology(positions, orgId) {
  const byId = new Map(positions.map((p) => [p.id, p]));
  const kids = new Map();
  for (const p of positions) { if (!kids.has(p.parentId)) kids.set(p.parentId, []); kids.get(p.parentId).push(p); }
  const children = (id, kind) => (kids.get(id) || []).filter((p) => !kind || p.kind === kind).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const locations = [], links = [], connections = [];
  let n = 0;
  const reason = 'Почетно мапирање';
  for (const site of positions.filter((p) => p.kind === 'site')) {
    const at = `${site.commissionedAt || '2020-01-01'}T09:00:00Z`;
    const meta = { orgId, createdAt: at, createdBy: 'usr_admin', updatedAt: at, updatedBy: 'usr_admin' };
    const loc = (id, parentId, kind, code, name) => { const l = { id, siteId: site.id, parentId, kind, code, name, x: null, y: null, notes: '', ...meta }; locations.push(l); return l; };
    const link = (positionId, locationId, slot = null) => links.push({ id: `pl_${++n}`, positionId, locationId, slot, from: at, to: null, reason, endReason: null, ...meta });
    const con = (from, to, kind, fromPort = null, toPort = null) => connections.push({ id: `con_${++n}`, siteId: site.id, fromId: from.id, fromPort, toId: to.id, toPort, kind, from: at, to: null, reason, endReason: null, ...meta });
    const ts = loc(`loc_${site.code.toLowerCase()}_ts`, null, 'building', `${site.code}-TS`, 'Трафостаница');
    const devices = children(site.id, 'device');
    const dev = (suffix) => devices.find((d) => d.code === `${site.code}-${suffix}`);
    for (const d of devices) link(d.id, ts.id);
    for (const blk of children(site.id, 'block')) {
      const zone = loc(`loc_${blk.code.toLowerCase()}_z`, null, 'zone', `${blk.code}-Z`, `Зона ${blk.code.split('-').pop()}`);
      for (const inv of children(blk.id, 'inverter')) {
        link(inv.id, zone.id);
        if (dev('TR1')) con(inv, dev('TR1'), 'ac', 'AC', inv.code.split('-').pop());
        if (dev('LOG1')) con(inv, dev('LOG1'), 'comm', 'RS485');
        for (const mp of children(inv.id, 'mppt')) {
          children(mp.id, 'string').forEach((str, k) => {
            con(str, mp, 'dc', '+/-', `IN${k + 1}`);
            const table = loc(`loc_${str.code.toLowerCase()}_t`, zone.id, 'table', `${str.code}-T`, `Маса ${str.code.split('-').pop()}`);
            children(str.id, 'module').forEach((m, j) => link(m.id, table.id, String(j + 1).padStart(2, '0')));
          });
        }
      }
    }
    if (dev('TR1') && dev('MTR1')) { con(dev('TR1'), dev('MTR1'), 'ac', 'MV'); con(dev('MTR1'), site, 'ac', 'OUT', 'POI'); }
    for (const sfx of ['MTR1', 'WS1']) if (dev(sfx) && dev('LOG1')) con(dev(sfx), dev('LOG1'), 'comm', 'RS485');
  }
  return { locations, positionLocations: links, connections };
}
