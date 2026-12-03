export const ADMIN_ONLY = ['delete', 'manageEmployees', 'configure', 'cancelWO', 'approveEquipment'];
export const EMPLOYEE_BASE = ['view', 'editRecords', 'createWO', 'updateWO', 'completeWO'];

// Resolution order for employees: admin-only → base → setting-driven → user override → org default.
export function can(user, cap, settings) {
  if (!user || !user.active) return false;
  if (user.role === 'admin') return true;
  if (ADMIN_ONLY.includes(cap)) return false;
  if (EMPLOYEE_BASE.includes(cap)) return true;
  if (cap === 'directEquipment') return !!settings?.employeeDirectEquipment;
  const override = user.permOverrides?.[cap];
  if (override !== undefined) return !!override;
  return !!settings?.employeePerms?.[cap];
}
