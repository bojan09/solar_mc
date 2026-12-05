export default {
  readiness: { title: 'Feature readiness', sub: 'An honest status of every V4 capability. Nothing is shown as ready until it is built, connected and tested.', phase: 'Phase', feature: 'Capability', missing: 'What is missing',
    s: { ready: 'Ready', integration_required: 'Integration required', future: 'Future capability', blocked: 'Blocked' }, legend: 'Ready = implemented, connected and tested. Integration required = needs a real external service or device. Future = data structures prepared, not operational. Blocked = a required dependency is missing.',
    needs: { server: 'A backend server (the app currently runs entirely in the browser)', provider: 'A real provider or device connection', device: 'A connected monitoring device or system' },
    f: { multiSite: 'Multi-site operational overview', serverEnforcement: 'Backend, database and file-storage permission enforcement', multiDeviceSync: 'Offline queue and multi-device synchronisation', externalApi: 'External API with secure authentication' } },
  nav: { readiness: 'Readiness', overview: 'Multi-site overview' },
  ov: { title: 'Multi-site overview', sub: 'All plants at a glance. Every number is counted from registered records and links to them.', plant: 'Plant', category: 'Equipment category', opStatus: 'Equipment status', maintStatus: 'Maintenance status', from: 'From', to: 'To',
    plants: 'Plants', dc: 'Installed DC', ac: 'Installed AC', units: 'Equipment', operational: 'Operational', faulty: 'Faulty', underMaint: 'Under maintenance', activeWo: 'Active work orders', overdueMaint: 'Overdue maintenance', openFaults: 'Open faults', byPlant: 'By plant',
    maint: { ok: 'On track', attention: 'Needs attention', overdue: 'Overdue' },
    method: 'DC = installed panels, AC = inverters, equipment counts follow the status and category filters; dates filter work orders and faults by when they were reported. Overdue maintenance = overdue work orders plus overdue planned occurrences.' },
};
