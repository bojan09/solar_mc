// V2.5 Import & Export History (P4/P5). Every import, export, backup and restore writes one operation record.
// Records are append-only (no action edits or deletes them) and hash-chained: each holds the hash of the previous one, so
// any later change to a stored record is detectable. Generated files are kept in `opFiles` under a retention policy.
import { sha256 } from '../core/sha256.js';

export const OP_TYPES = ['export', 'import'];
export const OP_STATUS = ['success', 'partial', 'failed'];
export const FORMATS = ['xlsx', 'csv', 'pdf', 'json', 'zip', 'dxf'];
export const FILE_RETENTION = { count: 25, bytes: 50 * 1024 * 1024, maxFile: 25 * 1024 * 1024 };
export const GENESIS = '0'.repeat(64);
export const MAX_ERRORS = 200;

const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object'
  ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}` : JSON.stringify(v ?? null));
const body = (op) => { const { hash: _h, ...rest } = op; return rest; };
export const hashOf = (op) => sha256(stable(body(op)));

export const chainIn = (repo, coll) => repo.all(coll).sort((a, b) => a.seq - b.seq);
export const lastHashIn = (repo, coll) => chainIn(repo, coll).at(-1)?.hash || GENESIS;
export const chain = (repo) => chainIn(repo, 'operations');
export const lastHash = (repo) => lastHashIn(repo, 'operations');

// Number and sequence come from the organisation counters (written by the caller together with the record).
export function nextOp(ctx) {
  const seq = (ctx.org.counters?.op || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), op: seq } };
  return { seq, number: `OP-${String(seq).padStart(6, '0')}` };
}

const num = (n) => (Number.isFinite(Number(n)) && Number(n) >= 0 ? Math.floor(Number(n)) : 0);
// Builds the stored record. `fields`: type, status, format, fileName (original), generatedName, scope, counts, errors, fileId, ref, note.
export function buildOp(ctx, fields) {
  const { seq, number } = nextOp(ctx);
  const c = fields.counts || {};
  const op = {
    id: ctx.newId('op'), seq, number, orgId: ctx.actor.orgId, type: fields.type, status: fields.status || 'success',
    userId: ctx.actor.id, userName: ctx.actor.name || '', role: ctx.actor.role, at: ctx.now,
    format: fields.format || null, fileName: fields.fileName || null, generatedName: fields.generatedName || null, fileId: fields.fileId || null, fileBytes: num(fields.fileBytes),
    scope: { sites: fields.scope?.sites || [], blocks: fields.scope?.blocks || [], categories: fields.scope?.categories || [], datasets: fields.scope?.datasets || [], filters: fields.scope?.filters || {} },
    counts: { processed: num(c.processed), created: num(c.created), updated: num(c.updated), skipped: num(c.skipped), failed: num(c.failed) },
    errors: (fields.errors || []).slice(0, MAX_ERRORS).map((e) => ({ row: e.row ?? null, ref: e.ref ?? null, reason: String(e.reason || '').slice(0, 300) })),
    ref: fields.ref || null, note: String(fields.note || '').slice(0, 500), prevHash: lastHash(ctx.repo),
  };
  op.hash = hashOf(op);
  return op;
}

// Tamper check: sequence is contiguous, links match and every hash recomputes.
export function verifyChain(repo, coll = 'operations') {
  const ops = chainIn(repo, coll);
  let prev = GENESIS;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.seq !== i + 1 || op.prevHash !== prev || hashOf(op) !== op.hash) return { ok: false, brokenAt: op.number || op.id, count: ops.length };
    prev = op.hash;
  }
  return { ok: true, brokenAt: null, count: ops.length };
}

// A retained file the user can download again, or why not.
export function fileState(repo, op) {
  if (!op.fileId) return op.fileBytes > FILE_RETENTION.maxFile ? 'too_large' : 'none';
  return repo.get('opFiles', op.fileId) ? 'available' : 'expired';
}

// Which retained files to drop so that the newest ones fit the retention policy (oldest first).
export function filesToPurge(repo, incoming) {
  const files = [...repo.all('opFiles'), ...(incoming ? [incoming] : [])].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const keep = [];
  let bytes = 0;
  const drop = [];
  for (const f of files) {
    if (keep.length < FILE_RETENTION.count && bytes + f.size <= FILE_RETENTION.bytes) { keep.push(f); bytes += f.size; } else drop.push(f);
  }
  return drop.filter((f) => f.id !== incoming?.id);
}

export const roleLabelKey = (role) => `role.${role}`;
