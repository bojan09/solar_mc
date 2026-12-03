import { withDemoPin } from '../domain/auth.js';
import { DEFAULT_ROLES } from '../domain/permissions.js';
import { DEFAULT_DEPARTMENTS, EMPLOYEE_DEFAULTS } from '../domain/org.js';

// Ordered, idempotent upgrades of stored data. Each step runs once and records meta.schemaVersion.
// Production translates the same list into SQL migrations.
export const MIGRATIONS = [
  { version: 2, name: 'user PIN hashes (prototype sign-in)', up(repo) {
    for (const u of repo.all('users')) if (!u.pinHash) repo.put('users', withDemoPin(u));
  } },
  { version: 3, name: 'roles and permission matrix, departments, employee fields', up(repo) {
    for (const org of repo.all('orgs')) {
      if (org.settings?.roles) continue;
      const roles = structuredClone(DEFAULT_ROLES);
      // Keep what the old employee switches granted (V1 employeePerms) on the technician role.
      for (const [cap, on] of Object.entries(org.settings?.employeePerms || {})) if (on && !roles.technician.caps.includes(cap)) roles.technician.caps.push(cap);
      if (org.settings?.employeeDirectEquipment && !roles.technician.caps.includes('directEquipment')) roles.technician.caps.push('directEquipment');
      const { employeePerms, employeeDirectEquipment, ...settings } = org.settings || {};
      repo.put('orgs', { ...org, settings: { ...settings, roles } });
    }
    const orgId = repo.all('orgs')[0]?.id;
    if (!repo.count('departments')) for (const { headKey, ...d } of DEFAULT_DEPARTMENTS) repo.put('departments', { ...d, orgId, headId: repo.get('users', `usr_${headKey}`) ? `usr_${headKey}` : null });
    for (const u of repo.all('users')) {
      const next = { ...u, role: u.role === 'employee' ? 'technician' : u.role };
      for (const [k, v] of Object.entries(EMPLOYEE_DEFAULTS)) if (next[k] === undefined) next[k] = structuredClone(v);
      repo.put('users', next);
    }
  } },
];
MIGRATIONS.push({ version: 4, name: 'plant registry fields', up(repo) {
  const defaults = { status: 'operational', gridPoint: '', voltageLevel: '', mounting: 'ground', exportLimitKw: null, dso: '' };
  for (const p of repo.where('positions', (x) => x.kind === 'site')) {
    const next = { ...p };
    for (const [k, v] of Object.entries(defaults)) if (next[k] === undefined) next[k] = v;
    repo.put('positions', next);
  }
} });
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
