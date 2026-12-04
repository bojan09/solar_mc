export default {
  err: {
    invalid_warehouse: 'Choose an active warehouse.', return_exceeds_issued: 'You cannot return more than was issued to this work order.',
    same_warehouse: 'Choose two different warehouses.', site_required: 'A plant store needs its plant.', central_required: 'The central warehouse cannot be deactivated.',
  },
  audit: {
    wo: { partReturn: '{number}: returned {qty} × {part}' },
    stock: { transfer: '{part}: {qty} moved {from} → {to}' },
    warehouse: { create: 'Warehouse {code} created: {name}', update: 'Warehouse {code}: updated {fields}' },
  },
  inv: { kinds: { return: 'Returned', transfer_out: 'Transfer out', transfer_in: 'Transfer in' } },
  wh: {
    warehouse: 'Warehouse', title: 'Warehouses', new: 'New plant store', kind: 'Kind', kinds: { central: 'Central', site: 'Plant store' }, address: 'Address',
    active: 'Active', inactive: 'Inactive', stock: 'Stock in this warehouse', empty: 'This warehouse holds no stock.', inStock: '{n} in stock',
    allWarehouses: 'All warehouses', allKinds: 'All movement types', allParts: 'All parts', byWarehouse: 'Stock by warehouse',
    tabs: { parts: 'Parts', warehouses: 'Warehouses', movements: 'Movements', consumption: 'Consumption' },
    filter: { kind: 'Movement type', wh: 'Warehouse', part: 'Part', from: 'From', to: 'To' },
    transfer: 'Transfer', from: 'From warehouse', to: 'To warehouse', transferred: 'Stock transferred',
    compatible: 'Compatible models', compatibleParts: 'Compatible spare parts', compatibleShort: 'compatible', universal: 'Universal: fits any equipment.',
    compatHelp: 'Tick the models this part fits. Leave everything unticked for universal parts (cables, fuses, consumables).', noCompatible: 'No model-specific parts listed. Universal parts fit too.',
    issueHelp: 'Parts marked ✓ are compatible with this unit’s model; ⚠ marks parts listed for other models.', incompatibleWarn: 'Warning: this part is not listed as compatible with the unit’s model.',
    return: 'Return part', returned: 'Part returned to stock', nothingToReturn: 'Nothing has been issued to this work order.', issuedN: 'issued {n}', unusedReason: 'Not used',
    partsUsed: 'Parts used', noPartsUsed: 'No spare parts have been used on this unit.',
    noMovements: 'No movements match these filters.', groupBy: 'Group by', by: { part: 'Part', site: 'Plant', model: 'Equipment model' },
    woCount: 'Work orders', noConsumption: 'No parts were used in this period.', noUnit: 'Not linked to a unit',
    consumptionHelp: 'Consumption = parts issued to work orders minus parts returned, valued at the part cost.',
  },
};
