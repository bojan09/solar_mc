// V3.13 support requests, article feedback and announcements. Internal and lightweight: requests go to the Owner.
export const SUPPORT_CATEGORIES = ['question', 'problem', 'suggestion', 'access'];
export const SUPPORT_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
export const MAX_OPEN_PER_USER = 20;
export const NEWS_KINDS = ['announcement', 'release'];

export const isOwnerSupport = (user) => user?.role === 'admin';
export const canSeeRequest = (user, req, manage) => !!user && !!req && (manage || req.userId === user.id);
export const supportNumber = (repo) => `SUP-${String(1 + Math.max(0, ...repo.all('supportRequests').map((r) => Number(String(r.number).replace(/\D/g, '')) || 0))).padStart(6, '0')}`;
export const openCount = (repo, userId) => repo.where('supportRequests', (r) => r.userId === userId && r.status !== 'closed').length;
export const requestsFor = (repo, user, manage) => repo.where('supportRequests', (r) => canSeeRequest(user, r, manage)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number.localeCompare(a.number));
// A request needs the Owner when it is open or the requester wrote last.
export const awaitingOwner = (r) => r.status === 'open' || (r.status === 'in_progress' && r.lastBy === 'requester');

// Feedback
export const feedbackId = (userId, articleId) => `fb_${userId}_${articleId}`;
export function feedbackSummary(repo, articleId) {
  const fb = repo.where('kbFeedback', (f) => f.articleId === articleId);
  const yes = fb.filter((f) => f.helpful).length;
  return { total: fb.length, helpful: yes, notHelpful: fb.length - yes, withComment: fb.filter((f) => f.comment).length };
}

// Announcements
export const readId = (userId, annId) => `ann_${userId}_${annId}`;
export const newsFor = (repo, user, manage, today) => repo.all('announcements')
  .filter((a) => a.status === 'published' && (!a.expiresAt || a.expiresAt >= today) && (manage || a.audience.includes(user.role) || user.role === 'admin'))
  .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.publishedAt.localeCompare(a.publishedAt));
export const unreadNews = (repo, user, today) => newsFor(repo, user, false, today).filter((a) => !repo.get('announcementReads', readId(user.id, a.id)));
