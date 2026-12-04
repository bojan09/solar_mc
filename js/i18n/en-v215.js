export default {
  err: { invalid_category: 'Unknown notification category.', invalid_value: 'Invalid value.', mandatory_category: 'These notifications cannot be turned off.' },
  audit: { notif: { ruleOn: '{role} now receives {category} notifications', ruleOff: '{role} no longer receives {category} notifications' } },
  notify: {
    faultReported: 'Fault {number} reported on {code}', woStatus: '{number}: {status}', warrantyExpiring: 'Warranty of {serial} ends in {days} days',
  },
  notif: {
    title: 'Notifications', unknown: 'Notification', bellUnread: 'Notifications, {n} unread', unread: 'unread', empty: 'No notifications yet.', noneUnread: 'No unread notifications.',
    markAll: 'Mark all read', viewAll: 'View all notifications', unreadCount: '{n} unread', allRead: 'All caught up', showMore: 'Show more',
    tab: { all: 'All', unread: 'Unread' }, category: 'Category', allCategories: 'All categories',
    prefs: 'My notifications', prefsHelp: 'Choose what you want to be told about. Work assigned to you is always delivered.', always: 'Always on',
    approvalNote: 'Approval requests are always delivered to approvers.', prefSaved: 'Notification preference saved',
    rules: 'Who receives what', rulesHelp: 'Roles that receive each category. Administrators always receive everything. People can still mute optional categories.',
    cat: { assignments: 'Assignments', faults: 'Faults', woStatus: 'Work order status', maintenance: 'Maintenance', inventory: 'Inventory', warranty: 'Warranty', inspections: 'Inspections', approvals: 'Approvals', system: 'System' },
    catHelp: {
      assignments: 'Work orders and inspections assigned to you.', faults: 'New and critical fault reports.', woStatus: 'New, started, paused, completed and closed work orders.',
      maintenance: 'Planned maintenance due and overdue.', inventory: 'Low stock and parts arrived.', warranty: 'Equipment warranty about to end.',
      inspections: 'Submitted and reviewed inspections.', approvals: 'Equipment approval requests and decisions.',
    },
  },
};
