import { withDemoPin } from '../domain/auth.js';

// Ordered, idempotent upgrades of stored data. Each step runs once and records meta.schemaVersion.
// Production translates the same list into SQL migrations.
export const MIGRATIONS = [
  { version: 2, name: 'user PIN hashes (prototype sign-in)', up(repo) {
    for (const u of repo.all('users')) if (!u.pinHash) repo.put('users', withDemoPin(u));
  } },
];
export const SCHEMA_VERSION = MIGRATIONS.at(-1).version;
// Stores older than this seed version predate migrations and are re-seeded once.
export const MIN_MIGRATABLE_SEED = 5;

export const schemaVersion = (repo) => repo.get('meta', 'schemaVersion')?.value ?? 1;

export function migrate(repo) {
  const applied = [];
  for (const m of MIGRATIONS) {
    if (m.version <= schemaVersion(repo)) continue;
    m.up(repo);
    repo.put('meta', { id: 'schemaVersion', value: m.version });
    applied.push(m.version);
  }
  return applied;
}
