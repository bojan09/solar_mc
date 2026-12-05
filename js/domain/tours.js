// V3.3 interactive tours. A tour is data: an id, the roles it is for, the screen it runs on and an ordered list of steps.
// Every step names a semantic target (resolved to a CSS selector in ui/tourTargets.js) and a translation key.
// Tours only explain; they never perform an action for the person.
export const ROLES = ['admin', 'technician', 'viewer'];
const ALL = ROLES;

export const TOURS = [
  { id: 'app', roles: ALL, route: null, steps: [
    { id: 'menu', target: 'sidebar' }, { id: 'search', target: 'search' }, { id: 'bell', target: 'bell' }, { id: 'help', target: 'help' }, { id: 'user', target: 'userMenu' },
  ] },
  { id: 'dashboard', roles: ['admin', 'viewer'], route: '#/', steps: [
    { id: 'attention', target: 'attention' }, { id: 'fleet', target: 'fleet' }, { id: 'week', target: 'week' },
  ] },
  { id: 'mywork', roles: ['technician'], route: '#/my', steps: [
    { id: 'page', target: 'pageTitle' }, { id: 'jobs', target: 'jobCard', optional: true }, { id: 'actions', target: 'jobActions', optional: true },
  ] },
  { id: 'workorders', roles: ALL, route: '#/work-orders', steps: [
    { id: 'filters', target: 'woFilters' }, { id: 'chips', target: 'woChips' }, { id: 'list', target: 'tableWrap' },
  ] },
  { id: 'equipment', roles: ALL, route: '#/equipment', steps: [
    { id: 'tabs', target: 'tabs' }, { id: 'register', target: 'tableWrap' },
  ] },
  { id: 'access', roles: ['admin'], route: '#/roles', steps: [
    { id: 'roles', target: 'permMatrix' }, { id: 'rules', target: 'notifRules' },
  ] },
];

export const tourById = (id) => TOURS.find((t) => t.id === id) || null;
export const tourRecordId = (userId, tourId) => `tour_${userId}_${tourId}`;
export const toursForRole = (role) => TOURS.filter((t) => t.roles.includes(role));
// "This page" tour: the first role tour bound to the current route.
export const tourForRoute = (role, hash) => {
  const base = String(hash || '#/').split('?')[0] || '#/';
  return toursForRole(role).find((t) => t.route && t.route === (base === '#' ? '#/' : base)) || null;
};
// Status of one tour for one person: not_started | in_progress | completed | skipped.
export function tourStatus(repo, userId, tourId) {
  const r = repo.get('tourProgress', tourRecordId(userId, tourId));
  return { status: r?.status || 'not_started', completions: r?.completions || 0, completedAt: r?.completedAt || null, rec: r || null };
}
