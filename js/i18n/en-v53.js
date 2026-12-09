// V5.3: production, contacts, plant map, deadlines.
export default {
  prod: {
    title: 'Production', reportTitle: 'Production', reportSub: 'Energy per plant against expected, {from} – {to}',
    produced12: 'Produced (12 months)', vsExpected: 'Against expected', expectedWas: 'expected {v}', revenue: 'Revenue', missing: 'Months missing', missingN: '{n} month(s) without data', complete: 'All months entered',
    monthsWithData: '{n} month(s) with data', actual: 'Produced', expected: 'Expected', index: 'Index', specific: 'kWh/kWp', pr: 'PR', stopLoss: 'Lost to stops (kWh)', source: 'Source', month: 'Month', noData: 'no data',
    none: 'No production entered yet.', underN: 'Plants under 90 %',
    how: 'Expected = installed kWp × expected yield per kWp for the month (Owner\'s estimate settings) × days. Index = produced ÷ expected. PR is shown only when the month\'s irradiation is entered. Months without data are not counted as zero.',
    prHelp: 'Performance ratio needs the month\'s irradiation (kWh/m²) from the portal or a weather station.',
    enter: 'Enter production', enterHelp: 'From the meter reading or the portal\'s monthly report. Entering a month again replaces it.', kwhLabel: 'Energy produced (kWh)', irrLabel: 'Irradiation (kWh/m², optional)', note: 'Note', saved: 'Production saved',
    import: 'Import from file', noHeader: 'No production columns found. The file needs a plant, a month and an energy (kWh) column.', mapHelp: 'Matched by column name. Plants are found by code or name; months like 2026-11 or 11.2026.',
    importN: 'Import {n} row(s)', imported: '{saved} month(s) added, {updated} updated · {unknownSite} unknown plant(s) · {invalid} unreadable row(s)',
    src: { meter: 'Meter', portal: 'Portal', import: 'File', demo: 'Demo' },
    f: { site: 'Plant (code or name)', month: 'Month', kwh: 'Energy (kWh)', irradiation: 'Irradiation (kWh/m²)' },
  },
  ct: {
    title: 'Contacts', sub: 'Outside people and organisations your plants depend on. Emergency contacts first.', add: 'Add contact', edit: 'Edit contact', none: 'No contacts yet.', noneSite: 'No contacts for this plant yet.',
    call: 'Call', email: 'Email', allSites: 'All plants', forPlants: 'Plants', emergency: 'Emergency', emergencyLabel: 'Emergency contact (shown first)', remove: 'Remove', removed: 'Contact removed', saved: 'Contact saved',
    name: 'Name', organisation: 'Organisation', phone: 'Phone', phone2: 'Second phone', notes: 'Notes', kind: 'Type', sitesHelp: 'Hold Ctrl (or long-press on a phone) to choose several. None chosen = all plants.',
    kinds: { dso: 'Distribution operator (DSO)', emergency: 'Emergency services', insurer: 'Insurer', landowner: 'Landowner', security: 'Security', cleaning: 'Panel cleaning', service: 'Equipment service', supplier: 'Supplier', authority: 'Authority', other: 'Other' },
    cardTitle: 'Contacts for this plant', all: 'All contacts',
  },
  nav: { contacts: 'Contacts', map: 'Plant map', deadlines: 'Deadlines' },
  hub: { r: { production: { t: 'Production', d: 'Energy per plant against expected, revenue, missing months' } } },
  audit: { prod: { record: 'Production {code} {month}: {kwh} kWh', import: 'Production imported from {file}: {n} month(s)' }, contact: { create: 'Contact {name} added', update: 'Contact {name} changed', remove: 'Contact {name} removed' } },
  err: { invalid_month: 'Choose a month up to the current one.', contact_needs_phone: 'Enter a phone number or an email address.', name_required: 'Enter a name.' },
};
