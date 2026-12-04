export default {
  topo: {
    tab: 'Topology', views: 'Topology views', view: { hierarchy: 'Hierarchy', physical: 'Physical layout', electrical: 'Electrical' },
    schematicNote: 'Schematic built from registered locations — not the real site drawing. Upload the production layout under Documents (type: Drawing / layout).',
    electricalHelp: 'Built from registered connections: grid point ← meter ← transformer ← inverters ← MPPT ← strings. Expand a node to see what feeds it.',
    feeders: '{n} feeding', kinds: { dc: 'DC', ac: 'AC', comm: 'Comm', series: 'Series', internal: 'Internal' },
    locKinds: { zone: 'Zone', row: 'Row', table: 'Table', building: 'Building', cabinet: 'Cabinet' },
    location: 'Physical location', setLocation: 'Set location', slot: 'Slot', noLocation: 'No location registered yet.',
    path: 'Electrical path to the grid', noPath: 'Not connected upstream yet.', seriesSlot: 'position {n} of {of} in series',
    connections: 'Electrical connections', connect: 'Connect', disconnect: 'Disconnect', ended: 'Ended', with: 'With', ports: 'Ports', period: 'Period', noConnections: 'No connections registered.',
    to: 'Connect to', fromPort: 'Output port', toPort: 'Input port', connectHelp: 'Registers a connection from {code}. Connections are dated and never overwritten.',
    disconnectHelp: 'The connection is ended today and stays in the history.', saved: 'Topology updated', created: 'Position created',
    addBlock: 'Add block', addInverter: 'Add inverter', addDevice: 'Add device', addDc: 'Add MPPTs and strings', newBlockName: 'Block',
    add: { block: 'Add block', inverter: 'Add inverter', device: 'Add device' }, codeHelp: 'Leave empty to use the next code automatically.',
    bulkHelp: 'Creates MPPT inputs, strings and panel positions, and connects each string to its MPPT input. Units are registered later (or imported).',
    mppts: 'MPPT inputs', stringsPerMppt: 'Strings per MPPT', modulesPerString: 'Panels per string', bulkDone: '{strings} strings and {modules} panel positions created',
  },
  err: {
    invalid_child_kind: 'This kind cannot be added here.', dc_exists: 'This inverter already has a DC configuration.', cross_site: 'Both ends must belong to the same plant.',
    self_connection: 'A position cannot connect to itself.', already_connected: 'These positions are already connected.', port_busy: 'This output port already has an active connection.',
    would_cycle: 'This connection would create a loop.', already_ended: 'This connection has already ended.',
  },
  audit: {
    topology: {
      create: '{code} added ({kind})', bulkDc: '{code}: {mppts} MPPT, {strings} strings, {modules} panel positions added', locationCreate: 'Location {code} · {name} added',
      locate: '{code} located at {location}', connect: '{code} → {to} connected ({kind})', disconnect: '{code} → {to} disconnected ({kind})',
    },
  },
};
