export default {
  nav: { group: { field: 'My field work' }, myWork: 'My work', report: 'Report fault' },
  err: { timer_running: 'You already have a timer running on another work order.', no_timer: 'No timer is running on this work order.' },
  audit: {
    wo: { timerStart: '{number}: timer started', timerSaved: '{number}: {hours} h logged by timer ({name})', timerDiscarded: '{number}: timer stopped without logging' },
    role: { fieldOn: '{role}: field mode on', fieldOff: '{role}: field mode off' },
  },
  wb: {
    hello: 'Hello, {name}', openN: '{n} open item(s)', scan: 'Scan equipment', continue: 'Continue', logTime: 'Log time', usePart: 'Use part',
    startTimer: 'Start timer', stopTimer: 'Stop timer', since: 'since {time}', saveHours: 'Save hours', timerStarted: 'Timer started',
    stopHelp: 'Timer running since {since}. Adjust the hours if needed; they are saved as labour on this work order.',
    hoursSaved: '{hours} h logged', otherRunning: 'Stop the timer on {number} first.', stopFirst: 'Stop the timer before completing.',
    logged: '{hours} h logged', tasksDone: '{n}/{total} tasks', answered: '{n}/{total} answered', planned: 'Planned — work not issued yet',
    groups: { inProgress: 'In progress', overdue: 'Overdue', today: 'Today', week: 'Next 7 days', waiting: 'Waiting', later: 'Later' },
    nothing: 'Nothing assigned to you right now.', later: '{n} more later — see all my work orders',
    nextStep: 'Next step', docsN: '{n} docs', unitHistory: 'Earlier work on this unit', noHistory: 'No earlier work orders.', unitDocs: 'Unit documents ({n})',
    openedYourWo: 'Opened your work order {number}',
    fieldMode: 'Field mode', fieldModeRow: 'Simplified menu, My work as home', fieldModeHelp: 'For staff who work on site from a phone.',
  },
};
