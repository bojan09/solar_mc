import { ROLE_IDS, ALL_CAPS, NON_DELEGABLE, can } from '../permissions.js';
import { withDemoPin } from '../auth.js';
import { rules, check } from '../../core/validate.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const FIELDS = ['name', 'email', 'phone', 'employeeNo', 'jobTitle', 'departmentId'];
const uAudit = (u, key, params = {}) => ({ entityType: 'user', entityId: u.id, summary: { key, params: { name: u.name, ...params } } });
const activeAdmins = (repo) => repo.where('users', (u) => u.active && u.role === 'admin');

function validateFields(ctx, f, selfId) {
  if ('name' in f && check(f.name, [rules.required(), rules.minLen(3)])) return 'name_required';
  if ('email' in f) {
    const e = check(f.email, [rules.required(), rules.email()]);
    if (e) return e === 'required' ? 'email_required' : 'invalid_email';
    const em = String(f.email).trim().toLowerCase();
    if (ctx.repo.all('users').some((u) => u.id !== selfId && String(u.email || '').toLowerCase() === em)) return 'email_taken';
  }
  if (f.employeeNo && ctx.repo.all('users').some((u) => u.id !== selfId && u.employeeNo === String(f.employeeNo).trim())) return 'employee_no_taken';
  if (f.departmentId && !ctx.repo.get('departments', f.departmentId)) return 'not_found';
  return null;
}
const norm = (f) => Object.fromEntries(Object.entries(f).filter(([k]) => FIELDS.includes(k)).map(([k, v]) => [k, v == null ? '' : String(v).trim()]).map(([k, v]) => [k, k === 'departmentId' && !v ? null : v]));

export const create = {
  cap: 'manageEmployees',
  validate(ctx, p) {
    if (!('name' in p)) return 'name_required';
    if (!('email' in p)) return 'email_required';
    if (!ROLE_IDS.includes(p.role)) return 'invalid_role';
    return validateFields(ctx, p, null);
  },
  apply(ctx, p) {
    const u = withDemoPin({
      id: ctx.newId('usr'), role: p.role, active: true, permOverrides: {}, notificationPrefs: {}, siteIds: [], deactivatedReason: null,
      employeeNo: '', jobTitle: '', phone: '', departmentId: null, ...norm(p), ...meta(ctx),
    });
    return { writes: [{ collection: 'users', record: u }], ...uAudit(u, 'audit.employee.create', { role: { t: `role.${u.role}` } }), after: { role: u.role }, result: { id: u.id } };
  },
};

export const update = {
  cap: 'manageEmployees',
  validate(ctx, { userId, changes = {} }) {
    if (!ctx.repo.get('users', userId)) return 'not_found';
    for (const k of Object.keys(changes)) if (!FIELDS.includes(k)) return 'invalid_field';
    return validateFields(ctx, changes, userId);
  },
  apply(ctx, { userId, changes }) {
    const u = ctx.repo.get('users', userId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(norm(changes))) if ((u[k] ?? '') !== (v ?? '')) { before[k] = u[k] ?? null; after[k] = v; }
    return { noop: !Object.keys(after).length, writes: [{ collection: 'users', record: stamp(ctx, { ...u, ...after }) }], before, after, ...uAudit(u, 'audit.employee.update', { fields: Object.keys(after).join(', ') }) };
  },
};

export const setActive = {
  cap: 'manageEmployees',
  validate(ctx, { userId, active, reason }) {
    const u = ctx.repo.get('users', userId);
    if (!u) return 'not_found';
    if (u.active === !!active) return 'no_change';
    if (!active) {
      if (u.id === ctx.actor.id) return 'cannot_deactivate_self';
      if (u.role === 'admin' && activeAdmins(ctx.repo).length <= 1) return 'last_admin';
      if (!String(reason || '').trim()) return 'reason_required';
    }
    return null;
  },
  apply(ctx, { userId, active, reason }) {
    const u = ctx.repo.get('users', userId);
    const r = active ? null : String(reason).trim();
    return {
      writes: [{ collection: 'users', record: stamp(ctx, { ...u, active: !!active, deactivatedReason: r, deactivatedAt: active ? null : ctx.now }) }],
      before: { active: u.active }, after: { active: !!active }, reason: r, ...uAudit(u, active ? 'audit.employee.activate' : 'audit.employee.deactivate'),
    };
  },
};

