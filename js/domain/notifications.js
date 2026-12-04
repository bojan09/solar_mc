import { can } from './permissions.js';

// V2.15 notifications: events belong to categories; recipients come from a role matrix; users can mute
// categories (never the mandatory events); repeated unread alerts are merged.
export const CATEGORIES = ['assignments', 'faults', 'woStatus', 'maintenance', 'inventory', 'warranty', 'inspections', 'approvals'];
export const CATEGORY_ICON = {
  assignments: 'user-check', faults: 'alert-triangle', woStatus: 'clipboard-list', maintenance: 'calendar', inventory: 'package',
  warranty: 'shield-check', inspections: 'clipboard-check', approvals: 'circle-check', system: 'info',
};

export const EVENT_CATEGORY = {
  'wo.assigned': 'assignments', 'inspection.assigned': 'assignments',
  'fault.critical': 'faults', 'fault.reported': 'faults',
  'wo.created': 'woStatus', 'wo.completed': 'woStatus', 'wo.closed': 'woStatus', 'wo.rework': 'woStatus', 'wo.declined': 'woStatus', 'wo.status': 'woStatus',
  'pm.due': 'maintenance', 'pm.overdue': 'maintenance', 'pm.woCreated': 'maintenance',
  'stock.low': 'inventory', 'parts.arrived': 'inventory',
  'warranty.expiring': 'warranty',
  'inspection.submitted': 'inspections', 'inspection.reviewed': 'inspections',
  'approval.requested': 'approvals', 'approval.decided': 'approvals',
};
export const MANDATORY_EVENTS = ['wo.assigned', 'inspection.assigned', 'approval.requested'];
export const categoryOf = (event) => EVENT_CATEGORY[event] || 'system';
export const isMandatory = (event) => MANDATORY_EVENTS.includes(event);
export const mandatoryCategory = (cat) => Object.entries(EVENT_CATEGORY).filter(([, c]) => c === cat).every(([e]) => isMandatory(e));

// Broadcast recipients by capability (who the category is "for"); individual events (assignments) name their user.
export const CATEGORY_CAPS = {
  faults: ['assignWO'], woStatus: ['assignWO'], maintenance: ['assignWO'], inspections: ['assignWO'],
  inventory: ['assignWO', 'manageInventory'], warranty: ['assignWO', 'approveEquipment'], approvals: ['approveEquipment'], assignments: [],
};
export const NOTIFY_RETENTION_DAYS = 60;

export const roleWants = (settings, role, cat) => role === 'admin' || settings?.notificationRules?.[role]?.[cat] !== false;
export const userWants = (user, event) => isMandatory(event) || user.notificationPrefs?.[categoryOf(event)] !== false;

// Active users who receive a category by default and are not switched off by the role matrix.
export function recipientsFor(repo, category) {
  const settings = repo.all('orgs')[0]?.settings;
  const caps = CATEGORY_CAPS[category] || [];
  return repo.where('users', (u) => u.active && caps.some((c) => can(u, c, settings)) && roleWants(settings, u.role, category));
}

// Turns an action's notify list into rows to write: filters, merges duplicates, one row per user and target.
export function planNotifications({ repo, actor, settings, now, newId }, list) {
  const out = [];
  const seen = new Set();
  for (const n of list) {
    if (n.userId === actor.id) continue;
    const user = repo.get('users', n.userId);
    if (!user || !user.active) continue;
    const category = categoryOf(n.event);
    if (!isMandatory(n.event) && !roleWants(settings, user.role, category)) continue;
    if (!userWants(user, n.event)) continue;
    const dedupeKey = `${n.event}|${n.link || ''}|${n.userId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const open = repo.where('notifications', (x) => x.userId === n.userId && !x.readAt && x.dedupeKey === dedupeKey)[0];
    if (open) out.push({ ...open, title: n.title, at: now, count: (open.count || 1) + 1, actorId: actor.id });
    else {
      out.push({
        id: newId('ntf'), orgId: actor.orgId, userId: n.userId, event: n.event, category, title: n.title, link: n.link || null,
        at: now, readAt: null, channel: 'inapp', actorId: actor.id, dedupeKey, count: 1,
      });
    }
  }
  return out;
}

// Idempotent normaliser shared with migration v15.
export function normaliseNotification(n) {
  const category = n.category || categoryOf(n.event);
  return { ...n, category, dedupeKey: n.dedupeKey ?? `${n.event}|${n.link || ''}|${n.userId}`, count: n.count || 1 };
}

export const mine = (repo, userId) => repo.where('notifications', (n) => n.userId === userId).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
export const unreadCount = (repo, userId) => repo.where('notifications', (n) => n.userId === userId && !n.readAt).length;
