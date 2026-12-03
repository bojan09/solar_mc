export default {
  nav: { catalog: 'Equipment catalogue' },
  kind: { device: 'Device' },
  perm: { caps: { manageCatalog: 'Manage equipment types and models' } },
  catalog: {
    sub: 'Equipment types, technical fields and models', models: 'Models', types: 'Types', newModel: 'New model', newType: 'New type',
    newTypeHelp: 'New types are installed in device positions (transformers, meters, monitoring…). The asset-ID prefix cannot change later.',
    nameEn: 'Name (English)', category: 'Category', prefix: 'Asset-ID prefix', prefixHelp: '2–4 letters, e.g. TRF.', slot: 'Installed in', fields: 'Technical fields',
    units: 'Units', keySpec: 'Key specification', warrantyYears: 'Warranty (years)', saved: 'Saved', specs: 'Technical specifications', unitFields: 'This unit',
    categories: { generation: 'Generation', conversion: 'Conversion', protection: 'Protection', distribution: 'Distribution', metering: 'Metering', monitoring: 'Monitoring', storage: 'Storage', other: 'Other' },
    fieldTypes: { number: 'Number', text: 'Text', select: 'Choice', date: 'Date' }, scopes: { model: 'Model', unit: 'Unit' },
    fieldLabel: 'Field name', fieldKey: 'Field key', fieldType: 'Type', unit: 'Unit', options: 'Choices (comma-separated)', scope: 'Applies to', required: 'Required',
    addField: 'Add field', removeField: 'Remove field', core: 'built-in', noModels: 'No models of this type yet.',
    fieldsHelp: 'Model fields are filled once per model (datasheet values); unit fields per physical unit. Removing a field hides it; stored values stay in the history.',
    assetId: 'Asset ID', commissioned: 'Commissioned', unitEditHelp: 'Corrections are recorded in the history with the previous values.',
    tabPositions: 'Positions', tabRegister: 'Register', registerSub: 'Every serialised unit: installed, in stock, removed or under RMA',
    allCategories: 'All categories', allTypes: 'All types', allLifecycle: 'All lifecycle states', otherEquipment: 'Other equipment',
    unitsInstalled: '{n} installed of {total}', seeRegister: 'See all in the register', noUnits: 'No units of this model yet.',
  },
  err: {
    spec_required: 'A required technical field is empty.', invalid_prefix: 'Prefix: 2–4 letters.', prefix_taken: 'This prefix is already used.',
    invalid_field_key: 'Field key: starts with a letter, letters and digits only.', field_exists: 'This field already exists.', options_required: 'Enter at least one choice.',
    field_core: 'Built-in fields cannot be removed.', manufacturer_required: 'Manufacturer is required.', model_required: 'Model is required.', model_taken: 'This model already exists.',
  },
  audit: {
    equipment: { update: '{asset}: updated {fields}' },
    catalog: {
      typeCreate: 'Equipment type {type} ({prefix}) created', typeUpdate: 'Equipment type {type}: updated {fields}', addField: '{type}: field “{field}” added',
      removeField: '{type}: field “{field}” removed', modelCreate: 'Model {model} added ({type})', modelUpdate: 'Model {model}: updated {fields}',
    },
  },
};
