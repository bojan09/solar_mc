// Organisation structure defaults (seed and migration v3).
export const DEFAULT_DEPARTMENTS = [
  { id: 'dep_om', name: 'Одржување', headKey: 'mm1' },
  { id: 'dep_wh', name: 'Магацин и набавка', headKey: 'wh1' },
  { id: 'dep_mgmt', name: 'Управа', headKey: 'admin' },
];
export const EMPLOYEE_DEFAULTS = { employeeNo: '', jobTitle: '', departmentId: null, siteIds: [], deactivatedReason: null, permOverrides: {}, notificationPrefs: {} };
