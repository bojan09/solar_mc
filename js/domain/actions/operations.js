import { buildOp, filesToPurge, OP_STATUS, FORMATS, FILE_RETENTION, MAX_ERRORS } from '../operations.js';
import { dataUrlBytes } from '../documents.js';

const CAP = { xlsx: 'exportData', csv: 'exportData', pdf: 'exportReports' };

// Records one generated export (the browser builds the file, this action authorises it, files it and logs it).
// Without the permission nothing is recorded and the UI must not hand the file over.
export const exportRecord = {
  cap: 'view',
  validate(ctx, p) {
    if (!FORMATS.includes(p.format) || !CAP[p.format]) return 'invalid_field';
    if (!ctx.can(CAP[p.format])) return 'forbidden';
    if (!String(p.generatedName || '').trim()) return 'name_required';
    if (p.status && !OP_STATUS.includes(p.status)) return 'invalid_field';
    if (p.dataUrl && !/^data:[\w/+.-]+;base64,/.test(p.dataUrl)) return 'invalid_doc';
    return null;
  },
  apply(ctx, p) {
    const size = p.dataUrl ? dataUrlBytes(p.dataUrl) : 0;
    const keep = !!p.dataUrl && size <= FILE_RETENTION.maxFile;
    const file = keep ? { id: ctx.newId('opf'), name: String(p.generatedName).slice(0, 200), mime: p.dataUrl.slice(5, p.dataUrl.indexOf(';')), size, dataUrl: p.dataUrl, at: ctx.now, orgId: ctx.actor.orgId } : null;
    const op = buildOp(ctx, {
      type: 'export', status: p.status || 'success', format: p.format, generatedName: String(p.generatedName).slice(0, 200), fileId: file?.id || null, fileBytes: size,
      scope: p.scope, counts: { processed: p.counts?.processed ?? p.counts?.created ?? 0, ...p.counts }, errors: (p.errors || []).slice(0, MAX_ERRORS), note: p.note,
    });
    if (file) op.fileId = file.id;
    const purge = file ? filesToPurge(ctx.repo, file) : [];
    return {
      writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'operations', record: op }, ...(file ? [{ collection: 'opFiles', record: file }] : [])],
      deletes: purge.map((f) => ({ collection: 'opFiles', id: f.id })), silent: false,
      entityType: 'operation', entityId: op.id, siteId: null, positionId: null,
      summary: { key: 'audit.op.export', params: { number: op.number, file: op.generatedName, format: op.format.toUpperCase() } }, after: { number: op.number, format: op.format },
      result: { id: op.id, number: op.number, fileKept: !!file },
    };
  },
};
