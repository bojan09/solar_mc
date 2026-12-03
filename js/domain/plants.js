import * as H from './hierarchy.js';

// Plant registry (V2.3). A plant is a position of kind 'site'; every figure here is derived from registered equipment.
export const PLANT_STATUSES = ['commissioning', 'operational', 'limited', 'out_of_service', 'decommissioned'];
export const MOUNTING = ['ground', 'roof', 'carport'];
export const PLANT_CODE = /^[A-Z0-9-]{2,12}$/;
export const PLANT_FIELDS = ['code', 'name', 'city', 'address', 'lat', 'lng', 'commissionedAt', 'status', 'gridPoint', 'voltageLevel', 'mounting', 'exportLimitKw', 'dso', 'description'];
const UNIT_KINDS = ['inverter', 'module'];

// AC capacity: rated kW of the units installed in inverter positions now.
export function acKw(repo, siteId) {
  return H.subtree(repo, siteId).filter((p) => p.kind === 'inverter')
    .reduce((s, p) => { const e = H.currentEquipment(repo, p.id); return s + (e ? repo.get('models', e.modelId)?.ratedKw || 0 : 0); }, 0);
}

export function plantSummary(repo, siteId) {
  const tree = H.subtree(repo, siteId);
  const kinds = {};
  const status = {};
  let units = 0, emptySlots = 0;
  for (const p of tree) {
    kinds[p.kind] = (kinds[p.kind] || 0) + 1;
    if (!UNIT_KINDS.includes(p.kind)) continue;
    const e = H.currentEquipment(repo, p.id);
    if (!e) { emptySlots++; continue; }
    units++;
    status[e.status] = (status[e.status] || 0) + 1;
  }
  return {
    kinds, units, emptySlots, status, dcKwp: H.kwp(repo, siteId), acKw: acKw(repo, siteId),
    personnel: repo.where('users', (u) => u.active && (u.siteIds || []).includes(siteId)),
    photos: repo.where('documents', (d) => d.ownerType === 'position' && d.ownerId === siteId && d.kind === 'photo'),
  };
}
