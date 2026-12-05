export default {
  err: { source_required: 'Say where this statement comes from (datasheet, manual or tested).' },
  audit: { compat: { set: '{part}: {model} is now {status}', remove: '{part}: {model} removed from compatibility' } },
  compat: { specsHelp: 'One per line, as name: value', replHelp: 'Part numbers, comma separated', status: { confirmed: 'Confirmed', unverified: 'Not verified', incompatible: 'Incompatible' }, source: 'Source', sourceHelp: 'For example: manufacturer datasheet, installation manual, tested on site.', byOwner: 'Marked by the Owner', confirm: 'Confirm', markIncompatible: 'Mark incompatible', addUnverified: 'Add model (not verified)',
    none: 'No compatibility has been defined for this part. It is not shown as compatible with any equipment.', help: '“Confirmed” means the Owner recorded the source. “Not verified” links come from earlier data or were added without a source.',
    refs: 'References and specifications', replacements: 'Can be replaced by', replaces: 'Replaces', specs: 'Technical specifications', usage: 'Where it was used', noUsage: 'This part has not been issued to a work order.',
    forModel: 'Parts for this model', forModelHelp: 'Only parts with a recorded link are listed. Confirm the source before relying on a part.', stock: 'In stock' },
};
