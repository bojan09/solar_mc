import * as dashboard from './views/dashboard.js';
import * as sites from './views/sites.js';
import * as site from './views/site.js';
import * as block from './views/block.js';
import * as equipment from './views/equipment.js';
import * as position from './views/position.js';
import * as unit from './views/unit.js';
import * as activity from './views/activity.js';
import * as search from './views/search.js';
import * as notfound from './views/notfound.js';

export const ROUTES = [
  { path: '/', view: dashboard, nav: 'dashboard' },
  { path: '/sites', view: sites, nav: 'sites' },
  { path: '/sites/:id', view: site, nav: 'sites' },
  { path: '/blocks/:id', view: block, nav: 'sites' },
  { path: '/equipment', view: equipment, nav: 'equipment' },
  { path: '/positions/:id', view: position, nav: 'equipment' },
  { path: '/units/:id', view: unit, nav: 'equipment' },
  { path: '/activity', view: activity, nav: 'activity' },
  { path: '/search', view: search, nav: null },
  { path: '*', view: notfound, nav: null },
];

// Only modules that exist are listed; later milestones append entries (no dead links).
export const NAV = [
  { group: 'overview', items: [{ key: 'dashboard', href: '#/', icon: 'layout-dashboard' }] },
  { group: 'assets', items: [{ key: 'sites', href: '#/sites', icon: 'map-pin' }, { key: 'equipment', href: '#/equipment', icon: 'cpu' }] },
  { group: 'insights', items: [{ key: 'activity', href: '#/activity', icon: 'activity' }] },
];

export const BOTTOM = [
  { key: 'dashboard', href: '#/', icon: 'home' },
  { key: 'sites', href: '#/sites', icon: 'map-pin' },
  { key: 'equipment', href: '#/equipment', icon: 'cpu' },
  { key: 'activity', href: '#/activity', icon: 'activity' },
  { key: 'more', action: 'openNav', icon: 'more-horizontal' },
];
