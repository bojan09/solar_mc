// V2.5 P5 complete database backup. One zip: manifest.json (counts, SHA-256 per collection, versions) plus one JSON file per
// collection. Documents, photos and other attachments are stored inside their records (data URLs), so they travel with the data.
// A backup is only called verified after it was re-read from its own bytes and loaded into a scratch store that was migrated and
// passed the integrity checker. Optional passphrase encryption wraps the whole zip.
import { COLLECTIONS } from '../store/collections.js';
import { createRepo } from '../store/repo.js';
import { migrate, schemaVersion, SCHEMA_VERSION } from '../store/migrations.js';
import { buildZip, crc32 } from '../core/zip.js';
import { listZip, extract } from '../core/zipRead.js';
import { encryptBytes, decryptBytes, isEncrypted } from '../core/crypto.js';
import { checkIntegrity, critical } from './integrity.js';

export const FORMAT = 1;
export const APP = 'SolarOps';
// Generated files, stored backup copies and the backup log itself are not part of a backup.
export const NOT_BACKED_UP = ['opFiles', 'backupFiles', 'backups'];
export const BACKUP_COLLECTIONS = COLLECTIONS.filter((c) => !NOT_BACKED_UP.includes(c));
// A restore replaces application data; the logs of what happened in this system stay as they are and get the restore appended.
export const KEPT_ON_RESTORE = ['audit', 'operations', 'backups', 'opFiles', 'backupFiles'];
export const RESTORED = BACKUP_COLLECTIONS.filter((c) => !KEPT_ON_RESTORE.includes(c));
export const MAX_STORED_COPY = 30 * 1024 * 1024;
export const DEFAULT_KEEP = 3;

const enc = new TextEncoder(), dec = new TextDecoder();
const fail = (code, detail) => Object.assign(new Error(detail ? `${code}: ${detail}` : code), { code, detail });
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256Hex = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));

async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const entry = async (name, bytes) => ({ name, data: await deflateRaw(bytes), method: 8, usize: bytes.length, crc: crc32(bytes) });

export const stamp = (iso) => String(iso).replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
export const fileNameFor = (iso, encrypted) => `solarops-backup-${stamp(iso)}.${encrypted ? 'sobk' : 'zip'}`;

export async function buildBackup(repo, { user, orgName = '', now, passphrase = '' }) {
  const files = [], cols = {};
  let total = 0;
  for (const c of BACKUP_COLLECTIONS) {
    const rows = repo.all(c).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const bytes = enc.encode(JSON.stringify(rows));
    cols[c] = { records: rows.length, bytes: bytes.length, sha256: await sha256Hex(bytes) };
    total += rows.length;
    files.push(await entry(`data/${c}.json`, bytes));
  }
  const manifest = {
    app: APP, formatVersion: FORMAT, appVersion: 'V2.5', createdAt: now, createdBy: { id: user.id, name: user.name, role: user.role }, organisation: orgName,
    schemaVersion: schemaVersion(repo), seedVersion: repo.get('meta', 'seedVersion')?.value ?? null, collections: cols, totalRecords: total,
    notes: 'Complete application data. Attachments are inside their records. Generated export files and stored backup copies are not included.',
  };
  const mBytes = enc.encode(JSON.stringify(manifest, null, 2));
  files.unshift(await entry('manifest.json', mBytes));
  let bytes = buildZip(files);
  if (passphrase) bytes = await encryptBytes(bytes, passphrase);
  return { bytes, manifest, manifestHash: await sha256Hex(mBytes), fileName: fileNameFor(now, !!passphrase), encrypted: !!passphrase };
}

// Opens and checks the file itself. Throws coded errors; verifyBackup turns them into a checklist.
export async function openBackup(input, passphrase = '') {
  let bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (isEncrypted(bytes)) {
    if (!passphrase) throw fail('passphrase_required');
    bytes = await decryptBytes(bytes, passphrase);
  }
  const zip = listZip(bytes);
  const m = await extract(zip, 'manifest.json');
  if (!m) throw fail('manifest_missing');
  let manifest;
  try { manifest = JSON.parse(dec.decode(m)); } catch { throw fail('manifest_invalid'); }
  if (manifest?.app !== APP || manifest.formatVersion !== FORMAT || typeof manifest.collections !== 'object' || !Number.isInteger(manifest.schemaVersion)) throw fail('manifest_invalid');
  return { zip, manifest, manifestHash: await sha256Hex(m) };
}

const ok = (key, detail = '') => ({ key, ok: true, detail });
const bad = (key, detail = '') => ({ key, ok: false, detail });

