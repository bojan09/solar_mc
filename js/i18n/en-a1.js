export default {
  nav: { academy: 'Academy' },
  err: { not_exercise: 'This lesson is not an exercise.', not_manual: 'This lesson completes by itself (tour, exercise or assessment).', content_unavailable: 'The lesson content is not available to you right now.', already_recommended: 'This path is already recommended for that person’s role.', already_assigned: 'This path is already assigned to that person.' },
  audit: { academy: { exercisePassed: 'Exercise passed: {lesson}', exerciseTried: 'Exercise attempt: {lesson}', complete: 'Lesson completed: {lesson}', reopen: 'Lesson reopened: {lesson}', assign: 'Path {path} assigned to {user}', unassign: 'Path {path} unassigned from {user}', lessonSave: 'Lesson settings saved: {lesson}' } },
  train: { mode: 'TRAINING MODE', notReal: 'Practice data only. Nothing you do here is real or saved.', exit: 'Exit training', exitNoSave: 'Exit without finishing', panel: 'Training exercise', toggle: 'Show or hide the task', open: 'Open', checks: 'Checks', finish: 'Finish exercise', preparing: 'Preparing the practice data…', passedToast: 'Exercise passed. Your progress is saved.',
    safe: 'You practise on a separate copy of practice data. Real equipment, work orders and users are not touched, and everything is discarded when you leave.', whatYouDo: 'What you will do', start: 'Start exercise', again: 'Try again', attempts: 'Your attempts', passed: 'Passed', notPassed: 'Not finished', completesOnPass: 'Completes when you pass the exercise.' },
  acad: {
    title: 'Training Academy', mine: 'My learning', manage: 'Manage', sub: 'Learning paths for your role: {role}. Short lessons with a time estimate; your progress is saved.', manageSub: 'Assign learning paths and adjust lessons. Progress shown is learning only.',
    via: { role: 'Recommended', assigned: 'Assigned to you', owner: 'Owner preview' }, progress: '{done} of {total} lessons', minLeft: '{time} left', totalTime: 'Total time: {time}', due: 'due {date}',
    start: 'Start', continue: 'Continue', review: 'Review', openPath: 'Open path', none: 'No learning paths are available for your role yet.',
    state: { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed', empty: 'Empty' },
    locked: 'Complete first: {modules}', min: 'min', done: 'Done', doneOn: 'done {date}', kind: { read: 'Reading', tour: 'Guided tour', exercise: 'Practice', quiz: 'Assessment' },
    goal: 'Goal', markDone: 'Mark as done', markNotDone: 'Mark as not done', doneToast: 'Lesson done.', prev: 'Previous', next: 'Next', finish: 'Back to the path', tourHelp: 'Start the tour, follow all steps and press Finish. The lesson is completed for you.', tourDone: 'Completes when you finish the tour.',
    err: { locked: 'This lesson is locked until the modules before it are complete.', content_unavailable: 'The content of this lesson is not available to you.' },
    assignTitle: 'Assign a path', person: 'Person', path: 'Path', dueDate: 'Due date', assign: 'Assign', assignHelp: 'The path for a person’s role is recommended automatically; assign extra paths here.', assignedToast: 'Path assigned.', assignments: 'Assignments', progressCol: 'Progress', assignedOn: 'Assigned', noAssignments: 'Nothing assigned yet.', unassign: 'Remove',
    lessons: 'Lessons', module: 'Module', lesson: 'Lesson', type: 'Type', active: 'In path', hidden: 'Hidden', minutes: 'Minutes', inPath: 'In the path',
  },
};
