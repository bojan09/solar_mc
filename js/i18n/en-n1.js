export default {
  err: { message_required: 'Write a message.', request_closed: 'This request is closed.', too_many_open: 'You have too many open requests.' },
  audit: { support: { create: 'Support request {number} created', reply: 'Reply on support request {number}', status: 'Support request {number}: {status}', feedback: 'Article feedback: helpful {helpful}' }, news: { publish: 'Announcement published: {title}', withdraw: 'Announcement withdrawn: {title}', read: 'Announcement read' } },
  notify: { supportNew: 'New support request {number} from {name}', supportReply: 'Reply on support request {number} from {name}', supportStatus: 'Support request {number} is now {status}', newsPublished: 'New {kind}: {title}' },
  nav: { news: 'What’s new', support: 'Support' },
  sup: {
    title: 'Support', sub: 'Ask the Owner a question or send a suggestion. Answers appear here.', subOwner: 'Requests from employees. Answer in the thread and set the status.', new: 'New request', newSub: 'Describe what you need. The Owner is notified.',
    number: 'No.', subject: 'Subject', message: 'Message', messageHelp: 'What were you doing, what did you expect and what happened?', category: 'Type', send: 'Send', cancel: 'Cancel', none: 'No requests yet.', waiting: 'Waiting for the Owner',
    cat: { question: 'Question', problem: 'Problem', suggestion: 'Suggestion', access: 'Access or permission' },
    status: { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' }, set: { open: 'Reopen', in_progress: 'Mark in progress', resolved: 'Mark resolved', closed: 'Close request' },
    thread: 'Conversation', reply: 'Reply', fromOwner: 'Owner', fromRequester: 'Requester', closedNote: 'This request is closed.', sentToast: 'Request {number} sent.', replyToast: 'Reply sent.',
    contextNote: 'Related to:', aboutArticle: 'About the article', tryFirst: 'Before you send', tryFirstBody: 'Many answers are already in', 
  },
  news: {
    title: 'What’s new', sub: 'Release notes and announcements for your role.', manage: 'Publish', manageSub: 'Publish release notes and announcements. People are notified.', none: 'Nothing to show.', new: 'New', kind: { release: 'Release notes', announcement: 'Announcement' },
    publish: 'Publish', publishedToast: 'Published.', all: 'All announcements', withdraw: 'Withdraw', withdrawn: 'Withdrawn', version: 'Version', versionHelp: 'Required for release notes, e.g. 3.1.0', expires: 'Hide after', pin: 'Pin to the top',
  },
  kb: {
    fb: { col: 'Helpful', title: 'Was this article helpful?', yes: 'Yes', no: 'No', ask: 'Ask the Owner', thanks: 'Thank you for your feedback.', summary: '{yes} helpful, {no} not helpful', noTitle: 'What was missing?', what: 'What was unclear or missing?', optional: 'Optional. The Owner reads this to improve the article.', send: 'Send', title2: 'Reader feedback', none: 'No feedback yet.' },
  },
};
