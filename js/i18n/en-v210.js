export default {
  nav: { faults: 'Faults', report: 'Report' },
  wo: { newSub: 'Plan corrective work directly. Field staff report faults instead.' },
  perm: { caps: { reportFault: 'Report faults and condition' } },
  err: {
    invalid_severity: 'Choose a severity.', category_required: 'Choose a fault category or a problem code.', fault_closed: 'This fault is already handled.',
    invalid_rating: 'Choose a rating from 1 to 5.', observations_required: 'Describe what you observed.', invalid_position: 'Faults cannot be reported on this kind of position.',
  },
  notify: { faultCritical: 'Critical fault {number} on {code}' },
  audit: {
    fault: { report: 'Fault {number} reported: {title}', triage: 'Fault {number} triaged', dismiss: 'Fault {number} dismissed', wo: '{number} created for faults {faults}', toWo: 'Fault {number} → {wo}', linked: '{number}: faults linked ({faults})', fromInspection: 'Fault {number} from inspection {ins}' },
    condition: { create: 'Condition report {number} for {asset}: {rating}' },
  },
  ins: { kindLabel: 'Inspection type', kinds: { routine: 'Routine', preventive: 'Preventive' } },
  flt: {
    report: 'Report fault', reportSub: 'Any level: plant, block, inverter, string or a single panel.', submit: 'Submit fault', reported: 'Reported', where: 'Where is the fault?',
    wholePlant: 'Whole plant', pickEquipment: 'Inverter / device', byCode: 'Or enter a position code (string, panel…)', byCodeHelp: 'Scan or type the code printed on the label.', codeNotFound: 'No position with that code.',
    titleLabel: 'What is wrong?', severity: 'Severity', severityHelp: 'Major raises the work-order priority to at least medium, critical to at least high and alerts the dispatchers.',
    sev: { minor: 'Minor', major: 'Major', critical: 'Critical' }, catFromCode: '— from the problem code —', recommended: 'Recommended action',
    createWoNow: 'Create a work order now', status: { new: 'New', triaged: 'Triaged', wo_created: 'WO created', resolved: 'Resolved', dismissed: 'Dismissed' },
    chips: { new: 'New', triaged: 'Triaged', wo_created: 'With WO', resolved: 'Resolved', dismissed: 'Dismissed', all: 'All' },
    sub: 'Reported faults and inspection findings. Triage them, group them into work orders or dismiss them.', number: 'Number', none: 'No faults match these filters.',
    allSeverities: 'All severities', select: 'Select', selectedN: '{n} selected', createWo: 'Create work order', linkWo: 'Link to work order', noActiveWo: 'No active work order on this plant.',
    createWoHelp: 'One work order for {n} fault(s). It is placed on their common position; priority follows the worst severity.',
    triage: 'Triage', dismiss: 'Dismiss', dismissed: 'Dismissed', details: 'Fault', source: 'Source', sources: { manual: 'Reported', inspection: 'Inspection', condition: 'Condition report', status: 'Status change' },
    triagedBy: 'Triaged', resolvedAt: 'Resolved', historyTab: 'Condition & faults', noHistory: 'No inspections, faults or condition reports yet.', nFaults: '{n} faults',
    toTriage: 'Faults to triage', fromInspectionHelp: 'Failed items are fault reports. Triage them and create work orders in', submittedFaults: 'Inspection submitted: {n} faults recorded.',
  },
  cond: {
    title: 'Condition report', new: 'Condition report', rating: 'Condition', ratings: { 5: 'Excellent', 4: 'Good', 3: 'Fair', 2: 'Poor', 1: 'Failed' },
    observations: 'Observations', nextCheck: 'Next check', raiseFault: 'Raise a fault if Poor or Failed', raiseHelp: 'Poor → major fault, Failed → critical fault.',
    help: 'Record the current condition of this unit. It does not change the operating status.', saved: 'Condition report saved', savedWithFault: 'Condition report saved; fault {number} raised',
  },
};
