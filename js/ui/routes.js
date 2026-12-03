import * as dashboard from './views/dashboard.js';
import * as sites from './views/sites.js';
import * as site from './views/site.js';
import * as block from './views/block.js';
import * as equipment from './views/equipment.js';
import * as position from './views/position.js';
import * as unit from './views/unit.js';
import * as activity from './views/activity.js';
import * as search from './views/search.js';
import * as workorders from './views/workorders.js';
import * as woNew from './views/woNew.js';
import * as wo from './views/wo.js';
import * as approvals from './views/approvals.js';
import * as scan from './views/scan.js';
import * as qr from './views/q.js';
import * as notfound from './views/notfound.js';

export const ROUTES = [
  { path: '/', view: dashboard, nav: 'dashboard' },
  { path: '/sites', view: sites, nav: 'sites' },
  { path: '/sites/:id', view: site, nav: 'sites' },
  { path: '/blocks/:id', view: block, nav: 'sites' },
  { path: '/equipment', view: equipment, nav: 'equipment' },
  { path: '/positions/:id', view: position, nav: 'equipment' },
  { path: '/units/:id', view: unit, nav: 'equipment' },
  { path: '/work-orders', view: workorders, nav: 'workOrders' },
  { path: '/work-orders/new', view: woNew, nav: 'report' },
  { path: '/work-orders/:id', view: wo, nav: 'workOrders' },
  { path: '/approvals', view: approvals, nav: 'approvals' },
  { path: '/scan', view: scan, nav: 'scan' },
  { path: '/q/:id', view: qr, nav: null },
  { path: '/activity', view: activity, nav: 'activity' },
  { path: '/search', view: search, nav: null },
  { path: '*', view: notfound, nav: null },
];

// Only modules that exist are listed; later milestones append entries (no dead links).
export const NAV = [
  { group: 'overview', items: [{ key: 'dashboard', href: '#/', icon: 'layout-dashboard' }] },
  { group: 'assets', items: [{ key: 'sites', href: '#/sites', icon: 'map-pin' }, { key: 'equipment', href: '#/equipment', icon: 'cpu' }, { key: 'scan', href: '#/scan', icon: 'qr-code' }] },
  { group: 'maintenance', items: [{ key: 'workOrders', href: '#/work-orders', icon: 'wrench' }, { key: 'approvals', href: '#/approvals', icon: 'user-check' }] },
  { group: 'insights', items: [{ key: 'activity', href: '#/activity', icon: 'activity' }] },
];

export const BOTTOM = [
  { key: 'dashboard', href: '#/', icon: 'home' },
  { key: 'myWork', href: '#/work-orders?filter=mine', icon: 'wrench', nav: 'workOrders' },
  { key: 'scan', href: '#/scan', icon: 'qr-code' },
  { key: 'report', href: '#/work-orders/new', icon: 'plus-circle' },
  { key: 'more', action: 'openNav', icon: 'more-horizontal' },
];
