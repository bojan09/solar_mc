export default {
  nav: { pm: 'Preventive maintenance', home: 'Home', locations: 'Locations', equipmentArea: 'Equipment', maintenanceArea: 'Maintenance', stock: 'Stock', reportsArea: 'Reports', inverters: 'Inverters', panels: 'Solar panels', reports: 'All reports', admin: 'Administration', collapse: 'Collapse menu', expand: 'Expand menu' },
  hub: {
    adminSub: 'People, approvals, data import and export, backups and system settings.', reportsSub: 'Reports built from recorded data. Open one to filter and export it.', noAdmin: 'You have no administration tools.',
    group: { people: 'People and access', work: 'Work control', data: 'Data', system: 'System' },
    d: { employees: 'People, roles and PINs', roles: 'What each role may do', approvals: 'Requests waiting for a decision', workload: 'Assignments per technician', qrLabels: 'Print QR labels for assets', imports: 'Import equipment from Excel, CSV or DXF', export: 'Excel and PDF exports', backups: 'Create, verify and restore backups', history: 'Imports, exports and backups log', dataQuality: 'Find and fix data problems', integrations: 'Connections and file import of readings', system: 'Errors, storage and backup age', readiness: 'What is ready and what needs a server', knowledge: 'Manage help articles and training' },
    r: {
      overview: { t: 'Sites overview', d: 'Open work, faults, incidents and downtime per site' },
      reliability: { t: 'Reliability', d: 'Failures by site, category, manufacturer and model' },
      downtime: { t: 'Downtime', d: 'Recorded downtime hours by cause' },
      costs: { t: 'Maintenance costs', d: 'Labour, parts and external costs per period' },
      condition: { t: 'Equipment condition', d: 'Readings against thresholds' },
      warranty: { t: 'Warranty and lifecycle', d: 'Warranty end dates and providers' },
      workload: { t: 'Workload', d: 'Orders per technician and schedule conflicts' },
      activity: { t: 'Activity', d: 'Who changed what and when' },
      export: { t: 'Export', d: 'Equipment register and reports to Excel or PDF' },
    },
  },
};
