// V3.2 role-based onboarding. Steps are data per role. Each step names the capabilities it asks the employee to use and the
// screen to open, so a test can prove that onboarding never teaches an operation the role cannot perform.
export const ROLES = ['admin', 'technician', 'viewer'];
export const STEPS = {
  admin: [
    { id: 'admin.tour', route: '#/', caps: [] },
    { id: 'admin.employees', route: '#/employees', caps: ['viewEmployees', 'manageEmployees', 'manageRoles'] },
    { id: 'admin.plants', route: '#/sites', caps: ['configure', 'editRecords'] },
    { id: 'admin.equipment', route: '#/equipment', caps: ['directEquipment', 'importData', 'manageCatalog'] },
    { id: 'admin.maintenance', route: '#/maintenance', caps: ['managePlans', 'assignWO', 'verifyWO'] },
    { id: 'admin.supply', route: '#/inventory', caps: ['manageInventory', 'viewPurchasing', 'managePOs'] },
    { id: 'admin.documents', route: '#/documents', caps: ['uploadDocs'] },
    { id: 'admin.reports', route: '#/reliability', caps: ['viewCosts', 'exportData', 'createBackup'] },
    { id: 'admin.learning', route: '#/academy?tab=manage', caps: ['manageKnowledge'] },
  ],
  technician: [
    { id: 'tech.navigation', route: '#/my', caps: [] },
    { id: 'tech.equipment', route: '#/equipment', caps: [] },
    { id: 'tech.assigned', route: '#/my', caps: ['updateWO'] },
    { id: 'tech.create', route: '#/work-orders/new', caps: ['createWO'] },
    { id: 'tech.updates', route: '#/work-orders', caps: ['updateWO', 'completeWO'] },
    { id: 'tech.inspections', route: '#/inspections', caps: ['updateWO', 'reportFault'] },
    { id: 'tech.attachments', route: '#/work-orders', caps: ['woAttachments', 'uploadPhotos'] },
    { id: 'tech.history', route: '#/work-orders', caps: [] },
  ],
  viewer: [
    { id: 'view.navigation', route: '#/', caps: [] },
    { id: 'view.plants', route: '#/sites', caps: [] },
    { id: 'view.equipment', route: '#/equipment', caps: [] },
    { id: 'view.history', route: '#/work-orders', caps: [] },
    { id: 'view.workorders', route: '#/work-orders', caps: [] },
    { id: 'view.reports', route: '#/reliability', caps: [] },
  ],
};
export const stepsFor = (role) => STEPS[role] || [];
export const recordId = (userId) => `onb_${userId}`;

// state: not_started | in_progress | completed, computed from the record and the role's current steps.
export function progress(rec, role) {
  const steps = stepsFor(role);
  const done = steps.filter((s) => rec?.steps?.[s.id]).length;
  const state = !rec || (!done && !rec.startedAt) ? 'not_started' : done === steps.length && steps.length ? 'completed' : 'in_progress';
  const next = steps.find((s) => !rec?.steps?.[s.id]) || null;
  return { state, done, total: steps.length, next, pct: steps.length ? Math.round((done / steps.length) * 100) : 0, completedAt: state === 'completed' ? rec?.completedAt || null : null };
}
export const statusOf = (repo, user) => progress(repo.get('onboarding', recordId(user.id)), user.role);
// The banner: signed-in people who have not completed onboarding and have not dismissed it.
export const showBanner = (repo, user) => { const rec = repo.get('onboarding', recordId(user.id)); return progress(rec, user.role).state !== 'completed' && !rec?.dismissedAt; };
