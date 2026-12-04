export default {
  nav: { documents: 'Documents' },
  err: { title_required: 'Enter a title.' },
  audit: { doc: { version: '{name}: version {version} uploaded', update: '{name}: details changed ({fields})', remove: 'Document deleted: {name} (v{version})' } },
  docs: {
    kind: 'Category', help: 'PDF, PNG, JPEG, WebP or DXF, up to 5 MB. Photos are resized automatically.',
    kinds: {
      manual: 'Manual', datasheet: 'Datasheet', electrical_diagram: 'Electrical diagram', single_line: 'Single-line diagram', drawing: 'Technical drawing',
      installation: 'Installation documentation', certificate: 'Certificate', warranty: 'Warranty document', inspection_report: 'Inspection report',
      maintenance_report: 'Maintenance report', photo: 'Photo', procedure: 'Internal procedure', layout: 'Plant layout', contract: 'Contract', other: 'Other',
    },
    owners: { position: 'Plant / position', equipment: 'Unit', model: 'Equipment model', fault: 'Fault', condition: 'Condition report', connection: 'Electrical connection',
      plan: 'Maintenance plan', workOrder: 'Work order', inspection: 'Inspection', org: 'Company library' },
    library: 'Technical library', librarySub: 'Manuals, diagrams, certificates, procedures and reports across all plants and equipment.', companyLibrary: 'Company library',
    expiry: { valid: 'Valid', expiring: 'Expiring', expired: 'Expired' }, restricted: 'Restricted', rev: 'Rev {rev}', details: 'Details', addDetailed: 'Add with details',
    docTitle: 'Title', attachedTo: 'Attached to', validUntil: 'Valid until', anyOwner: 'Attached to: anything', allKinds: 'All categories', anyValidity: 'Any validity',
    noneFound: 'No documents match these filters.', newTitle: 'Upload document', access: 'Who can see it', accessHelp: 'Leave all unticked for everyone. Admins always see every document.',
    file: 'File', titleFromFile: 'From the file name', number: 'Document number', revision: 'Revision', validHelp: 'For certificates and warranties; shows an expiry warning 60 days ahead.',
    tags: 'Tags', tagsExample: 'grounding', tagsHelp: 'Comma-separated, used by search.', note: 'Notes', ownerHelp: 'Other owners (units, work orders, inspections…) upload from their own page.',
    fileRequired: 'Choose a file.', open: 'Open', newVersion: 'Upload new version', preview: 'Preview', everyone: 'Everyone', versions: 'Version history', version: 'Version',
    current: 'Current', versionNote: 'What changed', versionAdded: 'New version uploaded', noChange: 'Nothing changed', attnExpiring: 'Documents expiring',
  },
};
