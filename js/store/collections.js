// All collections for V1, so the IndexedDB schema does not change between milestones.
export const COLLECTIONS = [
  'orgs', 'users', 'positions', 'models', 'equipment', 'installations',
  'workOrders', 'costLines', 'warrantyClaims', 'failureCodes', 'approvals',
  'pmTemplates', 'pmSchedules', 'pmOccurrences', 'inspectionTemplates', 'inspections',
  'parts', 'stockMovements', 'suppliers', 'purchaseOrders', 'documents',
  'audit', 'notifications', 'meta', 'departments', 'equipmentTypes',
  'locations', 'positionLocations', 'connections', 'imports', 'qrPrints', 'warehouses', 'faults', 'conditionReports',
  'operations', 'opFiles', 'backups', 'backupFiles',
  'onboarding', 'tourProgress', 'kbCategories', 'kbArticles', 'kbRevisions', 'kbImages', 'lrnPaths', 'lrnModules', 'lrnLessons', 'lrnProgress', 'lrnAssignments', 'lrnAttempts', 'lrnAssessments', 'lrnQuizAttempts', 'lrnCertificates', 'supportRequests', 'alarms', 'ownerAlerts', 'production', 'contacts', 'deadlines', 'kbFeedback', 'announcements', 'announcementReads', 'incidents', 'downtimes', 'conditionIndicators', 'measurements', 'monitoringEvents', 'partCompat', 'purchaseRequests', 'dqIssues', 'dqRuns', 'integrations', 'integrationLogs',
];
// Bump when COLLECTIONS changes so IndexedDB creates the new object stores.
export const DB_VERSION = 28;
