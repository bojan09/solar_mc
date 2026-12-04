// V2.5 P3 diagrams: markers on a diagram version reference real positions or units. Everything about the referenced
// equipment (status, work orders, faults, plans, inspections) is derived from the live records, never copied.
import * as H from './hierarchy.js';
import { DONE } from './workorders.js';
import { FAULT_OPEN } from './faults.js';
import { OCC_OPEN } from './pm.js';
import { isStation } from './stations.js';
import { isDxfName, canSee, isCurrent } from './documents.js';

export const DIAGRAM_KINDS = ['electrical_diagram', 'single_line', 'drawing', 'layout'];
export const MARKER_TARGETS = ['position', 'equipment'];
export const MAX_MARKERS = 300;
export const isImageMime = (mime) => /^image\/(png|jpeg|webp)$/.test(mime || '');
// How a diagram version can be shown: 'image' and 'dxf' take markers, 'pdf' uses the browser viewer.
export const viewMode = (d) => (isImageMime(d?.mime) ? 'image' : isDxfName(d?.name) ? 'dxf' : d?.mime === 'application/pdf' ? 'pdf' : null);
export const isDiagram = (d) => !!d && DIAGRAM_KINDS.includes(d.kind);
// Image and DXF diagrams take positioned markers; a PDF can only list references (the browser draws the page).
export const markable = (d) => isDiagram(d) && ['image', 'dxf'].includes(viewMode(d));
export const referencable = (d) => isDiagram(d) && viewMode(d) !== null;

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v)));
export const validPoint = (x, y) => Number.isFinite(Number(x)) && Number.isFinite(Number(y)) && Number(x) >= 0 && Number(x) <= 1 && Number(y) >= 0 && Number(y) <= 1;
export const roundPoint = (v) => Math.round(clamp01(v) * 10000) / 10000;

export function targetRecord(repo, type, id) {
  if (type === 'position') return repo.get('positions', id);
  if (type === 'equipment') return repo.get('equipment', id);
  return null;
}

// Identification and maintenance state of one marker's target.
export function markerInfo(repo, marker, today) {
  const rec = targetRecord(repo, marker.targetType, marker.targetId);
  if (!rec) return { missing: true, marker };
  const pos = marker.targetType === 'position' ? rec : H.currentPosition(repo, rec.id);
  const eq = marker.targetType === 'equipment' ? rec : H.currentEquipment(repo, rec.id);
  const model = eq && repo.get('models', eq.modelId);
  const ids = new Set(pos ? H.subtree(repo, pos.id).map((p) => p.id) : []);
  const mine = (r) => (pos && ids.has(r.positionId)) || (eq && r.equipmentId === eq.id);
  const wos = repo.where('workOrders', mine);
  const open = wos.filter((w) => !DONE.includes(w.status) && w.status !== 'cancelled');
  const faults = repo.where('faults', (f) => mine(f) && FAULT_OPEN.includes(f.status));
  const occ = pos ? repo.where('pmOccurrences', (o) => ids.has(o.positionId) && OCC_OPEN.includes(o.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : [];
  const inspections = pos ? repo.where('inspections', (i) => ids.has(i.positionId)).sort((a, b) => String(b.dueDate).localeCompare(String(a.dueDate))) : [];
  const href = marker.targetType === 'equipment' ? `#/units/${rec.id}` : isStation(repo, pos) ? `#/stations/${pos.id}` : `#/positions/${pos.id}`;
  return {
    marker, missing: false, kind: marker.targetType === 'equipment' ? 'unit' : pos?.kind, station: !!pos && isStation(repo, pos),
    code: marker.targetType === 'equipment' ? rec.assetCode || rec.serial : rec.code, name: pos?.name || '', model: model ? `${model.manufacturer} ${model.model}` : '',
    serial: eq?.serial || '', status: eq?.status || null, openWos: open, openFaults: faults, nextDue: occ[0]?.dueDate || null, overdue: occ.filter((o) => o.dueDate < today).length,
    lastInspection: inspections[0] || null, href,
  };
}

// Diagram versions that mark a given position or unit (current versions the user may see).
export function diagramsMarking(repo, targetType, targetId, user) {
  return repo.where('documents', (d) => isCurrent(d) && canSee(d, user) && (d.hotspots || []).some((h) => h.targetType === targetType && h.targetId === targetId))
    .map((d) => ({ doc: d, markers: d.hotspots.filter((h) => h.targetType === targetType && h.targetId === targetId) }));
}

// Resolves what a person typed (position code or asset ID) to a marker target.
export function resolveTarget(repo, text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return null;
  const pos = repo.all('positions').find((p) => p.code.toLowerCase() === s);
  if (pos) return { targetType: 'position', targetId: pos.id };
  const eq = repo.all('equipment').find((e) => String(e.assetCode || '').toLowerCase() === s);
  return eq ? { targetType: 'equipment', targetId: eq.id } : null;
}
