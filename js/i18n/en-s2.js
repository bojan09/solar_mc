export default {
  nav: { stations: 'Transformer stations' },
  err: {
    not_station_model: 'Choose a transformer station model.', future_date: 'The installation date cannot be in the future.', nothing_selected: 'Select at least one inverter.',
    duplicate_selection: 'The same inverter is selected twice.', inverter_linked: 'This inverter is already linked to a station or another device. End that link first.',
  },
  audit: { station: { register: 'Station {code} registered (unit {serial})', associate: '{count} inverter(s) linked to station {code}' } },
  stn: {
    title: 'Transformer stations', sub: '{n} registered. Inverters, maintenance and documents come from the plant records.', station: 'Station', all: 'All',
    designation: 'Station name', code: 'Code', codeAuto: 'Assigned automatically (plant code + TR number)', installDate: 'Installation date', location: 'Physical location',
    inverters: 'Inverters', openWos: 'Open work orders', openFaults: 'Open faults', nextMaintenance: 'Next maintenance', register: 'Register station',
    registerHelp: 'Creates the station, its unit with a permanent asset ID and its QR identity in one step.', place: 'Plant or block', registered: 'Station registered', none: 'No stations match.',
    noFree: 'Every inverter of this plant is already linked.', associate: 'Link inverters', associateHelp: 'Creates active AC connections from the inverters to this station.', allFree: 'All {n} unlinked inverters of this block',
    associated: '{n} inverter(s) linked', dissociate: 'End link', dissociated: 'Link ended', associatedEquipment: 'Associated equipment', maintenance: 'Maintenance', documentation: 'Documentation',
    qrHelp: 'This QR code is bound to the station\'s permanent ID. Editing the station never changes it.', identification: 'Identification', connected: 'Connected load', connectedAc: 'Connected inverter AC capacity',
    rating: 'Station rating', noneLinked: 'Nothing is linked.', protection: 'Protection and distribution', otherEquipment: 'Other connected equipment', noPlanned: 'No planned maintenance.',
    upcoming: 'Upcoming maintenance', pmPlans: 'Maintenance plans', completedWos: 'Completed work orders',
  },
};
