export default {
  status: { warning: 'Warning', not_working: 'Faulty' },
  lifecycle: { registered: 'Registered (stock)', replaced: 'Replaced', removed: 'Removed' },
  life: {
    register: 'Register unit', registerHelp: 'Registers the unit in stock with a new asset ID. Install it into a position later.', registered: 'Unit registered',
    purchaseDate: 'Purchase date', install: 'Install', installed: 'Unit installed', remove: 'Remove', removed: 'Unit removed', commission: 'Commission', commissioned: 'Commissioning recorded',
    retire: 'Retire', retiredToast: 'Unit retired', relocate: 'Relocate', disposition: 'After removal',
    removeHelp: 'Ends the installation; the position becomes empty. Work orders, costs and history stay with the unit.',
    retireHelp: 'Retirement is final: the unit can no longer be installed. Its history stays.',
    dispositions: { registered: 'Back to stock', removed: 'Removed (decide later)', rma: 'Sent for RMA', scrapped: 'Scrapped' },
    warranty: { active: 'Warranty active', expiring: 'Warranty expiring', expired: 'Warranty expired', unknown: 'Warranty unknown' },
    allWarranty: 'All warranty states', warrantySoon: 'Warranty expiring (90 days)', serialHistory: 'Serial number history',
    ev: { registered: 'Registered in stock', commissioned: 'Commissioned on {date}', disposition: 'Removed → {state}', retired: 'Retired', serial: 'Serial number corrected' },
  },
  err: {
    already_installed: 'The unit is already installed.', not_installed: 'The unit is not installed.', still_installed: 'Remove the unit before retiring it.',
    date_in_future: 'The date cannot be in the future.', invalid_disposition: 'Choose what happens to the unit.',
  },
  audit: {
    equipment: {
      register: '{asset} registered in stock', install: '{asset} installed at {code}', commission: '{asset} commissioned on {date}',
      remove: '{asset} removed from {code} → {disposition}', retire: '{asset} retired',
    },
  },
};