// Full verification. Never throws for a bad file: every outcome is a check in the result.
export async function verifyBackup(input, passphrase = '', { currentSchema = SCHEMA_VERSION } = {}) {
  const checks = [];
  let opened;
  try { opened = await openBackup(input, passphrase); checks.push(ok('file')); } catch (e) {
    checks.push(bad('file', e.code || e.message));
    return { ok: false, restorable: false, checks, manifest: null, data: null, encrypted: isEncrypted(input) };
  }
  const { zip, manifest } = opened;
  const data = new Map();
  const problems = [];
  const countBad = [];
  for (const c of BACKUP_COLLECTIONS) {
    const meta = manifest.collections[c];
    if (!meta) { if (!zip.entries.has(`data/${c}.json`)) { data.set(c, []); continue; } problems.push(`${c}: not listed`); continue; }
    let bytes;
    try { bytes = await extract(zip, `data/${c}.json`); } catch (e) { problems.push(`${c}: ${e.code}`); continue; }
    if (!bytes) { problems.push(`${c}: missing`); continue; }
    if (await sha256Hex(bytes) !== meta.sha256) { problems.push(`${c}: hash mismatch`); continue; }
    let rows;
    try { rows = JSON.parse(dec.decode(bytes)); } catch { problems.push(`${c}: invalid JSON`); continue; }
    if (!Array.isArray(rows) || rows.length !== meta.records) { countBad.push(`${c}: ${rows?.length} of ${meta.records}`); continue; }
    data.set(c, rows);
  }
  checks.push(problems.length ? bad('hashes', problems.join('; ')) : ok('hashes', `${BACKUP_COLLECTIONS.length}`));
  checks.push(countBad.length ? bad('counts', countBad.join('; ')) : ok('counts', String(manifest.totalRecords)));
  if (problems.length || countBad.length) return { ok: false, restorable: false, checks, manifest, data: null, encrypted: isEncrypted(input) };
  checks.push(manifest.schemaVersion <= currentSchema ? ok('schema', `${manifest.schemaVersion} → ${currentSchema}`) : bad('schema', `${manifest.schemaVersion} is newer than ${currentSchema}`));
  if (manifest.schemaVersion > currentSchema) return { ok: false, restorable: false, checks, manifest, data: null, encrypted: isEncrypted(input) };

  // Load into a scratch store, bring it to the current schema and run the integrity checker.
  const scratch = createRepo();
  for (const [c, rows] of data) await scratch.bulkPut(c, rows);
  if (!scratch.get('meta', 'schemaVersion')) scratch.put('meta', { id: 'schemaVersion', value: manifest.schemaVersion });
  try { migrate(scratch); checks.push(ok('migrate', `v${schemaVersion(scratch)}`)); } catch (e) { checks.push(bad('migrate', e.message)); return { ok: false, restorable: false, checks, manifest, data: null, encrypted: isEncrypted(input) }; }
  const found = checkIntegrity(scratch);
  const crit = critical(found);
  checks.push(crit.length ? bad('integrity', `${crit.length}: ${crit.slice(0, 3).map((f) => f.message || f.code || JSON.stringify(f)).join('; ')}`) : ok('integrity', `${found.length}`));
  const docs = scratch.all('documents');
  const empty = docs.filter((d) => !d.dataUrl || !String(d.dataUrl).startsWith('data:'));
  checks.push(empty.length ? bad('documents', `${empty.length} of ${docs.length} without file content`) : ok('documents', String(docs.length)));
  const admins = scratch.all('users').filter((u) => u.role === 'admin' && u.active);
  checks.push(admins.length ? ok('admin', String(admins.length)) : bad('admin', 'no active owner'));
  const migrated = new Map(BACKUP_COLLECTIONS.map((c) => [c, scratch.all(c)]));
  // restorable: the file is intact and loads into the current schema. clean: the data inside also passes the integrity checks.
  const RESTORABLE = ['file', 'hashes', 'counts', 'schema', 'migrate'];
  return { ok: checks.every((c) => c.ok), restorable: RESTORABLE.every((k) => checks.find((c) => c.key === k)?.ok), checks, manifest, data: migrated, encrypted: isEncrypted(input) };
}

// How many records a restore would change, per collection.
// The history counters stay with this system on a restore, so they are not a difference.
const comparable = (c, r) => {
  if (c !== 'orgs') return JSON.stringify(r);
  const { op: _o, bk: _b, ...counters } = r.counters || {};
  return JSON.stringify({ ...r, counters });
};
export function restoreDiff(repo, data) {
  return RESTORED.map((c) => {
    const cur = new Map(repo.all(c).map((r) => [r.id, comparable(c, r)]));
    const next = new Map((data.get(c) || []).map((r) => [r.id, comparable(c, r)]));
    let added = 0, changed = 0, removed = 0;
    for (const [id, s] of next) { if (!cur.has(id)) added++; else if (cur.get(id) !== s) changed++; }
    for (const id of cur.keys()) if (!next.has(id)) removed++;
    return { collection: c, current: cur.size, backup: next.size, added, changed, removed };
  }).filter((d) => d.added || d.changed || d.removed);
}

// Re-reads a backup from its own bytes, which is what "verified" means.
export async function verifiedFromBytes(bytes, passphrase = '') {
  const r = await verifyBackup(bytes, passphrase);
  return { ok: r.ok, restorable: r.restorable, checks: r.checks, manifest: r.manifest };
}
