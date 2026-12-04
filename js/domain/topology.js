import * as H from './hierarchy.js';

// V2.4: three independent relationships between positions.
// Asset structure = positions tree; physical = locations + dated positionLocations; electrical = dated connections.
export const ALLOWED_CHILDREN = { site: ['block', 'device'], block: ['inverter', 'device'], inverter: ['mppt'], mppt: ['string'], string: ['module'] };
export const CONNECTION_KINDS = ['dc', 'ac', 'comm'];
export const LOCATION_KINDS = ['zone', 'row', 'table', 'building', 'cabinet'];
export const POWER_KINDS = ['dc', 'ac'];

const cache = new WeakMap();
// Active connections and location links indexed per repo version.
function idx(repo) {
  const hit = cache.get(repo);
  if (hit && hit.version === repo.version) return hit;
  const out = new Map(), inn = new Map(), loc = new Map();
  for (const c of repo.all('connections')) {
    if (c.to) continue;
    if (!out.has(c.fromId)) out.set(c.fromId, []);
    out.get(c.fromId).push(c);
    if (!inn.has(c.toId)) inn.set(c.toId, []);
    inn.get(c.toId).push(c);
  }
  for (const l of repo.all('positionLocations')) if (!l.to) loc.set(l.positionId, l);
  const v = { version: repo.version, out, inn, loc };
  cache.set(repo, v);
  return v;
}

export const outgoing = (repo, id) => idx(repo).out.get(id) || [];
export const incoming = (repo, id) => idx(repo).inn.get(id) || [];
export const locationLink = (repo, positionId) => idx(repo).loc.get(positionId) || null;

export function locationPath(repo, locationId) {
  const out = [];
  let l = repo.get('locations', locationId);
  while (l) { out.unshift(l); l = l.parentId ? repo.get('locations', l.parentId) : null; }
  return out;
}

// Would a new power link from → to close a loop? (follows active DC/AC links downstream from `to`)
export function wouldCycle(repo, fromId, toId) {
  const seen = new Set();
  const stack = [toId];
  while (stack.length) {
    const id = stack.pop();
    if (id === fromId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of outgoing(repo, id)) if (POWER_KINDS.includes(c.kind)) stack.push(c.toId);
  }
  return false;
}

// Electrical path upstream to the grid. Modules start at their string (series membership by slot), then follow
// explicit DC/AC links. MPPT inputs belong to their inverter (internal), so the path continues from the inverter.
export function upstreamPath(repo, positionId) {
  const steps = [];
  let p = repo.get('positions', positionId);
  if (p?.kind === 'module') {
    const str = repo.get('positions', p.parentId);
    const mods = H.childrenOf(repo, str.id);
    steps.push({ position: str, via: 'series', slot: mods.findIndex((m) => m.id === p.id) + 1, of: mods.length });
    p = str;
  }
  const seen = new Set([p?.id]);
  while (p) {
    const link = outgoing(repo, p.id).find((c) => POWER_KINDS.includes(c.kind));
    let next = link ? repo.get('positions', link.toId) : null;
    if (!next && p.kind === 'mppt') { next = repo.get('positions', p.parentId); if (next) { steps.push({ position: next, via: 'internal' }); p = next; seen.add(p.id); continue; } }
    if (!next || seen.has(next.id)) break;
    steps.push({ position: next, via: link.kind, connection: link });
    seen.add(next.id);
    p = next;
  }
  return steps;
}

export function nextChildCode(repo, parent, kind) {
  const kids = H.childrenOf(repo, parent.id).filter((k) => k.kind === kind);
  const n = kids.length + 1;
  const pad = (v) => String(v).padStart(2, '0');
  if (kind === 'block') return `${parent.code}-${String.fromCharCode(65 + kids.length)}`;
  if (kind === 'inverter') {
    const site = H.siteOf(repo, parent.id);
    const all = H.subtree(repo, site.id).filter((x) => x.kind === 'inverter').length;
    return `${parent.code}-INV${pad(all + 1)}`;
  }
  if (kind === 'mppt') return `${parent.code}-M${pad(n)}`;
  if (kind === 'string') {
    const inv = repo.get('positions', parent.parentId);
    const all = H.subtree(repo, inv.id).filter((x) => x.kind === 'string').length;
    return `${inv.code}-S${pad(all + 1)}`;
  }
  if (kind === 'module') return `${parent.code}-${pad(n)}`;
  return `${parent.code}-D${pad(n)}`;
}
