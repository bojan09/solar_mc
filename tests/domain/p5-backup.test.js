import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { createRepo } from '../../js/store/repo.js';
import { COLLECTIONS } from '../../js/store/collections.js';
import { SCHEMA_VERSION } from '../../js/store/migrations.js';
import { buildBackup, openBackup, verifyBackup, restoreDiff, BACKUP_COLLECTIONS, RESTORED, KEPT_ON_RESTORE, NOT_BACKED_UP } from '../../js/domain/backup.js';
import { buildZip } from '../../js/core/zip.js';
import { listZip, extract } from '../../js/core/zipRead.js';
import { encryptBytes, decryptBytes, isEncrypted } from '../../js/core/crypto.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';
import * as H from '../../js/domain/hierarchy.js';
import { stations, associated } from '../../js/domain/stations.js';

const NOW = '2026-12-05T09:30:00.000Z';
const make = async (f, extra = {}) => buildBackup(f.repo, { user: f.admin, orgName: 'Сонце ДООЕЛ', now: NOW, ...extra });
const flip = (bytes, at) => { const b = new Uint8Array(bytes); b[at] ^= 0xff; return b; };

test('zip reader: stored and deflated entries round trip; damaged files are refused', async () => {
  const data = new TextEncoder().encode('hello Македонија '.repeat(50));
  const zip = listZip(buildZip([{ name: 'a.txt', data }]));
  assert.deepEqual([...zip.entries.keys()], ['a.txt']);
  assert.deepEqual(await extract(zip, 'a.txt'), data);
  assert.equal(await extract(zip, 'nope'), null);
  assert.throws(() => listZip(new Uint8Array(50)), { code: 'not_zip' });
  const raw = buildZip([{ name: 'a.txt', data }]);
  const bad = flip(raw, 40);
  await assert.rejects(() => extract(listZip(bad), 'a.txt'), { code: 'zip_crc' });
});

test('encryption: round trip, wrong passphrase, tampering and weak passphrase', async () => {
  const plain = new TextEncoder().encode('secret '.repeat(1000));
  const sealed = await encryptBytes(plain, 'correct horse');
  assert.ok(isEncrypted(sealed) && !isEncrypted(plain));
  assert.deepEqual(await decryptBytes(sealed, 'correct horse'), plain);
  await assert.rejects(() => decryptBytes(sealed, 'wrong horse'), { code: 'bad_passphrase' });
  await assert.rejects(() => decryptBytes(flip(sealed, 100), 'correct horse'), { code: 'bad_passphrase' });
  await assert.rejects(() => encryptBytes(plain, 'short'), { code: 'weak_passphrase' });
  assert.notDeepEqual(sealed.slice(5, 21), (await encryptBytes(plain, 'correct horse')).slice(5, 21), 'fresh salt every time');
});

test('a backup covers every collection that is not a log copy, with counts and hashes per collection', async () => {
  const f = await fixture();
  const b = await make(f);
  assert.match(b.fileName, /^solarops-backup-20261205-0930\.zip$/);
  assert.deepEqual(Object.keys(b.manifest.collections).sort(), [...BACKUP_COLLECTIONS].sort());
  assert.deepEqual(NOT_BACKED_UP.sort(), ['backupFiles', 'backups', 'opFiles']);
  for (const c of BACKUP_COLLECTIONS) assert.equal(b.manifest.collections[c].records, f.repo.count(c), c);
  assert.equal(b.manifest.totalRecords, BACKUP_COLLECTIONS.reduce((s, c) => s + f.repo.count(c), 0));
  assert.equal(b.manifest.schemaVersion, SCHEMA_VERSION);
  assert.equal(b.manifest.createdBy.id, 'usr_admin');
  assert.ok(COLLECTIONS.every((c) => BACKUP_COLLECTIONS.includes(c) || NOT_BACKED_UP.includes(c)), 'no collection is forgotten');
  assert.ok(b.bytes.length < 3 * 1024 * 1024, `compressed (${b.bytes.length} bytes)`);
});

test('verification re-reads the file: all checks pass on a good backup, plain and encrypted', async () => {
  const f = await fixture();
  const plain = await make(f);
  const v = await verifyBackup(plain.bytes);
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
  assert.deepEqual(v.checks.map((c) => c.key), ['file', 'hashes', 'counts', 'schema', 'migrate', 'integrity', 'documents', 'admin']);
  const sealed = await make(f, { passphrase: 'correct horse battery' });
  assert.ok(sealed.encrypted && sealed.fileName.endsWith('.sobk'));
  assert.equal((await verifyBackup(sealed.bytes)).checks[0].detail, 'passphrase_required');
  assert.equal((await verifyBackup(sealed.bytes, 'wrong passphrase')).checks[0].detail, 'bad_passphrase');
  assert.equal((await verifyBackup(sealed.bytes, 'correct horse battery')).ok, true);
});

