import { buildBk, copiesToPurge, keepSetting, isRestorable, BK_TYPES } from '../backups.js';
import { RESTORED, MAX_STORED_COPY } from '../backup.js';
import { dataUrlBytes } from '../documents.js';
import { verifyPin } from '../auth.js';
import { SCHEMA_VERSION } from '../../store/migrations.js';

const dataUrlOk = (u) => /^data:[\w/+.-]+;base64,/.test(String(u || ''));
const RECENT_MS = 15 * 60 * 1000;
const entity = (bk, key, params) => ({ entityType: 'backup', entityId: bk.id, siteId: null, positionId: null, summary: { key, params: { number: bk.number, ...params } } });

// Records one created backup (the browser built and verified the file; this authorises, files and logs it).
export const record = {
  cap: 'createBackup',
  validate(ctx, p) {
    if (!String(p.fileName || '').trim()) return 'name_required';
    if (!p.manifest || !Number.isInteger(p.manifest.schemaVersion)) return 'invalid_field';
    if (!p.verification || !Array.isArray(p.verification.checks)) return 'invalid_field';
    if (p.dataUrl && !dataUrlOk(p.dataUrl)) return 'invalid_doc';
    return null;
  },
  apply(ctx, p) {
    const size = p.dataUrl ? dataUrlBytes(p.dataUrl) : 0;
    const keep = keepSetting(ctx.settings);
    const file = p.dataUrl && size <= MAX_STORED_COPY && keep > 0 ? { id: ctx.newId('bkf'), name: String(p.fileName).slice(0, 200), size, dataUrl: p.dataUrl, at: ctx.now, orgId: ctx.actor.orgId, encrypted: !!p.encrypted } : null;
    const bk = buildBk(ctx, { type: 'backup', status: p.verification.ok ? 'verified' : p.verification.restorable ? 'findings' : 'failed', fileName: p.fileName, fileId: file?.id, fileBytes: p.fileBytes ?? size, encrypted: p.encrypted, manifest: { ...p.manifest, collections: Object.keys(p.manifest.collections || {}).length || p.manifest.collections || 0 }, manifestHash: p.manifestHash, verification: p.verification, note: p.note });
    if (file) file.backupId = bk.id;
    return {
      writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'backups', record: bk }, ...(file ? [{ collection: 'backupFiles', record: file }] : [])],
      deletes: (file ? copiesToPurge(ctx.repo, keep, file) : []).map((f) => ({ collection: 'backupFiles', id: f.id })),
      ...entity(bk, 'audit.backup.created', { file: bk.fileName, status: bk.status }), after: { number: bk.number, status: bk.status },
      result: { id: bk.id, number: bk.number, status: bk.status, fileKept: !!file },
    };
  },
};

// Records a later verification of a stored copy or of an uploaded file.
export const verifyRecord = {
  cap: 'view',
  validate(ctx, p) {
    if (!(ctx.can('createBackup') || ctx.can('restoreBackup'))) return 'forbidden';
    if (!p.verification || !Array.isArray(p.verification.checks)) return 'invalid_field';
    if (p.backupId && !ctx.repo.get('backups', p.backupId)) return 'not_found';
    return null;
  },
  apply(ctx, p) {
    const ref = p.backupId ? ctx.repo.get('backups', p.backupId) : null;
    const bk = buildBk(ctx, { type: 'verify', status: p.verification.ok ? 'verified' : p.verification.restorable ? 'findings' : 'failed', fileName: p.fileName || ref?.fileName, ref: ref?.id, manifest: p.manifest, manifestHash: p.manifestHash, encrypted: p.encrypted, verification: p.verification, note: p.note });
    return { writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'backups', record: bk }], ...entity(bk, 'audit.backup.verified', { file: bk.fileName || '—', status: bk.status }), result: { id: bk.id, number: bk.number, status: bk.status } };
  },
};

