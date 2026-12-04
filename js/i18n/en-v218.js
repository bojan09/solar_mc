export default {
  err: { already_linked: 'This document is already attached to that asset.' },
  audit: { doc: { link: '{name}: linked to {target}', unlink: '{name}: unlinked from {target}' } },
  docs: {
    linkedTo: 'Also linked to', linkAdd: 'Link to an asset', linkType: 'Asset type', linkCode: 'Position code or asset ID', linkNone: 'Not linked to any other asset.',
    linkNotFound: 'No asset with that code.', unlink: 'Unlink', linked: 'Linked', linkedFrom: 'Linked from {owner}', linkAdded: 'Document linked', linkRemoved: 'Link removed',
    linkTypes: { position: 'Position (plant, block, inverter…)', equipment: 'Unit (asset ID)' },
  },
};
