export default {
  common: { globalSearch: 'Search codes, serials, work orders, parts… ( / )' },
  dash: { planned: 'Planned work and supply' },
  auth: {
    title: 'Sign in', sub: 'SolarOps — solar asset and maintenance management', user: 'Employee', pin: 'PIN', signIn: 'Sign in',
    demoNote: 'Prototype sign-in. Demo PIN for every employee: {pin}. Production uses real accounts.',
    missing: 'Choose an employee and enter the PIN.', welcome: 'Signed in as {name}', signOut: 'Sign out',
    changePin: 'Change PIN', currentPin: 'Current PIN', newPin: 'New PIN', confirmPin: 'Repeat new PIN', pinHelp: '4 to 8 digits.', pinChanged: 'PIN changed',
    noAccess: 'No access', noAccessBody: 'Your role ({role}) does not have permission for this page. Ask an administrator if you need it.',
  },
  search: {
    tooShort: 'Type at least 2 characters.', found: '{n} matches', more: '+{n} more — refine the search', inactive: 'inactive',
    types: { position: 'Positions', equipment: 'Units by serial number', workOrder: 'Work orders', inspection: 'Inspections', part: 'Parts', supplier: 'Suppliers', purchaseOrder: 'Purchase orders', document: 'Documents', user: 'Employees' },
  },
  err: {
    invalid_pin: 'Wrong PIN.', invalid_pin_format: 'The PIN must have 4 to 8 digits.', pin_mismatch: 'The new PINs do not match.',
    locked: 'Too many wrong attempts. Try again in {s} s.', internal_error: 'Something went wrong. Nothing was saved; please try again.',
    too_short: 'Too short.', too_long: 'Too long.', invalid_number: 'Enter a valid number.', invalid_format: 'Invalid format.',
  },
  audit: { auth: { login: '{name} signed in', logout: '{name} signed out', changePin: '{name} changed their PIN' } },
};
