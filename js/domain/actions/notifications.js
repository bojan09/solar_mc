import { CATEGORIES, mandatoryCategory, recipientsFor, NOTIFY_RETENTION_DAYS } from '../notifications.js';
import { ROLE_IDS } from '../permissions.js';
import { warrantyState, FINAL } from '../lifecycle.js';
import { addDays, isoDate } from '../../core/dates.js';

const own = (ctx, id) => { const n = ctx.repo.get('notifications', id); return n && n.userId === ctx.actor.id ? n : null; };
const note = (ctx, n) => ({ collection: 'notifications', record: { ...n, readAt: ctx.now } });

// Reading and preferences are the user's own data: no audit entries.
export const read = {
  cap: 'view',
  validate: (ctx, { id }) => (own(ctx, id) ? null : 'not_found'),
  apply(ctx, { id }) {
    const n = own(ctx, id);
    if (n.readAt) return { noop: true, result: {} };
    return { writes: [note(ctx, n)], silent: true, result: {} };
  },
};

export const readAll = {
  cap: 'view',
  validate: (ctx, { category }) => (category && !CATEGORIES.includes(category) ? 'invalid_category' : null),
  apply(ctx, { category }) {
    const rows = ctx.repo.where('notifications', (n) => n.userId === ctx.actor.id && !n.readAt && (!category || n.category === category));
    if (!rows.length) return { noop: true, result: { count: 0 } };
    return { writes: rows.map((n) => note(ctx, n)), silent: true, result: { count: rows.length } };
  },
};

export const prefs = {
  cap: 'view',
  validate(ctx, { category, enabled }) {
    if (!CATEGORIES.includes(category)) return 'invalid_category';
    if (typeof enabled !== 'boolean') return 'invalid_value';
    if (!enabled && mandatoryCategory(category)) return 'mandatory_category';
    return null;
  },
  apply(ctx, { category, enabled }) {
    const user = ctx.repo.get('users', ctx.actor.id);
    const next = { ...(user.notificationPrefs || {}) };
    if (enabled) delete next[category]; else next[category] = false;
    return { writes: [{ collection: 'users', record: { ...user, notificationPrefs: next, updatedAt: ctx.now, updatedBy: ctx.actor.id } }], silent: true, result: {} };
  },
};

// Admin matrix: which roles receive a category. Admin always receives.
export const rules = {
  cap: 'manageRoles',
  validate(ctx, { roleId, category, enabled }) {
    if (!ROLE_IDS.includes(roleId) || roleId === 'admin') return 'invalid_role';
    if (!CATEGORIES.includes(category)) return 'invalid_category';
    return typeof enabled === 'boolean' ? null : 'invalid_value';
  },
  apply(ctx, { roleId, category, enabled }) {
    const all = structuredClone(ctx.settings.notificationRules || {});
    all[roleId] = { ...(all[roleId] || {}) };
    if (enabled) delete all[roleId][category]; else all[roleId][category] = false;
    if (!Object.keys(all[roleId]).length) delete all[roleId];
    const org = { ...ctx.org, settings: { ...ctx.settings, notificationRules: all }, updatedAt: ctx.now, updatedBy: ctx.actor.id };
    return {
      writes: [{ collection: 'orgs', record: org }], entityType: 'role', entityId: roleId, before: { enabled: !enabled }, after: { enabled },
      summary: { key: enabled ? 'audit.notif.ruleOn' : 'audit.notif.ruleOff', params: { role: { t: `role.${roleId}` }, category: { t: `notif.cat.${category}` } } },
    };
  },
};

// Daily housekeeping (system actor, idempotent): warranty-expiring alerts, and pruning of old read rows.
export const sweep = {
  cap: 'view',
  validate: (ctx) => (ctx.actor.id === 'system' ? null : 'forbidden'),
  apply(ctx) {
    const { repo, today } = ctx;
    const notify = [];
    const known = new Set(repo.all('notifications').filter((n) => n.event === 'warranty.expiring').map((n) => n.dedupeKey));
    const to = recipientsFor(repo, 'warranty');
    for (const eq of repo.all('equipment')) {
      if (FINAL.includes(eq.lifecycle) || warrantyState(eq, today) !== 'expiring') continue;
      const link = `#/units/${eq.id}`;
      const days = Math.round((Date.parse(eq.warrantyEnd) - Date.parse(today)) / 86400000);
      for (const u of to) {
        if (known.has(`warranty.expiring|${link}|${u.id}`)) continue;
        notify.push({ userId: u.id, event: 'warranty.expiring', title: { key: 'notify.warrantyExpiring', params: { serial: eq.serial || eq.assetCode, days } }, link });
      }
    }
    const cutoff = `${isoDate(addDays(today, -NOTIFY_RETENTION_DAYS))}T00:00:00Z`;
    const deletes = repo.where('notifications', (n) => n.readAt && n.at < cutoff).map((n) => ({ collection: 'notifications', id: n.id }));
    if (!notify.length && !deletes.length) return { noop: true, result: {} };
    return { writes: [], deletes, notify, silent: true, result: { alerts: notify.length, pruned: deletes.length } };
  },
};
