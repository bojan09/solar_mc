export default {
  err: {
    not_viewable: 'This file cannot be shown as a diagram.', not_current: 'Markers can only be changed on the current version.', invalid_point: 'The marker must be inside the drawing.',
    too_many_markers: 'This diagram already has the maximum number of markers.',
  },
  audit: { doc: { markerAdd: '{name}: marker for {target} added (v{version})', markerUpdate: '{name}: marker for {target} changed (v{version})', markerRemove: '{name}: marker for {target} removed (v{version})' } },
  dg: {
    viewer: 'Diagram viewer', tools: 'Diagram tools', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit', stage: 'Diagram {name}', markEquipment: 'Mark equipment',
    viewHint: 'Drag to move, scroll or pinch to zoom, select a marker for details.', editHint: 'Click the drawing to add a marker; drag a marker to move it.',
    pdfNote: 'PDF files are shown by the browser and cannot carry positioned markers. Equipment references are listed below.', pdfFallback: 'The browser cannot show this PDF here. Download it instead.', dxfFailed: 'This drawing could not be displayed.',
    markedEquipment: 'Marked equipment', marker: 'Marker', target: 'Equipment', show: 'Show', noMarkers: 'No equipment is marked on this version.', addRef: 'Add equipment reference', addMarker: 'Mark equipment',
    editMarker: 'Edit marker', removeMarker: 'Remove marker', removeBody: 'The equipment record is not affected.', targetHelp: 'Enter a position code or an asset ID. The marker opens that record.', label: 'Marker text (optional)',
    added: 'Marker added', saved: 'Marker saved', removed: 'Marker removed', selected: 'Selected equipment', pickMarker: 'Select a marker on the drawing.', missing: 'Record not found', openWos: 'Open work orders', openFaults: 'Open faults',
    lastInspection: 'Latest inspection', openProfile: 'Open profile', carried: 'Copied from earlier version', carriedHelp: 'Check that this marker still sits on the right element, then edit it to confirm.',
    onDiagrams: 'Appears on diagrams', noDiagrams: 'Not marked on any diagram.', openMarker: 'Open on diagram',
  },
};