export const settings = {
  cap: 'createBackup',
  validate(ctx, { keep }) {
    if (!Number.isInteger(keep) || keep < 0 || keep > 10) return 'invalid_number';
    return keep === keepSetting(ctx.settings) ? 'no_change' : null;
  },
  apply(ctx, { keep }) {
    const org = { ...ctx.org, settings: { ...ctx.settings, backupKeep: keep }, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return {
      writes: [{ collection: 'orgs', record: org }], deletes: copiesToPurge(ctx.repo, keep).map((f) => ({ collection: 'backupFiles', id: f.id })),
      entityType: 'org', entityId: org.id, siteId: null, positionId: null, before: { keep: keepSetting(ctx.settings) }, after: { keep }, summary: { key: 'audit.backup.retention', params: { keep } },
    };
  },
};

// Restore: Owner only, with PIN and typed confirmation, only after a verified backup of the current data was made in the last minutes.
// Application data is replaced; audit, operations and backup history are kept and get this restore appended.
export const restore = {
  cap: 'restoreBackup',
  validate(ctx, p) {
    if (ctx.actor.role !== 'admin') return 'forbidden';
    if (!verifyPin(ctx.actor, p.pin)) return 'pin_invalid';
    if (p.confirm !== 'RESTORE') return 'confirm_required';
    const pre = ctx.repo.get('backups', p.preRestoreId);
    if (!pre || pre.type !== 'backup' || !isRestorable(ctx.repo, pre)) return 'pre_backup_required';
    if (Date.parse(ctx.now) - Date.parse(pre.at) > RECENT_MS) return 'pre_backup_stale';
    const cols = p.collections;
    if (!cols || typeof cols !== 'object') return 'invalid_field';
    for (const c of RESTORED) if (!Array.isArray(cols[c])) return 'backup_incomplete';
    if (Object.keys(cols).some((c) => !RESTORED.includes(c))) return 'invalid_field';
    const meta = cols.meta.find((r) => r.id === 'schemaVersion');
    if (!meta || meta.value !== SCHEMA_VERSION) return 'schema_mismatch';
    const users = new Map(cols.users.map((u) => [u.id, u]));
    const me = users.get(ctx.actor.id);
    if (!me || me.role !== 'admin' || !me.active) return 'would_lock_out';
    if (![...users.values()].some((u) => u.role === 'admin' && u.active)) return 'no_owner';
    if (!cols.orgs.length) return 'backup_incomplete';
    return null;
  },
  apply(ctx, p) {
    const { repo } = ctx;
    const writes = [], deletes = [];
    let added = 0, changed = 0, removed = 0;
    // History counters stay with this system so operation and backup numbers never repeat.
    const counters = ctx.org.counters || {};
    const orgRows = p.collections.orgs.map((o) => (o.id === ctx.org.id ? { ...o, counters: { ...(o.counters || {}), op: counters.op || 0, bk: counters.bk || 0 } } : o));
    const live = orgRows.find((o) => o.id === ctx.org.id) || orgRows[0];
    ctx.org = live;
    const pre = repo.get('backups', p.preRestoreId);
    const bk = buildBk(ctx, { type: 'restore', status: 'restored', fileName: p.fileName, manifest: p.manifest, manifestHash: p.manifestHash, encrypted: p.encrypted, verification: p.verification, ref: p.sourceBackupId || null, preRestoreId: pre.id, counts: { collections: RESTORED.length }, note: p.note });
    const rowsOf = (c) => (c === 'orgs' ? orgRows.map((o) => (o.id === ctx.org.id ? ctx.org : o)) : p.collections[c]);
    for (const c of RESTORED) {
      const next = new Map(rowsOf(c).map((r) => [r.id, r]));
      const cur = new Map(repo.all(c).map((r) => [r.id, r]));
      for (const [id, r] of next) {
        const before = cur.get(id);
        if (!before) added++; else if (JSON.stringify(before) !== JSON.stringify(r)) changed++; else continue;
        writes.push({ collection: c, record: r });
      }
      for (const id of cur.keys()) if (!next.has(id)) { removed++; deletes.push({ collection: c, id }); }
    }
    bk.counts = { ...bk.counts, added, changed, removed };
    return { writes: [...writes, { collection: 'backups', record: finalise(bk, ctx) }], deletes, ...entity(bk, 'audit.backup.restored', { file: bk.fileName || '—', added, changed, removed }), after: { number: bk.number, added, changed, removed }, result: { id: bk.id, number: bk.number, added, changed, removed } };
  },
};
import { hashOf } from '../operations.js';
function finalise(bk) { const { hash: _h, ...rest } = bk; return { ...rest, hash: hashOf(rest) }; }
export { BK_TYPES };
