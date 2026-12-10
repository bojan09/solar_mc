import * as dashboard from './views/dashboard.js';
import * as sites from './views/sites.js';
import * as site from './views/site.js';
import * as stations from './views/stations.js';
import * as station from './views/station.js';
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
import * as inventory from './views/inventory.js';
import * as part from './views/part.js';
import * as suppliers from './views/suppliers.js';
import * as supplier from './views/supplier.js';
import * as purchaseOrders from './views/purchaseOrders.js';
import * as po from './views/po.js';
import * as pm from './views/pm.js';
import * as pmApply from './views/pmApply.js';
import * as pmPlan from './views/pmPlan.js';
import * as inspections from './views/inspections.js';
import * as inspection from './views/inspection.js';
import * as insTemplate from './views/insTemplate.js';
import * as employees from './views/employees.js';
import * as employee from './views/employee.js';
import * as notifications from './views/notifications.js';
import * as reliability from './views/reliability.js';
import * as costs from './views/costs.js';
import * as roles from './views/roles.js';
import * as exportPage from './views/exportPage.js';
import * as onboarding from './views/onboarding.js';
import * as tours from './views/tours.js';
import * as knowledge from './views/knowledge.js';
import * as knowledgeEdit from './views/knowledgeEdit.js';
import * as kbArticle from './views/kbArticle.js';
import * as kbIndex from './views/kb.js';
import * as academy from './views/academy.js';
import * as academyPath from './views/academyPath.js';
import * as lesson from './views/lesson.js';
import * as certificate from './views/certificate.js';
import * as support from './views/support.js';
import * as supportDetail from './views/supportDetail.js';
import * as supportNew from './views/supportNew.js';
import * as news from './views/news.js';
import * as backups from './views/backups.js';
import * as backupDetail from './views/backupDetail.js';
import * as history from './views/history.js';
import * as historyDetail from './views/historyDetail.js';
import * as catalog from './views/catalog.js';
import * as typePage from './views/typePage.js';
import * as modelPage from './views/modelPage.js';
import * as imports from './views/imports.js';
import * as importNew from './views/importNew.js';
import * as importDetail from './views/importDetail.js';
import * as qrLabels from './views/qrLabels.js';
import * as warehouse from './views/warehouse.js';
import * as faults from './views/faults.js';
import * as alarms from './views/alarms.js';
import * as ownerAlerts from './views/ownerAlerts.js';
import * as productionView from './views/production.js';
import * as contactsView from './views/contacts.js';
import * as plantMapView from './views/plantMapView.js';
import * as deadlinesView from './views/deadlines.js';
import * as faultNew from './views/faultNew.js';
import * as fault from './views/fault.js';
import * as my from './views/my.js';
import * as docLibrary from './views/docLibrary.js';
import * as docNew from './views/docNew.js';
import * as docDetail from './views/docDetail.js';
import * as notfound from './views/notfound.js';
import * as overview from './views/overview.js';
import * as readiness from './views/readiness.js';
import * as workload from './views/workload.js';
import * as warranty from './views/warranty.js';
import * as condition from './views/condition.js';
import * as replenishment from './views/replenishment.js';
import * as system from './views/system.js';
import * as dataQuality from './views/dataQuality.js';
import * as integrations from './views/integrations.js';
import * as structure from './views/structure.js';
import * as importPackage from './views/importPackage.js';
import * as adminHub from './views/adminHub.js';
import * as reportsHub from './views/reportsHub.js';
import * as incidents from './views/incidents.js';
import * as incidentNew from './views/incidentNew.js';
import * as incidentDetail from './views/incidentDetail.js';