export const setRole = {
  cap: 'manageEmployees',
  validate(ctx, { userId, role }) {
    const u = ctx.repo.get('users', userId);
    if (!u) return 'not_found';
    if (!ROLE_IDS.includes(role)) return 'invalid_role';
    if (u.role === role) return 'no_change';
    if (u.id === ctx.actor.id) return 'cannot_change_own_role';
    if (u.role === 'admin' && u.active && activeAdmins(ctx.repo).length <= 1) return 'last_admin';
    return null;
  },
  apply(ctx, { userId, role }) {
    const u = ctx.repo.get('users', userId);
    return {
      writes: [{ collection: 'users', record: stamp(ctx, { ...u, role }) }], before: { role: u.role }, after: { role },
      ...uAudit(u, 'audit.employee.role', { from: { t: `role.${u.role}` }, to: { t: `role.${role}` } }),
    };
  },
};

// overrides: { cap: true | false | null } — null removes the override (role decides again).
export const setOverrides = {
  cap: 'manageRoles',
  validate(ctx, { userId, overrides = {} }) {
    const u = ctx.repo.get('users', userId);
    if (!u) return 'not_found';
    if (u.role === 'admin') return 'role_locked';
    for (const [k, v] of Object.entries(overrides)) if (!ALL_CAPS.includes(k) || ![true, false, null].includes(v)) return 'invalid_field';
    for (const [k, v] of Object.entries(overrides)) if (v === true && NON_DELEGABLE.includes(k)) return 'not_delegable';
    return null;
  },
  apply(ctx, { userId, overrides }) {
    const u = ctx.repo.get('users', userId);
    const next = { ...(u.permOverrides || {}) };
    for (const [k, v] of Object.entries(overrides)) { if (v === null) delete next[k]; else next[k] = v; }
    return {
      noop: JSON.stringify(next) === JSON.stringify(u.permOverrides || {}),
      writes: [{ collection: 'users', record: stamp(ctx, { ...u, permOverrides: next }) }], before: { permOverrides: u.permOverrides || {} }, after: { permOverrides: next },
      ...uAudit(u, 'audit.employee.overrides', { fields: Object.keys(overrides).join(', ') }),
    };
  },
};

// Plants (site positions) this employee is responsible for.
export const setResponsibilities = {
  cap: 'manageEmployees',
  validate(ctx, { userId, siteIds = [] }) {
    if (!ctx.repo.get('users', userId)) return 'not_found';
    return siteIds.every((id) => ctx.repo.get('positions', id)?.kind === 'site') ? null : 'not_found';
  },
  apply(ctx, { userId, siteIds }) {
    const u = ctx.repo.get('users', userId);
    const next = [...new Set(siteIds)].sort();
    return {
      noop: JSON.stringify(next) === JSON.stringify([...(u.siteIds || [])].sort()),
      writes: [{ collection: 'users', record: stamp(ctx, { ...u, siteIds: next }) }], before: { siteIds: u.siteIds || [] }, after: { siteIds: next },
      ...uAudit(u, 'audit.employee.sites', { sites: next.map((id) => ctx.repo.get('positions', id).code).join(', ') || '—' }),
    };
  },
};

