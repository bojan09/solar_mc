export default {
  signin: {
    title: 'Sign in to the demo', sub: 'Choose a role to see the app the way that person works. Each account has its own menus and rights.', back: 'Back',
    other: 'Another account (name and PIN)',
    can: { admin: 'Everything: plants, equipment, people, approvals, import and export', technician: 'Field work: my jobs, work orders, faults, inspections, photos', viewer: 'Read only: plants, equipment, work and reports' },
  },
  land5: {
    points: ['Your own plants, equipment and people — you add and import them', 'Macedonian and English, desk and field', 'Owner, Technician and Viewer roles'],
    navLabel: 'Page sections', eyebrow: 'Solar asset & maintenance management',
    lead: 'Every inverter, string and panel of your plants, the work done on them, the parts they use and what it costs — in one place, in Macedonian and English, on the desk and in the field.',
    try: 'Try the demo', tryAs: 'Try as {role}',
    showTitle: 'Built around the daily work', showSub: 'Three screens most people use every day.',
    show: {
      dashboard: { t: 'Know what needs attention', d: 'Home shows what to act on first: overdue work, equipment that is not working, maintenance that is due and requests waiting for a decision.', p: ['Every number opens its records', 'Company-wide or one plant', 'No invented production figures'] },
      topology: { t: 'See how every plant is built', d: 'Site, block, inverter, string and panel — with the electrical path to the transformer station and the drawings of the plant.', p: ['Plant structure explorer', 'Diagrams with live status per inverter', 'Connected equipment on every profile'] },
      workorder: { t: 'Run work orders from fault to closure', d: 'A fault becomes a work order; the technician accepts, works, records parts and time, and completes with a note; the Owner verifies.', p: ['Phone-friendly field screens', 'QR codes on every asset', 'Full history kept'] },
    },
    allTitle: 'Everything in one system', ctaTitle: 'See it with your own plants in mind', ctaSub: 'Sign in with a demo account — Owner, Technician or Viewer — and walk through a real workflow.',
    foot: 'internal system for solar plant maintenance · prototype with demo data',
  },
};
