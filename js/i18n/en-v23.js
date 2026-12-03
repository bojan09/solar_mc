export default {
  nav: { sites: 'Plants' },
  sites: { sub: { one: '{n} plant', other: '{n} plants' } },
  plant: {
    new: 'New plant', created: 'Plant created', code: 'Plant code', codeHelp: '2–12 characters: letters, digits, dash (e.g. SK02).',
    newHelp: 'Register the plant first; then add blocks and equipment. Capacities are calculated from registered equipment.',
    status: 'Plant status', statuses: { commissioning: 'Commissioning', operational: 'Operational', limited: 'Limited operation', out_of_service: 'Out of service', decommissioned: 'Decommissioned' },
    mounting: 'Mounting', mountings: { ground: 'Ground-mounted', roof: 'Rooftop', carport: 'Carport' },
    gridPoint: 'Grid connection point', voltageLevel: 'Voltage level', exportLimit: 'Export limit', dso: 'Distribution system operator',
    lat: 'Latitude', lng: 'Longitude', map: 'Open map', details: 'Plant', technical: 'Technical data', figures: 'Plant figures',
    dc: 'DC capacity', ac: 'AC capacity', dcac: 'DC / AC (ratio)', strings: 'Strings', units: 'Installed units', emptySlots: '{n} empty positions',
    personnel: 'Maintenance personnel', noPersonnel: 'Nobody is assigned yet. Assign plants on the employee profile.', manageOnProfiles: 'Manage',
    photos: 'Plant photos', noPhotos: 'No photos yet. Upload them under Documents (type: Photo).', allDocuments: 'All documents',
    derivedNote: 'capacities calculated from registered equipment',
  },
  err: {
    invalid_code_format: 'Code: 2–12 characters, letters, digits or dash.', code_taken: 'This code is already used.', city_required: 'City is required.',
    invalid_coordinates: 'Coordinates are out of range.',
  },
  audit: { plant: { create: 'Plant {code} · {name} registered', update: 'Plant {code}: updated {fields}' } },
};
