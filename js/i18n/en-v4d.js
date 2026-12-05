export default {
  nav: { warranty: 'Warranty and lifecycle' },
  warr: { title: 'Warranty and lifecycle', sub: 'From registered equipment data. A missing date or provider stays missing: nothing is guessed.', start: 'Warranty start', provider: 'Warranty provider', active: 'Warranty active', expired: 'Expired', unknown: 'Unknown', expiringN: 'Expiring within {n} days',
    tab: { expiring: 'Expiring soon', expired: 'Expired', incomplete: 'Incomplete records', planning: 'Replacement planning', lifecycle: 'Lifecycle summary' }, state: { active: 'Active', expiring: 'Expiring', expired: 'Expired', unknown: 'Unknown' }, daysLeft: '{n} days left',
    fromModel: 'manufacturer of the model', missing: 'Missing', failures: 'Corrective WOs', years: 'Years in operation', cost: 'Maintenance cost', none: 'Nothing to show.',
    problem: { no_end: 'warranty end', no_start: 'warranty start', no_provider: 'provider', no_document: 'warranty document', bad_order: 'end before start' },
    method: 'Warranty state uses the registered end date (expiring = within {days} days). Provider falls back to the model manufacturer and is labelled. Years in operation count from the first installation to today (or to removal). Replacement planning lists units that are expired or expiring with two or more corrective work orders; it is a list of facts, not a prediction. Retired and scrapped units are left out of the warranty lists.' },
};