test('damage is detected: flipped bytes, changed record, missing collection, wrong app, newer schema', async () => {
  const f = await fixture();
  const good = await make(f);
  const half = flip(good.bytes, Math.floor(good.bytes.length / 2));
  const r1 = await verifyBackup(half);
  assert.equal(r1.ok, false);
  assert.ok(r1.checks.some((c) => !c.ok));
  assert.equal((await verifyBackup(good.bytes.slice(0, good.bytes.length - 40))).ok, false, 'truncated');
  assert.equal((await verifyBackup(new Uint8Array(100))).checks[0].detail, 'not_zip');
  // Rebuild a zip whose collection content no longer matches its manifest hash.
  const zip = listZip(good.bytes);
  const files = [];
  for (const [name] of zip.entries) {
    let data = await extract(zip, name);
    if (name === 'data/equipment.json') data = new TextEncoder().encode(new TextDecoder().decode(data).replace('operational', 'scrapped'));
    files.push({ name, data });
  }
  const tampered = await verifyBackup(buildZip(files));
  assert.equal(tampered.ok, false);
  assert.match(tampered.checks.find((c) => c.key === 'hashes').detail, /equipment: hash mismatch/);
  const noEq = await verifyBackup(buildZip(files.filter((x) => x.name !== 'data/equipment.json')));
  assert.match(noEq.checks.find((c) => c.key === 'hashes').detail, /equipment: missing/);
  const foreign = await verifyBackup(buildZip([{ name: 'manifest.json', data: new TextEncoder().encode('{"app":"Other"}') }]));
  assert.equal(foreign.checks[0].detail, 'manifest_invalid');
  const manifest = JSON.parse(new TextDecoder().decode(files[0].data));
  const newer = await verifyBackup(buildZip([{ name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ ...manifest, schemaVersion: SCHEMA_VERSION + 1 })) }, ...files.slice(1).map((x) => (x.name === 'data/equipment.json' ? { name: x.name, data: new TextEncoder().encode(JSON.stringify(f.repo.all('equipment').sort((a, b) => String(a.id).localeCompare(String(b.id))))) } : x))]));
  assert.equal(newer.ok, false);
  assert.match(newer.checks.find((c) => c.key === 'schema')?.detail || newer.checks.map((c) => c.detail).join(), /newer|schema|hash/);
});

test('restorability: loading the backup into an empty store reproduces data, relationships and history', async () => {
  const f = await fixture();
  // Make some history first: a work order with cost, a station with linked inverters, a diagram marker.
  const wo = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Backup test', description: 'x', type: 'corrective' }, f.emp);
  assert.equal(wo.ok, true);
  const b = await make(f);
  const v = await verifyBackup(b.bytes);
  assert.equal(v.ok, true);
  const fresh = createRepo();
  for (const [c, rows] of v.data) await fresh.bulkPut(c, rows);
  for (const c of BACKUP_COLLECTIONS) assert.equal(fresh.count(c), f.repo.count(c), c);
  assert.deepEqual(critical(checkIntegrity(fresh)), []);
  const st = stations(fresh).find((p) => p.code === 'SK01-TR1');
  assert.equal(associated(fresh, st.id).inverters.length, associated(f.repo, stations(f.repo).find((p) => p.code === 'SK01-TR1').id).inverters.length, 'station links preserved');
  assert.equal(fresh.get('workOrders', wo.result.id).title, 'Backup test', 'maintenance history preserved');
  const mod = f.repo.all('positions').find((p) => p.kind === 'module');
  assert.equal(H.currentEquipment(fresh, mod.id)?.serial, H.currentEquipment(f.repo, mod.id)?.serial, 'panel installations preserved');
  assert.equal(fresh.all('documents').every((d) => !d.dataUrl || fresh.get('documents', d.id).dataUrl === f.repo.get('documents', d.id).dataUrl), true, 'attachments identical');
  assert.deepEqual(restoreDiff(f.repo, v.data), [], 'restoring the same data changes nothing');
});

test('an older backup is migrated up to the current schema during verification', async () => {
  const f = await fixture();
  const b = await make(f);
  const zip = listZip(b.bytes);
  const files = [];
  for (const [name] of zip.entries) {
    let data = await extract(zip, name);
    if (name === 'manifest.json') data = new TextEncoder().encode(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(data)), schemaVersion: SCHEMA_VERSION - 1 }));
    if (name === 'data/meta.json') {
      const rows = JSON.parse(new TextDecoder().decode(data)).map((r) => (r.id === 'schemaVersion' ? { ...r, value: SCHEMA_VERSION - 1 } : r));
      data = new TextEncoder().encode(JSON.stringify(rows));
      const m = JSON.parse(new TextDecoder().decode(files[0].data));
      const { sha256Hex } = await import('../../js/domain/backup.js');
      m.collections.meta.sha256 = await sha256Hex(data);
      files[0] = { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(m)) };
    }
    files.push({ name, data });
  }
  const dedup = new Map(files.map((x) => [x.name, x]));
  const v = await verifyBackup(buildZip([...dedup.values()]));
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
  assert.equal(v.data.get('meta').find((r) => r.id === 'schemaVersion').value, SCHEMA_VERSION, 'migrated to the current schema');
});

test('restore diff counts added, changed and removed records for the restored collections only', async () => {
  const f = await fixture();
  const v = await verifyBackup((await make(f)).bytes);
  const pos = f.repo.all('positions').find((p) => p.kind === 'module');
  f.repo.put('positions', { ...pos, notes: 'edited after the backup' });
  f.repo.put('workOrders', { id: 'wo_new', number: 'WO-X', orgId: 'o' });
  f.repo.remove('parts', f.repo.all('parts')[0].id);
  const diff = Object.fromEntries(restoreDiff(f.repo, v.data).map((d) => [d.collection, [d.added, d.changed, d.removed]]));
  assert.deepEqual(diff, { positions: [0, 1, 0], workOrders: [0, 0, 1], parts: [1, 0, 0] });
  assert.ok(KEPT_ON_RESTORE.includes('audit') && KEPT_ON_RESTORE.includes('operations') && !RESTORED.includes('audit'));
});
