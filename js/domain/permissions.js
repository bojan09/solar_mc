// Capability catalogue grouped by module (V2.2). dispatch checks a capability; roles grant sets of them.
export const CAPABILITIES = {
  assets: ['view', 'editRecords', 'directEquipment', 'approveEquipment', 'manageCatalog', 'importData', 'downloadQr', 'printQrLabels'],
  workOrders: ['createWO', 'updateWO', 'completeWO', 'assignWO', 'cancelWO', 'woAttachments', 'verifyWO', 'reportFault'],
  maintenance: ['managePlans', 'uploadInspectionReports'],
  documents: ['uploadPhotos', 'uploadDocs', 'replaceAttachments', 'delete'],
  supply: ['manageInventory', 'viewPurchasing', 'managePOs'],
  insights: ['viewCosts'],
  data: ['exportData', 'exportReports', 'viewOpsHistory', 'createBackup', 'restoreBackup'],
  knowledge: ['manageKnowledge'],
  administration: ['viewEmployees', 'manageEmployees', 'manageRoles', 'viewAudit', 'configure'],
};
export const ALL_CAPS = Object.values(CAPABILITIES).flat();
export const ROLE_IDS = ['admin', 'technician', 'viewer'];

// V2.5: three roles. Owner (id `admin`) holds everything; the technician does maintenance work; the viewer reads.
// V3.0: the technician maintains: reports faults, creates and updates work orders and inspections, attaches photos. No equipment, topology, plan or documentation changes.
const TECH = ['view', 'downloadQr', 'reportFault', 'createWO', 'updateWO', 'completeWO', 'woAttachments', 'uploadPhotos', 'uploadInspectionReports'];
export const DEFAULT_ROLES = {
  admin: { caps: ALL_CAPS, locked: true },
  technician: { caps: TECH, field: true },
  viewer: { caps: ['view', 'downloadQr'] },
};
// Roles removed in V2.5 and where their users land (migration v17).
export const RETIRED_ROLES = { management: 'viewer', maintenance_manager: 'technician', maintenance_coordinator: 'technician', warehouse_manager: 'technician' };

// Capabilities only the Owner can hold; roles and per-person overrides cannot grant them.
export const NON_DELEGABLE = ['restoreBackup', 'manageKnowledge'];

// Resolution: inactive → no; admin → yes; non-delegable → no; per-user override; role capabilities.
export function can(user, cap, settings) {
  if (!user || !user.active) return false;
  if (user.role === 'admin') return true;
  if (NON_DELEGABLE.includes(cap)) return false;
  const override = user.permOverrides?.[cap];
  if (override !== undefined && override !== null) return !!override;
  const role = (settings?.roles || DEFAULT_ROLES)[user.role];
  return !!role?.caps?.includes(cap);
}

// Users who receive dispatcher alerts (new WOs, submitted inspections, low stock).
export const dispatchers = (users, settings) => users.filter((u) => u.active && can(u, 'assignWO', settings));
