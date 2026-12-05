// Documents and technical library (V2.14). One record per version; versions share `seriesId`.
// Stored as data URLs in IndexedDB for the prototype; production moves the bytes to object storage.
export const DOC_KINDS = ['manual', 'datasheet', 'electrical_diagram', 'single_line', 'drawing', 'installation', 'certificate', 'warranty',
  'inspection_report', 'maintenance_report', 'photo', 'procedure', 'layout', 'contract', 'other'];
export const DOC_OWNERS = {
  position: 'positions', equipment: 'equipment', model: 'models', fault: 'faults', condition: 'conditionReports',
  connection: 'connections', plan: 'pmTemplates', workOrder: 'workOrders', inspection: 'inspections', incident: 'incidents', org: 'orgs',
};
export const DOC_MIME = /^data:(application\/pdf|image\/png|image\/jpeg|image\/webp);base64,/;
const DXF_MIME = /^data:(application\/dxf|image\/vnd\.dxf|image\/x-dxf|application\/octet-stream|text\/plain|);base64,/;
export const MAX_DOC_BYTES = 5 * 1024 * 1024;
export const EXPIRING_DAYS = 60;
export const RESTRICTED_DEFAULT = { contract: ['admin'] };
const LEGACY_KINDS = { report: 'maintenance_report' };

export const docCap = (kind) => (kind === 'photo' ? 'uploadPhotos' : kind === 'inspection_report' ? 'uploadInspectionReports' : 'uploadDocs');
export const dataUrlBytes = (u) => Math.floor((String(u).length - String(u).indexOf(',') - 1) * 3 / 4);
export const mimeOf = (dataUrl) => String(dataUrl).slice(5, Math.max(5, String(dataUrl).indexOf(';')));
export const isDxfName = (name) => /\.dxf$/i.test(String(name || ''));
// PDF / images, or a DXF drawing recognised by its file name (browsers report various types for .dxf).
export const validDocFile = (dataUrl, name) => DOC_MIME.test(String(dataUrl)) || (isDxfName(name) && DXF_MIME.test(String(dataUrl)));

// Access: empty roles = everyone who may view; admin always.
export const canSee = (doc, user) => !!user && (user.role === 'admin' || !(doc.roles || []).length || doc.roles.includes(user.role));
export const isCurrent = (d) => d.current !== false;

// A document belongs to one owner and may be linked to more assets (V2.18); lists of any of them show it.
export const isLinkedTo = (d, type, id) => (d.links || []).some((l) => l.type === type && l.id === id);
export const docsOf = (repo, ownerType, ownerId) => repo.where('documents', (d) => ((d.ownerType === ownerType && d.ownerId === ownerId) || isLinkedTo(d, ownerType, ownerId)) && isCurrent(d))
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const visibleDocs = (docs, user) => docs.filter((d) => canSee(d, user));
export const currentDocs = (repo, user) => repo.where('documents', (d) => isCurrent(d) && canSee(d, user));
export const seriesOf = (repo, doc) => repo.where('documents', (d) => (d.seriesId || d.id) === (doc.seriesId || doc.id)).sort((a, b) => b.version - a.version);

export function docExpiry(doc, today) {
  if (!doc.validUntil) return null;
  if (doc.validUntil < today) return 'expired';
  const days = Math.round((Date.parse(doc.validUntil) - Date.parse(today)) / 86400000);
  return days <= EXPIRING_DAYS ? 'expiring' : 'valid';
}

// Fills V2.14 fields on an older record (shared by migration v14 and the seed).
export function normaliseDoc(d) {
  const dataUrl = d.dataUrl || '';
  return {
    ...d,
    kind: LEGACY_KINDS[d.kind] || d.kind,
    title: d.title ?? String(d.name || '').replace(/\.[a-z0-9]+$/i, ''),
    number: d.number ?? '', revision: d.revision ?? '', tags: d.tags ?? [], note: d.note ?? '', validUntil: d.validUntil ?? null,
    roles: d.roles ?? (RESTRICTED_DEFAULT[LEGACY_KINDS[d.kind] || d.kind] || []),
    seriesId: d.seriesId ?? d.id, version: d.version ?? 1, current: d.current ?? true,
    mime: d.mime || mimeOf(dataUrl), size: d.size ?? (dataUrl ? dataUrlBytes(dataUrl) : 0),
    siteId: d.siteId ?? null, links: d.links ?? [], hotspots: d.hotspots ?? [],
  };
}