export const ROUTES = [
  { path: '/', view: dashboard, nav: 'dashboard' },
  { path: '/overview', view: overview, nav: 'overview' },
  { path: '/incidents', view: incidents, nav: 'incidents' },
  { path: '/incidents/new', view: incidentNew, nav: 'incidents', cap: 'editRecords' },
  { path: '/incidents/:id', view: incidentDetail, nav: 'incidents' },
  { path: '/condition', view: condition, nav: 'condition' },
  { path: '/replenishment', view: replenishment, nav: 'replenishment', cap: 'viewPurchasing' },
  { path: '/warranty', view: warranty, nav: 'warranty' },
  { path: '/workload', view: workload, nav: 'workload', cap: 'assignWO' },
  { path: '/admin', view: adminHub, nav: 'admin' },
  { path: '/reports', view: reportsHub, nav: 'reports' },
  { path: '/structure', view: structure, nav: 'structure' },
  { path: '/integrations', view: integrations, nav: 'integrations', cap: 'configure' },
  { path: '/data-quality', view: dataQuality, nav: 'dataQuality', cap: 'configure' },
  { path: '/system', view: system, nav: 'system', cap: 'configure' },
  { path: '/readiness', view: readiness, nav: 'readiness', cap: 'configure' },
  { path: '/my', view: my, nav: 'myWork' },
  { path: '/sites', view: sites, nav: 'sites' },
  { path: '/sites/:id', view: site, nav: 'sites' },
  { path: '/blocks/:id', view: block, nav: 'sites' },
  { path: '/stations', view: stations, nav: 'stations' },
  { path: '/stations/:id', view: station, nav: 'stations' },
  { path: '/equipment', view: equipment, nav: 'equipment' },
  { path: '/positions/:id', view: position, nav: 'equipment' },
  { path: '/units/:id', view: unit, nav: 'equipment' },
  { path: '/catalog', view: catalog, nav: 'equipment' },
  { path: '/catalog/types/:id', view: typePage, nav: 'equipment' },
  { path: '/models/:id', view: modelPage, nav: 'equipment' },
  { path: '/imports', view: imports, nav: 'imports', cap: 'importData' },
  { path: '/imports/new', view: importNew, nav: 'imports', cap: 'importData' },
  { path: '/imports/package', view: importPackage, nav: 'imports', cap: 'importData' },
  { path: '/imports/:id', view: importDetail, nav: 'imports', cap: 'importData' },
  { path: '/work-orders', view: workorders, nav: 'workOrders' },
  { path: '/work-orders/new', view: woNew, nav: 'workOrders', cap: 'createWO' },
  { path: '/work-orders/:id', view: wo, nav: 'workOrders' },
  { path: '/approvals', view: approvals, nav: 'approvals' },
  { path: '/faults', view: faults, nav: 'faults' },
  { path: '/alarms', view: alarms, nav: 'alarms' },
  { path: '/owner-alerts', view: ownerAlerts, nav: 'ownerAlerts', cap: 'configure' },
  { path: '/production', view: productionView, nav: 'reports' },
  { path: '/contacts', view: contactsView, nav: 'contacts' },
  { path: '/map', view: plantMapView, nav: 'map' },
  { path: '/deadlines', view: deadlinesView, nav: 'deadlines' },
  { path: '/faults/new', view: faultNew, nav: 'report', cap: 'reportFault' },
  { path: '/faults/:id', view: fault, nav: 'faults' },
  { path: '/maintenance', view: pm, nav: 'pm' },
  { path: '/maintenance/apply', view: pmApply, nav: 'pm', cap: 'managePlans' },
  { path: '/maintenance/plans/:id', view: pmPlan, nav: 'pm' },
  { path: '/inspections', view: inspections, nav: 'inspections' },
  { path: '/inspections/templates/:id', view: insTemplate, nav: 'inspections' },
  { path: '/inspections/:id', view: inspection, nav: 'inspections' },
  { path: '/documents', view: docLibrary, nav: 'documents' },
  { path: '/documents/new', view: docNew, nav: 'documents' },
  { path: '/documents/:id', view: docDetail, nav: 'documents' },
  { path: '/scan', view: scan, nav: 'scan' },
  { path: '/q/:id', view: qr, nav: null },
  { path: '/qr', view: qrLabels, nav: 'qrLabels', cap: 'printQrLabels' },
  { path: '/inventory', view: inventory, nav: 'inventory' },
  { path: '/parts/:id', view: part, nav: 'inventory' },
  { path: '/warehouses/:id', view: warehouse, nav: 'inventory' },
  { path: '/suppliers', view: suppliers, nav: 'suppliers', cap: 'viewPurchasing' },
  { path: '/suppliers/:id', view: supplier, nav: 'suppliers', cap: 'viewPurchasing' },
  { path: '/purchase-orders', view: purchaseOrders, nav: 'purchaseOrders', cap: 'viewPurchasing' },
  { path: '/purchase-orders/:id', view: po, nav: 'purchaseOrders', cap: 'viewPurchasing' },
  { path: '/reliability', view: reliability, nav: 'reliability' },
  { path: '/costs', view: costs, nav: 'costs', cap: 'viewCosts' },
  { path: '/activity', view: activity, nav: 'activity', cap: 'viewAudit' },
  { path: '/employees', view: employees, nav: 'employees', cap: 'viewEmployees' },
  { path: '/employees/:id', view: employee, nav: 'employees', cap: 'viewEmployees' },
  { path: '/notifications', view: notifications, nav: 'notifications' },
  { path: '/roles', view: roles, nav: 'roles', cap: 'viewEmployees' },
  { path: '/onboarding', view: onboarding, nav: null },
  { path: '/tours', view: tours, nav: null },
  { path: '/knowledge', view: knowledge, nav: 'knowledge', cap: 'manageKnowledge' },
  { path: '/knowledge/:id', view: knowledgeEdit, nav: 'knowledge', cap: 'manageKnowledge' },
  { path: '/academy', view: academy, nav: 'academy' },
  { path: '/academy/path/:id', view: academyPath, nav: 'academy' },
  { path: '/academy/lesson/:id', view: lesson, nav: 'academy' },
  { path: '/academy/certificate/:id', view: certificate, nav: 'academy' },
  { path: '/support', view: support, nav: 'support' },
  { path: '/support/new', view: supportNew, nav: 'support' },
  { path: '/support/:id', view: supportDetail, nav: 'support' },
  { path: '/news', view: news, nav: 'news' },
  { path: '/kb', view: kbIndex, nav: 'kb' },
  { path: '/kb/:id', view: kbArticle, nav: 'kb' },
  { path: '/export', view: exportPage, nav: 'export', cap: ['exportData', 'exportReports'] },
  { path: '/backups', view: backups, nav: 'backups', cap: ['createBackup', 'restoreBackup', 'viewOpsHistory'] },
  { path: '/backups/:id', view: backupDetail, nav: 'backups', cap: ['createBackup', 'restoreBackup', 'viewOpsHistory'] },
  { path: '/history', view: history, nav: 'history', cap: 'viewOpsHistory' },
  { path: '/history/:id', view: historyDetail, nav: 'history', cap: 'viewOpsHistory' },
  { path: '/search', view: search, nav: null },
  { path: '*', view: notfound, nav: null },
];

