import { html } from '../html.js';
import { icon } from '../icons.js';

// Assignee display (UI fixes after V2.8): initials avatar + name; unassigned is an explicit amber badge.
const TONES = 6;
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

export function avatar(app, id, { size = 'sm' } = {}) {
  const u = id && app.repo.get('users', id);
  if (!u) return '';
  return html`<span class="avatar avatar-${size} av-${hash(u.id) % TONES}" title="${u.name}" role="img" aria-label="${u.name}">${initials(u.name)}</span>`;
}

export function unassignedBadge(app) {
  return html`<span class="badge badge-warn">${icon('user-x', 12)}${app.t('wo.unassigned')}</span>`;
}

// Avatar + name, or the unassigned badge. `compact` shows only the avatar (name stays in title / aria-label).
export function person(app, id, { compact = false } = {}) {
  const u = id && app.repo.get('users', id);
  if (!u) return unassignedBadge(app);
  return compact ? avatar(app, id) : html`<span class="person">${avatar(app, id)}<span class="person-name">${u.name}</span></span>`;
}