export const deptCreate = {
  cap: 'manageEmployees',
  validate(ctx, { name, headId }) {
    if (check(name, [rules.required(), rules.minLen(2)])) return 'name_required';
    if (ctx.repo.all('departments').some((d) => d.name.toLowerCase() === String(name).trim().toLowerCase())) return 'name_taken';
    return headId && !ctx.repo.get('users', headId) ? 'not_found' : null;
  },
  apply(ctx, { name, headId }) {
    const d = { id: ctx.newId('dep'), name: String(name).trim(), headId: headId || null, ...meta(ctx) };
    return { writes: [{ collection: 'departments', record: d }], entityType: 'department', entityId: d.id, summary: { key: 'audit.department.create', params: { name: d.name } }, result: { id: d.id } };
  },
};

export const deptUpdate = {
  cap: 'manageEmployees',
  validate(ctx, { departmentId, changes = {} }) {
    if (!ctx.repo.get('departments', departmentId)) return 'not_found';
    for (const k of Object.keys(changes)) if (!['name', 'headId'].includes(k)) return 'invalid_field';
    if ('name' in changes) {
      if (check(changes.name, [rules.required(), rules.minLen(2)])) return 'name_required';
      if (ctx.repo.all('departments').some((d) => d.id !== departmentId && d.name.toLowerCase() === String(changes.name).trim().toLowerCase())) return 'name_taken';
    }
    return changes.headId && !ctx.repo.get('users', changes.headId) ? 'not_found' : null;
  },
  apply(ctx, { departmentId, changes }) {
    const d = ctx.repo.get('departments', departmentId);
    const next = { ...d, ...('name' in changes ? { name: String(changes.name).trim() } : {}), ...('headId' in changes ? { headId: changes.headId || null } : {}) };
    return { writes: [{ collection: 'departments', record: stamp(ctx, next) }], entityType: 'department', entityId: d.id, before: { name: d.name, headId: d.headId }, after: { name: next.name, headId: next.headId }, summary: { key: 'audit.department.update', params: { name: next.name } } };
  },
};

// Role matrix: grant or revoke one capability on one role. Admin is locked.
export const roleSetCap = {
  cap: 'manageRoles',
  validate(ctx, { roleId, cap, granted }) {
    const role = ctx.settings.roles?.[roleId];
    if (!role) return 'invalid_role';
    if (role.locked) return 'role_locked';
    if (!ALL_CAPS.includes(cap)) return 'invalid_field';
    if (granted && NON_DELEGABLE.includes(cap)) return 'not_delegable';
    return role.caps.includes(cap) === !!granted ? 'no_change' : null;
  },
  apply(ctx, { roleId, cap, granted }) {
    const roles = structuredClone(ctx.settings.roles);
    const caps = new Set(roles[roleId].caps);
    if (granted) caps.add(cap); else caps.delete(cap);
    roles[roleId].caps = [...caps];
    const org = { ...ctx.org, settings: { ...ctx.settings, roles }, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return {
      writes: [{ collection: 'orgs', record: org }], entityType: 'role', entityId: roleId, before: { [cap]: !granted }, after: { [cap]: !!granted },
      summary: { key: granted ? 'audit.role.grant' : 'audit.role.revoke', params: { role: { t: `role.${roleId}` }, cap: { t: `perm.caps.${cap}` } } },
    };
  },
};

// Field mode (V2.11): the role's users get the simplified menu and My work as home. Admin is locked.
export const roleSetField = {
  cap: 'manageRoles',
  validate(ctx, { roleId, field }) {
    const role = ctx.settings.roles?.[roleId];
    if (!role) return 'invalid_role';
    if (role.locked) return 'role_locked';
    return !!role.field === !!field ? 'no_change' : null;
  },
  apply(ctx, { roleId, field }) {
    const roles = structuredClone(ctx.settings.roles);
    roles[roleId].field = !!field;
    const org = { ...ctx.org, settings: { ...ctx.settings, roles }, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return {
      writes: [{ collection: 'orgs', record: org }], entityType: 'role', entityId: roleId, before: { field: !field }, after: { field: !!field },
      summary: { key: field ? 'audit.role.fieldOn' : 'audit.role.fieldOff', params: { role: { t: `role.${roleId}` } } },
    };
  },
};

export { can };
