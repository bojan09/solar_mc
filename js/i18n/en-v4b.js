export default {
  user: { system: 'System' },
  audit: { approval: { review: 'Review requested: {type} for {number}', comment: 'Comment added to an approval', rules: 'Approval rules changed', escalated: '{n} approvals escalated' } },
  notify: { review: { wo: 'Review needed for work order {number}', expense: 'Major expense review for work order {number}', incident: 'Incident {number} needs review', comment: 'New comment on an approval ({code})', escalated: 'Approval waiting too long ({code})' } },
  approvals: { type: { wo_review: 'Work order completion review', major_expense: 'Major maintenance expense review', incident_review: 'Incident review' }, history: 'History', escalated: 'Escalated', comment: 'Comment', commentSent: 'Comment added.', reviewOf: 'Reviewing', amount: 'Amount', rules: 'Approval rules', rulesSub: 'Reviews never block the work: they record a decision about work that is done.',
    ruleWo: 'Review every completed work order', ruleExpense: 'Review work orders costing at least', ruleIncident: 'Review major and critical incidents', ruleEsc: 'Escalate after (days)', rulesSaved: 'Rules saved.', requestReview: 'Request review', hist: { requested: 'Requested', approved: 'Approved', rejected: 'Rejected', comment: 'Comment', escalated: 'Escalated' } },
};
