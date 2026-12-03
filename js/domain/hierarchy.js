// Functional-location tree queries. All counts are derived here; nothing is stored as a total.
const cache = new WeakMap();
const ROOT = '__root';

export function index(repo) {
  const hit = cache.get(repo);
  if (hit && hit.version === repo.version) return hit;
  const children = new Map();
  for (const p of repo.all('positions')) {
    if (p.decommissioned) continue;
    const k = p.parentId ?? ROOT;
    if (!children.has(k)) children.set(k, []);
    children.get(k).push(p);
  }
  for (const arr of children.values()) arr.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const byPos = new Map(), byEq = new Map();
  for (const i of repo.all('installations')) {
    if (i.to) continue;
    byPos.set(i.positionId, i);
    byEq.set(i.equipmentId, i);
  }
  const idx = { version: repo.version, children, byPos, byEq };
  cache.set(repo, idx);
  return idx;
}

export const childrenOf = (repo, id) => index(repo).children.get(id ?? ROOT) || [];

export function subtree(repo, id = null) {
  const out = [];
  const stack = id ? [repo.get('positions', id)] : [...childrenOf(repo, null)];
  while (stack.length) {
    const p = stack.pop();
    if (!p) continue;
    out.push(p);
    stack.push(...childrenOf(repo, p.id));
  }
  return out;
}

export function ancestors(repo, id) {
  const out = [];
  let p = repo.get('positions', id);
  while (p && p.parentId) {
    p = repo.get('positions', p.parentId);
    if (p) out.unshift(p);
  }
  return out;
}

export const positionPath = (repo, id) => [...ancestors(repo, id), repo.get('positions', id)].filter(Boolean);

export function siteOf(repo, id) {
  const p = repo.get('positions', id);
  if (!p) return null;
  return p.kind === 'site' ? p : ancestors(repo, id)[0] || null;
}

export const currentInstallation = (repo, positionId) => index(repo).byPos.get(positionId) || null;

export function currentEquipment(repo, positionId) {
  const i = currentInstallation(repo, positionId);
  return i ? repo.get('equipment', i.equipmentId) : null;
}

export function currentPosition(repo, equipmentId) {
  const i = index(repo).byEq.get(equipmentId);
  return i ? repo.get('positions', i.positionId) : null;
}

export function countByKind(repo, rootId = null) {
  const r = { site: 0, block: 0, inverter: 0, mppt: 0, string: 0, module: 0 };
  for (const p of subtree(repo, rootId)) r[p.kind]++;
  return r;
}

export function statusCounts(repo, rootId = null, kind = 'inverter') {
  const r = {};
  for (const p of subtree(repo, rootId)) {
    if (p.kind !== kind) continue;
    const e = currentEquipment(repo, p.id);
    const s = e ? e.status : 'empty';
    r[s] = (r[s] || 0) + 1;
  }
  return r;
}

// kWp: modules where tracked; otherwise the inverter's design DC capacity.
export function kwp(repo, positionId) {
  const p = repo.get('positions', positionId);
  if (!p) return 0;
  if (p.kind === 'module') {
    const e = currentEquipment(repo, p.id);
    const m = e && repo.get('models', e.modelId);
    return (m?.wp || 0) / 1000;
  }
  const kids = childrenOf(repo, p.id);
  if (p.kind === 'inverter' && !kids.length) return p.dcKWp || 0;
  return kids.reduce((s, c) => s + kwp(repo, c.id), 0);
}