// Only modules that exist are listed; later milestones append entries (no dead links).
function NAV_RAW() { return [
  { group: 'overview', items: [{ key: 'dashboard', href: '#/', icon: 'layout-dashboard' }, { key: 'overview', href: '#/overview', icon: 'layers' }] },
  { group: 'assets', items: [{ key: 'sites', href: '#/sites', icon: 'map-pin' }, { key: 'structure', href: '#/structure', icon: 'layers' }, { key: 'equipment', href: '#/equipment', icon: 'cpu' }, { key: 'warranty', href: '#/warranty', icon: 'shield-check' }, { key: 'condition', href: '#/condition', icon: 'activity' }, { key: 'stations', href: '#/stations', icon: 'zap' }, { key: 'scan', href: '#/scan', icon: 'qr-code' }, { key: 'qrLabels', href: '#/qr', icon: 'printer', cap: 'printQrLabels' }, { key: 'imports', href: '#/imports', icon: 'upload', cap: 'importData' }, { key: 'map', href: '#/map', icon: 'map' }, { key: 'contacts', href: '#/contacts', icon: 'phone' }, { key: 'documents', href: '#/documents', icon: 'file-text' }] },
  { group: 'maintenance', items: [{ key: 'myWork', href: '#/my', icon: 'clipboard-check', cap: 'updateWO' }, { key: 'workOrders', href: '#/work-orders', icon: 'wrench' }, { key: 'workload', href: '#/workload', icon: 'calendar', cap: 'assignWO' }, { key: 'incidents', href: '#/incidents', icon: 'alert-triangle' }, { key: 'faults', href: '#/faults', icon: 'alert-triangle' }, { key: 'alarms', href: '#/alarms', icon: 'bell' }, { key: 'deadlines', href: '#/deadlines', icon: 'calendar-check' }, { key: 'report', href: '#/faults/new', icon: 'plus-circle', cap: 'reportFault', fieldOnly: true }, { key: 'pm', href: '#/maintenance', icon: 'calendar-check' }, { key: 'inspections', href: '#/inspections', icon: 'clipboard-list' }, { key: 'approvals', href: '#/approvals', icon: 'user-check' }] },
  { group: 'supply', items: [{ key: 'inventory', href: '#/inventory', icon: 'package' }, { key: 'replenishment', href: '#/replenishment', icon: 'truck', cap: 'viewPurchasing' }, { key: 'suppliers', href: '#/suppliers', icon: 'truck', cap: 'viewPurchasing' }, { key: 'purchaseOrders', href: '#/purchase-orders', icon: 'shopping-cart', cap: 'viewPurchasing' }] },
  { group: 'insights', items: [{ key: 'reliability', href: '#/reliability', icon: 'activity' }, { key: 'costs', href: '#/costs', icon: 'clipboard-list', cap: 'viewCosts' }, { key: 'activity', href: '#/activity', icon: 'activity', cap: 'viewAudit' }] },
  { group: 'administration', items: [{ key: 'ownerAlerts', href: '#/owner-alerts', icon: 'bell', cap: 'configure' }, { key: 'employees', href: '#/employees', icon: 'user', cap: 'viewEmployees' }, { key: 'roles', href: '#/roles', icon: 'shield-check', cap: 'viewEmployees' }, { key: 'knowledge', href: '#/knowledge', icon: 'file-text', cap: 'manageKnowledge' }, { key: 'readiness', href: '#/readiness', icon: 'shield-check', cap: 'configure' }, { key: 'dataQuality', href: '#/data-quality', icon: 'shield-check', cap: 'configure' }, { key: 'integrations', href: '#/integrations', icon: 'arrow-right-left', cap: 'configure' }, { key: 'system', href: '#/system', icon: 'activity', cap: 'configure' }, { key: 'export', href: '#/export', icon: 'download', cap: ['exportData', 'exportReports'] }, { key: 'backups', href: '#/backups', icon: 'shield-check', cap: ['createBackup', 'restoreBackup', 'viewOpsHistory'] }, { key: 'history', href: '#/history', icon: 'history', cap: 'viewOpsHistory' }] },
  { group: 'help', items: [{ key: 'kb', href: '#/kb', icon: 'book-open' }, { key: 'academy', href: '#/academy', icon: 'graduation-cap' }, { key: 'news', href: '#/news', icon: 'megaphone' }, { key: 'support', href: '#/support', icon: 'send' }] },
]; }
const NAV_ITEMS = NAV_RAW().flatMap((g) => g.items);
const pick = (...keys) => keys.map((k) => NAV_ITEMS.find((it) => it.key === k)).filter(Boolean);
// V4 UI pass: everyday work first (open by default), occasional and Owner-only areas folded below.
export const NAV = [
  { group: 'overview', items: pick('dashboard') },
  { group: 'assets', items: pick('sites', 'map', 'structure', 'equipment', 'stations', 'documents', 'contacts', 'scan') },
  { group: 'maintenance', items: pick('myWork', 'workOrders', 'faults', 'alarms', 'report', 'inspections', 'pm', 'deadlines', 'incidents', 'approvals', 'workload') },
  { group: 'supply', items: pick('inventory', 'replenishment', 'suppliers', 'purchaseOrders') },
  { group: 'insights', items: pick('overview', 'reliability', 'costs', 'condition', 'warranty', 'activity') },
  { group: 'administration', items: pick('employees', 'roles', 'imports', 'qrLabels', 'export', 'backups', 'history', 'knowledge', 'dataQuality', 'integrations', 'readiness', 'system') },
  { group: 'help', items: pick('kb', 'academy', 'news', 'support') },
];

