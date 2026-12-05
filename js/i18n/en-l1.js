export default {
  land: {
    tag: 'Solar plant maintenance, in one place',
    lead: 'SolarOps is the internal system for running the maintenance of solar plants: which equipment is installed where, what is wrong with it, who is fixing it, which parts it needs and what it costs.',
    signIn: 'Sign in', how: 'See how it works', nav: { features: 'What it does', screens: 'Screens', flows: 'Workflows', roles: 'Roles' },
    featuresTitle: 'What the platform does', featuresSub: 'Everything below exists in the application today.',
    features: {
      assets: { t: 'Equipment and assets', d: 'A register of every unit with a permanent asset ID, serial number, model, technical data, warranty and lifecycle (installed, removed, replaced, retired). QR labels identify units and positions.' },
      topology: { t: 'Plant structure and electrical topology', d: 'Plant, block, inverter, MPPT, string and panel hierarchy; DC, AC and communication connections; physical locations; transformer stations with the inverters they feed.' },
      maintenance: { t: 'Preventive and corrective maintenance', d: 'Maintenance plans with intervals create due items and work orders. Fault reports create corrective work. History stays with the equipment, also after replacement.' },
      workorders: { t: 'Work orders', d: 'Create, assign, accept and work through orders with a timer, labour, parts, completion note and verification. Every step is kept in the history.' },
      inspections: { t: 'Inspections and fault reporting', d: 'Checklists with pass or fail answers; failed items become faults. Report a fault by code, QR scan or from an inspection, with photos and severity.' },
      parts: { t: 'Spare parts', d: 'Stock by warehouse with minimum levels and low-stock alerts, parts issued to work orders, suppliers and purchase orders with receiving.' },
      docs: { t: 'Documentation and diagrams', d: 'A technical library with versions, validity dates and access roles. Electrical diagrams open in a viewer with markers that lead to the equipment records.' },
      reports: { t: 'Reporting', d: 'Dashboards, maintenance costs, reliability figures (MTBF and MTTR, with their data sources shown), Excel and PDF exports, verified backups and a history of imports and exports.' },
    },
    screensTitle: 'The application', screensSub: 'Real screens from the application.',
    shots: { dashboard: 'Dashboard: what needs attention today', plant: 'Plant overview with capacity and equipment status', topology: 'Electrical path of an inverter to the grid', station: 'Transformer station with linked inverters', workorder: 'A work order with its cost and history', maintenance: 'Maintenance plan and due items', inventory: 'Spare parts stock and minimum levels', reliability: 'Reliability figures with their sources' },
    flowsTitle: 'Main workflows',
    flows: {
      fault: { t: 'From a fault to a closed work order', s: ['Report the fault by code or by scanning the QR label, with severity and photos.', 'The Owner reviews it and creates or assigns a work order.', 'The technician accepts it, works with the timer, records labour and parts used.', 'The technician completes it with a note; the Owner verifies it.', 'The cost appears in the reports and stays in the equipment history.'] },
      planned: { t: 'Planned maintenance', s: ['Define a plan with an interval for a type of equipment.', 'The system schedules due items for each unit.', 'A work order or inspection is created before the due date.', 'The checklist is completed; failed items become faults.', 'The next due date is calculated from the completion.'] },
      life: { t: 'Life of a unit', s: ['Register the unit with its serial number and model; it receives a permanent asset ID.', 'Install it at a position in the plant.', 'Inspections, faults and work orders accumulate in its history.', 'When it is replaced, the old unit and its history are kept and linked to the new one.'] },
      stock: { t: 'Spare parts', s: ['Parts and minimum levels are set per warehouse.', 'Parts are issued to a work order when used.', 'A low-stock alert appears when the minimum is reached.', 'A purchase order is raised with the supplier and received into stock.'] },
    },
    rolesTitle: 'Three roles', rolesSub: 'Access follows the role. The Owner can adjust it per person.',
    roles: {
      admin: { t: 'Owner', d: 'Full control: plants, equipment, employees and permissions, maintenance, inventory, documents, settings, reports, imports, exports and backups.' },
      technician: { t: 'Technician', d: 'Maintenance work: sees plants and equipment, creates and updates work orders, submits inspections, reports faults, adds comments, photos and attachments.' },
      viewer: { t: 'Viewer', d: 'Read-only: plants, equipment, topology, maintenance records, work orders, dashboards, reports and documentation.' },
    },
    foot: 'SolarOps V2.5 · internal maintenance system', ctaTitle: 'Ready to start?',
  },
};
