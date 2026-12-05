export default {
  nav: { replenishment: 'Replenishment' },
  err: { request_open: 'There is already an open request for this part.', no_supplier: 'The part has no supplier. Add one first.' },
  audit: { pr: { create: 'Purchase request {number}: {qty} × {part}', approved: 'Purchase request {number} approved', rejected: 'Purchase request {number} rejected', converted: 'Purchase request {number} became draft order {po}' } },
  rep4: { title: 'Replenishment', sub: 'What is low, who asked for it and what was decided. Internal: nothing is ordered automatically.', tab: { needs: 'Low stock', requests: 'Purchase requests', valuation: 'Stock value', consumption: 'Parts consumption' },
    orders: 'Work orders', suggested: 'Suggested order', request: 'Request purchase', lowReason: 'Below minimum stock', noneLow: 'No part is at or below its minimum.', noRequests: 'No purchase requests yet.', estCost: 'Estimated cost', requestedBy: 'Requested by', toPo: 'Create draft order',
    status: { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', converted: 'Draft order created' }, noAuto: 'An approved request becomes a DRAFT purchase order. Placing the order with the supplier is always done by hand.', draftCreated: 'Draft order {number} created.',
    total: 'Stock value', valuationNote: 'Quantity in stock × the part’s current catalogue unit cost: an estimate of value, not an accounting figure.', byWarehouse: 'By warehouse', byCategory: 'By category', cost: 'Recorded cost', consNote: 'Quantities are issues to work orders minus returns; cost uses the unit cost recorded when each part was issued.' },
};