// Field roles (V2.11) see only these menu entries; other pages stay reachable by link.
export const FIELD_NAV = ['myWork', 'workOrders', 'inspections', 'structure', 'equipment', 'stations', 'export', 'documents', 'contacts', 'scan', 'report', 'kb', 'academy', 'news', 'support'];

export const BOTTOM_FIELD = [
  { key: 'myWork', href: '#/my', icon: 'clipboard-check', nav: 'myWork' },
  { key: 'workOrders', href: '#/work-orders?filter=mine', icon: 'wrench', nav: 'workOrders' },
  { key: 'scan', href: '#/scan', icon: 'qr-code' },
  { key: 'report', href: '#/faults/new', icon: 'plus-circle', cap: 'reportFault' },
  { key: 'more', action: 'openNav', icon: 'more-horizontal' },
];

export const BOTTOM = [
  { key: 'dashboard', href: '#/', icon: 'home' },
  { key: 'myWork', href: '#/my', icon: 'clipboard-check', nav: 'myWork' },
  { key: 'scan', href: '#/scan', icon: 'qr-code' },
  { key: 'report', href: '#/faults/new', icon: 'plus-circle', cap: 'reportFault' },
  { key: 'more', action: 'openNav', icon: 'more-horizontal' },
];

// ---- V5 information architecture ----
// Six areas in the sidebar; administration lives in the user menu (#/admin) and help in the header help menu.
// Every V4 route stays reachable: from these menus, the admin or reports hub, or the page it belongs to.
const item = (key) => NAV_ITEMS.find((it) => it.key === key);
const extra = (key, href, icon, nav, cap) => ({ key, href, icon, nav, ...(cap ? { cap } : {}) });
export const NAV5 = [
  { key: 'home', href: '#/', icon: 'home', nav: 'dashboard' },
  { key: 'locations', icon: 'map-pin', items: [item('sites'), item('map'), item('structure'), item('documents'), item('contacts')] },
  { key: 'equipmentArea', icon: 'cpu', items: [item('equipment'), item('stations'), extra('inverters', '#/equipment?type=inverter', 'zap', 'equipment'), extra('panels', '#/equipment?type=module', 'grid', 'equipment'), extra('catalog', '#/catalog', 'sliders', 'catalog'), item('scan')] },
  { key: 'maintenanceArea', icon: 'wrench', items: [item('myWork'), item('workOrders'), item('faults'), item('alarms'), item('report'), item('pm'), item('inspections'), item('deadlines'), item('incidents')] },
  { key: 'stock', icon: 'package', items: [item('inventory'), item('replenishment'), item('suppliers'), item('purchaseOrders')] },
  { key: 'reportsArea', icon: 'bar-chart', items: [extra('reports', '#/reports', 'bar-chart', 'reports'), item('costs'), item('activity')] },
];
// Technicians: the same areas, only what their daily work needs.
export const FIELD_KEYS = ['myWork', 'sites', 'structure', 'documents', 'contacts', 'equipment', 'stations', 'inverters', 'panels', 'scan', 'workOrders', 'faults', 'report', 'inspections'];
// Administration hub (#/admin): Owner tools, filtered by capability.
export const ADMIN = [
  { group: 'people', items: ['employees', 'roles'] },
  { group: 'work', items: ['approvals', 'workload', 'qrLabels', 'ownerAlerts'] },
  { group: 'data', items: ['imports', 'export', 'backups', 'history'] },
  { group: 'system', items: ['dataQuality', 'integrations', 'system', 'readiness', 'knowledge'] },
].map((g) => ({ ...g, items: g.items.map(item).filter(Boolean) }));
export const navItem = item;
