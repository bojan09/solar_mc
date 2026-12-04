export default {
  nav: { reliability: 'Reliability' },
  dash: { installedEquipment: 'Installed equipment', pmRate: 'PM completion', pmRateSub: '{done} of {due} on time (12 mo)', cost12: 'Maintenance cost (12 mo)' },
  plant: { faultDist: 'Fault distribution', faults: 'faults', noFaults: 'No faults reported for this plant.', maintHistory: 'Maintenance history', noHistory: 'No completed work in this period.', reliability: 'Reliability' },
  rel: {
    title: 'Equipment reliability', sub: 'derived from work orders, not measured runtime',
    prov: { recorded: 'Recorded', entered: 'Entered', calculated: 'Calculated' },
    howTitle: 'How to read these figures',
    how: {
      recorded: 'Counted or read straight from records (work orders, timestamps).', entered: 'Typed in by a person (for example estimated lost energy).', calculated: 'Derived from recorded values by a formula.',
      failure: 'A failure is a corrective work order on a unit; its time is the report time. Cancelled orders are not failures.',
      mtbf: 'MTBF uses calendar time since commissioning (no runtime data exists), so it is indicative. Figures with fewer than 2 failures are not shown.',
    },
    failures: 'Failures', mttr: 'MTTR (repair time)', toStart: 'Time to start', downtime: 'Downtime (estimate)', lostKwh: 'Estimated lost energy', pmRate: 'PM completion', woRate: 'Work order completion',
    f: {
      failures: 'Corrective work orders on units', mttr: 'Mean of started → completed', toStart: 'Mean of reported → started', downtime: 'Reported → completed; real outages are not measured',
      lost: 'Sum of estimates entered on work orders', pm: '{done} of {due} done within the grace period', wo: '{done} of {total} work orders completed',
    },
    sample: 'n = {n}', notEnough: 'Not enough data (n = {n}, needs {min})',
    unit: { h: 'h', d: 'days', y: 'years' }, unitCol: 'Unit', units: 'Units', mtbf: 'MTBF', perUnitYear: 'Failures per unit-year',
    trendFailures: 'Failures per month', trendMttr: 'Repair time per month', noFailures: 'No failures in this period.',
    byType: 'By equipment type', byModel: 'Models with most failures per unit-year', mix: 'Preventive vs corrective', labourHours: 'Labour hours',
    repeated: 'Repeated failures', repeatedHelp: 'Units with two or more corrective work orders. “Repeats” counts failures within {days} days of the previous one.', repeatsIn: 'Repeats ≤ {days} d',
    interval: 'Mean interval', lastFailure: 'Last failure', noRepeats: 'No unit has repeated failures in this period.', csv: 'CSV: units',
  },
};
