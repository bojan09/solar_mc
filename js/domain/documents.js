// Documents attached to positions (site, block, inverter, …) and physical units.
// Stored as data URLs in IndexedDB for the prototype; V2 moves the bytes to object storage.
export const DOC_KINDS = ['photo', 'datasheet', 'manual', 'report', 'layout', 'certificate', 'contract', 'other'];
export const DOC_OWNERS = { position: 'positions', equipment: 'equipment', model: 'models', fault: 'faults', condition: 'conditionReports' };
export const DOC_MIME = /^data:(application\/pdf|image\/png|image\/jpeg|image\/webp);base64,/;
export const MAX_DOC_BYTES = 5 * 1024 * 1024;

export const docCap = (kind) => (kind === 'photo' ? 'uploadPhotos' : 'uploadDocs');
export const dataUrlBytes = (u) => Math.floor((String(u).length - String(u).indexOf(',') - 1) * 3 / 4);
export const docsOf = (repo, ownerType, ownerId) => repo.where('documents', (d) => d.ownerType === ownerType && d.ownerId === ownerId)
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
