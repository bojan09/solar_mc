export default {
  audit: { import: { station: 'Station {code} registered by import {number}', stations: 'Import {number}: {n} stations', update: '{asset} updated by import {number} ({fields})', updates: 'Import {number}: {n} units updated', links: 'Import {number}: {n} inverters linked to stations' }, op: { importFailed: 'Import {number} rejected ({file})' } },
  imp: {
    kinds: { stations: 'Transformer stations', updates: 'Technical updates', links: 'Inverter-to-station links' },
    kindHelp: {
      stations: 'One row per station: plant, optional block, name, station model, serial number and installation date. Position, unit and asset ID are created together.',
      updates: 'One row per unit (asset ID or serial): a technical field and value, commissioning and warranty dates, purchase cost. Only the columns you map are changed.',
      links: 'One row per inverter: the station it feeds. Existing links are kept; moving an inverter needs the old link ended first.',
    },
    created: { stations: 'Stations', updated: 'Units updated', unchanged: 'Unchanged', links: 'Inverters linked', already: 'Already linked' },
    fields: {
      stations: { site: 'Plant', block: 'Block', name: 'Station name', code: 'Station code', model: 'Model', serial: 'Serial number', installDate: 'Installation date', notes: 'Notes' },
      updates: { asset: 'Asset ID or serial', field: 'Technical field', value: 'Value', commissionedAt: 'Commissioned', warrantyEnd: 'Warranty end', cost: 'Purchase cost' },
      links: { inverter: 'Inverter', station: 'Station' },
    },
    err: {
      block_unknown: 'unknown block', too_long: 'too long (max 120 characters)', not_station_model: 'this model is not a transformer station model', unit_unknown: 'no unit with this asset ID or serial', unit_final: 'unit is scrapped or retired',
      field_value_pair: 'give both a field and a value', field_unknown: 'not a unit-level technical field of this equipment type', invalid_value: 'value does not fit the field', nothing_to_update: 'no change given in this row',
      conflict_in_file: 'different values for the same unit in the file', no_change: 'already has this value (skipped)', inverter_unknown: 'unknown inverter', station_unknown: 'unknown transformer station', cross_site: 'inverter and station are in different plants',
      already_linked: 'already linked to this station (skipped)', inverter_linked: 'inverter already feeds another device; end that link first',
    },
  },
};
