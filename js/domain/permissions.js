// Capability catalogue grouped by module (V2.2). dispatch checks a capability; roles grant sets of them.
export const CAPABILITIES = {
  assets: ['view', 'editRecords', 'directEquipment', 'approveEquipment', 'manageCatalog', 'importData'],
  workOrders: ['createWO', 'updateWO', 'completeWO', 'assignWO', 'cancelWO', 'woAttachments', 'verifyWO', 'reportFault'],
  maintenance: ['managePlans', 'uploadInspectionReports'],
  documents: ['uploadPhotos', 'uploadDocs', 'replaceAttachments', 'delete'],
  supply: ['manageInventory', 'viewPurchasing', 'managePOs'],
  insights: ['viewCosts'],
  administration: ['viewEmployees', 'manageEmployees', 'manageRoles', 'viewAudit', 'configure'],
};
export const ALL_CAPS = Object.values(CAPABILITIES).flat();
export const ROLE_IDS = ['admin', 'management', 'maintenance_manager', 'maintenance_coordinator', 'technician', 'warehouse_manager', 'viewer'];

const TECH = ['view', 'reportFault', 'editRecords', 'createWO', 'updateWO', 'completeWO', 'woAttachments', 'uploadPhotos', 'uploadInspectionReports'];
export const DEFAULT_ROLES = {
  admin: { caps: ALL_CAPS, locked: true },
  management: { caps: ['view', 'reportFault', 'approveEquipment', 'viewPurchasing', 'viewEmployees', 'viewAudit', 'viewCosts'] },
  maintenance_manager: { caps: [...TECH, 'manageCatalog', 'importData', 'directEquipment', 'approveEquipment', 'assignWO', 'cancelWO', 'verifyWO', 'managePlans', 'uploadDocs', 'replaceAttachments', 'viewPurchasing', 'viewEmployees', 'viewAudit', 'viewCosts'] },
  maintenance_coordinator: { caps: [...TECH, 'assignWO', 'verifyWO', 'managePlans', 'uploadDocs', 'viewPurchasing', 'viewEmployees', 'viewCosts'] },
  technician: { caps: TECH, field: true },
  warehouse_manager: { caps: ['view', 'reportFault', 'importData', 'manageInventory', 'viewPurchasing', 'managePOs', 'uploadDocs', 'uploadPhotos'] },
  viewer: { caps: ['view'] },
};

// Resolution: inactive → no; admin → yes; per-user override; role capabilities.
export function can(user, cap, settings) {
  if (!user || !user.active) return false;
  if (user.role === 'admin') return true;
  const override = user.permOverrides?.[cap];
  if (override !== undefined && override !== null) return !!override;
  const role = (settings?.roles || DEFAULT_ROLES)[user.role];
  return !!role?.caps?.includes(cap);
}

// Users who receive dispatcher alerts (new WOs, submitted inspections, low stock).
export const dispatchers = (users, settings) => users.filter((u) => u.active && can(u, 'assignWO', settings));
