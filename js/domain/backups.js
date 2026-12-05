// V2.5 P5 Database Backup History: backups, verifications and restores, append-only and hash-chained like the operations log
// but kept in its own collection, because it answers a different question (can the data be recovered?) from the file history.
import { hashOf, chainIn, lastHashIn, GENESIS } from './operations.js';
import { DEFAULT_KEEP } from './backup.js';

export const BK_TYPES = ['backup', 'verify', 'restore'];
export const MAX_CHECKS = 20;
const num = (n) => (Number.isFinite(Number(n)) && Number(n) >= 0 ? Math.floor(Number(n)) : 0);

export const bkChain = (repo) => chainIn(repo, 'backups');
export const keepSetting = (settings) => Math.min(10, Math.max(0, Number.isInteger(settings?.backupKeep) ? settings.backupKeep : DEFAULT_KEEP));

export function nextBk(ctx) {
  const seq = (ctx.org.counters?.bk || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), bk: seq } };
  return { seq, number: `BK-${String(seq).padStart(6, '0')}` };
}

const cleanChecks = (v) => ({ ok: !!v?.ok, restorable: !!(v?.ok || v?.restorable), checks: (v?.checks || []).slice(0, MAX_CHECKS).map((c) => ({ key: String(c.key).slice(0, 30), ok: !!c.ok, detail: String(c.detail ?? '').slice(0, 300) })) });

// fields: type, status, fileName, fileId, fileBytes, encrypted, manifest {schemaVersion,totalRecords,createdAt,collections}, manifestHash, verification, ref, preRestoreId, counts, note
export function buildBk(ctx, f) {
  const { seq, number } = nextBk(ctx);
  const m = f.manifest || {};
  const rec = {
    id: ctx.newId('bk'), seq, number, orgId: ctx.actor.orgId, type: f.type, status: f.status, userId: ctx.actor.id, userName: ctx.actor.name || '', role: ctx.actor.role, at: ctx.now,
    fileName: f.fileName ? String(f.fileName).slice(0, 200) : null, fileId: f.fileId || null, fileBytes: num(f.fileBytes), encrypted: !!f.encrypted,
    manifest: f.manifest ? { schemaVersion: m.schemaVersion ?? null, totalRecords: num(m.totalRecords), createdAt: m.createdAt || null, collections: num(m.collections), appVersion: m.appVersion || null } : null,
    manifestHash: f.manifestHash || null, verification: f.verification ? cleanChecks(f.verification) : null, ref: f.ref || null, preRestoreId: f.preRestoreId || null,
    counts: { added: num(f.counts?.added), changed: num(f.counts?.changed), removed: num(f.counts?.removed), collections: num(f.counts?.collections) },
    note: String(f.note || '').slice(0, 500), prevHash: lastHashIn(ctx.repo, 'backups'),
  };
  rec.hash = hashOf(rec);
  return rec;
}

// Latest verification of a backup: its own check at creation, then any later verify record that points at it.
export function verificationOf(repo, bk) {
  const later = bkChain(repo).filter((r) => r.type === 'verify' && r.ref === bk.id).at(-1);
  const v = later?.verification || bk.verification;
  return { state: !v ? 'unverified' : v.ok ? 'verified' : v.restorable ? 'findings' : 'failed', at: later?.at || bk.at, checks: v?.checks || [], by: later?.userName || bk.userName };
}
export const backups = (repo) => bkChain(repo).filter((r) => r.type === 'backup').reverse();
export const fileStateOf = (repo, bk) => (bk.fileId ? (repo.get('backupFiles', bk.fileId) ? 'available' : 'expired') : 'none');

// Stored copies to drop so only the newest `keep` remain (history records stay).
export function copiesToPurge(repo, keep, incoming = null) {
  const files = [...repo.all('backupFiles'), ...(incoming ? [incoming] : [])].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  return files.slice(Math.max(0, keep)).filter((f) => f.id !== incoming?.id || keep === 0);
}
export const isRestorable = (repo, bk) => ['verified', 'findings'].includes(verificationOf(repo, bk).state);
export const lastVerifiedBackup = (repo) => backups(repo).find((b) => verificationOf(repo, b).state === 'verified') || null;
export { GENESIS };
