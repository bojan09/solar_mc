// V3.8: which starter articles explain which screen. Keys are route paths (js/ui/routes.js). Stored on each article as `contextRoutes`,
// so the Owner can attach any article to any screen in the editor.
export const CONTEXT = {
  '/': ['navigation', 'viewer-overview', 'owner-start', 'plants'],
  '/readiness': ['owner-start'],
  '/overview': ['navigation', 'viewer-overview', 'owner-start'],
  '/my': ['my-work', 'wo-update', 'inspection-run', 'viewer-overview'],
  '/sites': ['plants', 'owner-plants'], '/sites/:id': ['plants', 'owner-plants'], '/blocks/:id': ['plants', 'owner-plants'],
  '/stations': ['plants', 'owner-plants'], '/stations/:id': ['plants', 'owner-plants'],
  '/equipment': ['equipment-unit', 'owner-equipment', 'qr-scan'], '/positions/:id': ['equipment-unit', 'owner-plants'], '/units/:id': ['equipment-unit', 'owner-equipment', 'documents-find'],
  '/catalog': ['owner-equipment', 'equipment-unit', 'viewer-overview'], '/catalog/types/:id': ['owner-equipment', 'equipment-unit', 'viewer-overview'], '/models/:id': ['owner-equipment', 'documents-find'],
  '/imports': ['owner-equipment', 'owner-trouble'], '/imports/new': ['owner-equipment', 'owner-trouble'], '/imports/:id': ['owner-equipment', 'owner-trouble'],
  '/work-orders': ['workorders-read', 'wo-create'], '/work-orders/new': ['wo-create', 'fault-report'], '/work-orders/:id': ['wo-update', 'wo-photos', 'owner-maintenance', 'workorders-read'],
  '/approvals': ['owner-equipment', 'owner-maintenance', 'trouble-missing'],
  '/faults': ['fault-report', 'owner-maintenance', 'viewer-overview'], '/faults/new': ['fault-report'], '/faults/:id': ['fault-report', 'owner-maintenance', 'viewer-overview'],
  '/maintenance': ['owner-maintenance', 'trouble-missing', 'viewer-overview'], '/maintenance/apply': ['owner-maintenance'], '/maintenance/plans/:id': ['owner-maintenance', 'trouble-missing', 'viewer-overview'],
  '/inspections': ['inspection-run', 'owner-maintenance', 'viewer-overview'], '/inspections/templates/:id': ['owner-maintenance', 'trouble-missing', 'viewer-overview'], '/inspections/:id': ['inspection-run', 'owner-maintenance', 'viewer-overview'],
  '/documents': ['documents-find', 'owner-docs'], '/documents/new': ['owner-docs', 'documents-find'], '/documents/:id': ['documents-find', 'owner-docs'],
  '/scan': ['qr-scan'], '/qr': ['owner-qr', 'qr-scan'],
  '/inventory': ['owner-supply', 'trouble-missing', 'viewer-overview'], '/parts/:id': ['owner-supply', 'trouble-missing', 'viewer-overview'], '/warehouses/:id': ['owner-supply', 'trouble-missing', 'viewer-overview'],
  '/suppliers': ['owner-supply'], '/suppliers/:id': ['owner-supply'], '/purchase-orders': ['owner-supply'], '/purchase-orders/:id': ['owner-supply'],
  '/reliability': ['owner-reports', 'viewer-overview', 'trouble-missing'], '/costs': ['owner-reports'], '/export': ['owner-reports'],
  '/activity': ['owner-employees', 'owner-trouble'],
  '/employees': ['owner-employees', 'owner-start'], '/employees/:id': ['owner-employees'], '/roles': ['owner-employees', 'owner-notifications', 'trouble-missing'],
  '/notifications': ['navigation', 'owner-notifications'],
  '/onboarding': ['navigation', 'owner-start'], '/tours': ['navigation'],
  '/backups': ['owner-backup', 'owner-trouble'], '/backups/:id': ['owner-backup', 'owner-trouble'], '/history': ['owner-backup', 'owner-reports'], '/history/:id': ['owner-backup', 'owner-reports'],
  '/academy': ['academy', 'owner-academy'], '/academy/path/:id': ['academy'], '/academy/lesson/:id': ['academy'], '/academy/certificate/:id': ['academy'],
  '/support': ['support', 'owner-support'], '/support/new': ['support'], '/support/:id': ['support', 'owner-support'], '/news': ['support', 'owner-support'],
  '/knowledge': ['owner-docs-mgmt'], '/knowledge/:id': ['owner-docs-mgmt'],
};
// Routes that deliberately have no contextual help.
export const NO_CONTEXT = ['/kb', '/kb/:id', '/search', '/q/:id', '*'];
export const contextRoutesOf = (slug) => Object.entries(CONTEXT).filter(([, slugs]) => slugs.includes(slug)).map(([route]) => route);
