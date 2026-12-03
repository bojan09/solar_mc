export default {
  nav: { employees: 'Employees', roles: 'Roles & permissions', group: { administration: 'Administration' } },
  role: { admin: 'Administrator', management: 'Management', maintenance_manager: 'Maintenance manager', maintenance_coordinator: 'Maintenance coordinator', technician: 'Technician', warehouse_manager: 'Warehouse manager', viewer: 'Viewer' },
  perm: {
    modules: { assets: 'Assets', workOrders: 'Work orders', maintenance: 'Maintenance & inspections', documents: 'Documents', supply: 'Warehouse & purchasing', administration: 'Administration' },
    caps: {
      view: 'View records', editRecords: 'Edit records and equipment status', directEquipment: 'Install/replace equipment without approval', approveEquipment: 'Approve equipment requests',
      createWO: 'Create work orders', updateWO: 'Work on work orders', completeWO: 'Complete work orders', assignWO: 'Assign work and receive alerts', cancelWO: 'Cancel work orders', woAttachments: 'Attach photos to work orders',
      managePlans: 'Manage maintenance plans and inspection templates', uploadInspectionReports: 'Attach inspection photos',
      uploadPhotos: 'Upload photos', uploadDocs: 'Upload documents', replaceAttachments: 'Replace attachments', delete: 'Delete documents',
      manageInventory: 'Receive and adjust stock', viewPurchasing: 'View suppliers and purchase orders', managePOs: 'Manage suppliers and purchase orders',
      viewEmployees: 'View employees and roles', manageEmployees: 'Manage employees and departments', manageRoles: 'Edit roles and permissions', viewAudit: 'View activity log', configure: 'System settings and demo date',
    },
    capability: 'Permission', fromRole: 'Role: {role}', override: 'Override', effective: 'Effective', adminAll: 'Administrator: all permissions',
    users: '{n} active', sub: 'Tick a box to grant a permission to a role. Changes apply immediately.', subReadOnly: 'Permissions per role (read-only).', saved: 'Permission updated',
  },
  emp: {
    sub: 'People, roles, departments and responsibilities', tabs: { list: 'Employees', departments: 'Departments' }, new: 'New employee',
    newHelp: 'The new employee signs in with the demo PIN 1234 and can change it from the user menu.',
    no: 'Employee no.', jobTitle: 'Job title', department: 'Department', role: 'Role', sites: 'Plants', active: 'Active', inactive: 'Inactive',
    chips: { active: 'Active', inactive: 'Inactive', all: 'All' }, allDepartments: 'All departments', allRoles: 'All roles', email: 'Email', phone: 'Phone',
    saved: 'Saved', created: 'Employee created', permissions: 'Permissions', work: 'Assigned work', activity: 'Activity', changeRole: 'Change role',
    roleHelp: 'The role decides what this person can see and do. Individual overrides stay in place.',
    deactivate: 'Deactivate', activate: 'Activate', deactivateHelp: '{name} will be signed out at once and can no longer sign in. Their history stays visible.',
    deactivated: 'Employee deactivated', activated: 'Employee activated', lastLogin: 'Last sign-in', deactivatedReason: 'Deactivation reason',
    responsibilities: 'Plant responsibilities', responsibilitiesHelp: 'Plants this person is responsible for maintaining.', defaultTechFor: 'Default technician on {n} maintenance schedules.',
    openWos: 'Open work orders', openInspections: 'Open inspections', ovRole: 'As role', ovAllow: 'Allow', ovDeny: 'Deny',
  },
  dept: { new: 'New department', edit: 'Edit department', head: 'Head', members: 'Active members' },
  err: {
    email_required: 'Email is required.', email_taken: 'This email is already used.', employee_no_taken: 'This employee number is already used.', invalid_role: 'Invalid role.',
    cannot_deactivate_self: 'You cannot deactivate yourself.', last_admin: 'At least one active administrator is required.', cannot_change_own_role: 'You cannot change your own role.',
    role_locked: 'The administrator role cannot be changed.', name_taken: 'This name is already used.',
  },
  audit: {
    employee: {
      create: 'Employee {name} created ({role})', update: '{name}: updated {fields}', activate: '{name} activated', deactivate: '{name} deactivated',
      role: '{name}: role {from} → {to}', overrides: '{name}: permission overrides changed ({fields})', sites: '{name}: responsible for {sites}',
    },
    department: { create: 'Department {name} created', update: 'Department {name} updated' },
    role: { grant: '{role}: granted “{cap}”', revoke: '{role}: revoked “{cap}”' },
  },
};
