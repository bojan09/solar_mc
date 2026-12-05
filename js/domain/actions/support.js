import { SUPPORT_CATEGORIES, SUPPORT_STATUSES, MAX_OPEN_PER_USER, NEWS_KINDS, supportNumber, openCount, canSeeRequest, feedbackId, readId, newsFor } from '../support.js';
import { canRead } from '../knowledge.js';
import { check, rules } from '../../core/validate.js';
import { validAudience, normAudience } from '../knowledge.js';

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const audit = (type, id, key, params = {}) => ({ entityType: type, entityId: id, siteId: null, positionId: null, summary: { key, params } });
const owners = (repo) => repo.where('users', (u) => u.active && u.role === 'admin');
const REQ = (ctx, id) => ctx.repo.get('supportRequests', id);
const ctxOk = (c) => c == null || (typeof c === 'object' && (c.route == null || /^#?\/[A-Za-z0-9/_\-:?=&.%]{0,150}$/.test(String(c.route))));

// ---- support requests ----
export const create = {
  cap: 'view',
  validate(ctx, { category, subject, message, context } = {}) {
    if (!SUPPORT_CATEGORIES.includes(category)) return 'invalid_field';
    if (str(subject, 200).length < 3) return 'title_required';
    if (str(message, 5000).length < 5) return 'message_required';
    if (!ctxOk(context)) return 'invalid_field';
    if (context?.articleId && !ctx.repo.get('kbArticles', context.articleId)) return 'not_found';
    return openCount(ctx.repo, ctx.actor.id) >= MAX_OPEN_PER_USER ? 'too_many_open' : null;
  },
  apply(ctx, { category, subject, message, context }) {
    const id = ctx.newId('sup');
    const req = { id, orgId: ctx.actor.orgId, number: supportNumber(ctx.repo), userId: ctx.actor.id, userName: ctx.actor.name, role: ctx.actor.role, category, subject: str(subject, 120), status: 'open', context: { route: context?.route ? String(context.route).replace(/^#/, '') : null, articleId: context?.articleId || null }, lastBy: 'requester', messages: [{ id: ctx.newId('msg'), authorId: ctx.actor.id, authorName: ctx.actor.name, by: 'requester', at: ctx.now, text: str(message, 4000) }], createdAt: ctx.now, updatedAt: ctx.now, resolvedAt: null };
    return { writes: [{ collection: 'supportRequests', record: req }], ...audit('support', id, 'audit.support.create', { number: req.number }),
      notify: owners(ctx.repo).map((u) => ({ userId: u.id, event: 'support.new', title: { key: 'notify.supportNew', params: { number: req.number, name: ctx.actor.name } }, link: `#/support/${id}` })), result: { id, number: req.number } };
  },
};

export const reply = {
  cap: 'view',
  validate(ctx, { requestId, text } = {}) {
    const r = REQ(ctx, requestId);
    if (!r || !canSeeRequest(ctx.actor, r, ctx.can('manageKnowledge'))) return 'not_found';
    if (r.status === 'closed') return 'request_closed';
    return str(text, 4000).length < 2 ? 'message_required' : null;
  },
  apply(ctx, { requestId, text }) {
    const r = REQ(ctx, requestId);
    const by = ctx.actor.id === r.userId ? 'requester' : 'owner';
    // The Owner answering moves an open request on; the requester answering a resolved one reopens it.
    const status = by === 'owner' ? (r.status === 'open' ? 'in_progress' : r.status) : r.status === 'resolved' ? 'open' : r.status;
    const rec = { ...r, status, lastBy: by, resolvedAt: status === 'resolved' ? r.resolvedAt : null, updatedAt: ctx.now, messages: [...r.messages, { id: ctx.newId('msg'), authorId: ctx.actor.id, authorName: ctx.actor.name, by, at: ctx.now, text: str(text, 4000) }] };
    const to = by === 'owner' ? [r.userId] : owners(ctx.repo).map((u) => u.id);
    return { writes: [{ collection: 'supportRequests', record: rec }], ...audit('support', r.id, 'audit.support.reply', { number: r.number }),
      notify: to.map((userId) => ({ userId, event: 'support.reply', title: { key: 'notify.supportReply', params: { number: r.number, name: ctx.actor.name } }, link: `#/support/${r.id}` })), result: { status } };
  },
};

export const setStatus = {
  cap: 'view',
  validate(ctx, { requestId, status } = {}) {
    const r = REQ(ctx, requestId);
    if (!r || !canSeeRequest(ctx.actor, r, ctx.can('manageKnowledge'))) return 'not_found';
    if (!SUPPORT_STATUSES.includes(status)) return 'invalid_field';
    if (status === r.status) return 'no_change';
    // The requester may only close their own request; everything else is the Owner's.
    if (!ctx.can('manageKnowledge') && status !== 'closed') return 'forbidden';
    return null;
  },
  apply(ctx, { requestId, status }) {
    const r = REQ(ctx, requestId);
    const rec = { ...r, status, updatedAt: ctx.now, resolvedAt: status === 'resolved' || status === 'closed' ? r.resolvedAt || ctx.now : null };
    return { writes: [{ collection: 'supportRequests', record: rec }], ...audit('support', r.id, 'audit.support.status', { number: r.number, status }), after: { status },
      notify: ctx.actor.id === r.userId ? [] : [{ userId: r.userId, event: 'support.reply', title: { key: 'notify.supportStatus', params: { number: r.number, status } }, link: `#/support/${r.id}` }] };
  },
};

// ---- article feedback ----
export const feedback = {
  cap: 'view',
  validate(ctx, { articleId, helpful, comment } = {}) {
    const a = ctx.repo.get('kbArticles', articleId);
    if (!a || !canRead(ctx.actor, a, false)) return 'not_found';
    if (typeof helpful !== 'boolean') return 'invalid_field';
    if (comment != null && typeof comment !== 'string') return 'invalid_field';
    return null;
  },
  apply(ctx, { articleId, helpful, comment }) {
    const a = ctx.repo.get('kbArticles', articleId);
    const id = feedbackId(ctx.actor.id, articleId);
    const rec = { id, orgId: ctx.actor.orgId, userId: ctx.actor.id, userName: ctx.actor.name, articleId, articleRev: a.publishedRev, helpful, comment: str(comment, 500), at: ctx.now };
    return { writes: [{ collection: 'kbFeedback', record: rec }], ...audit('article', articleId, 'audit.support.feedback', { helpful: helpful ? 'yes' : 'no' }), result: { id } };
  },
};

// ---- announcements and release notes ----
const textOk = (o, max) => o && typeof o === 'object' && str(o.mk, max).length >= 2 && str(o.en, max).length >= 2;
export const newsPublish = {
  cap: 'manageKnowledge',
  validate(ctx, { kind, version, title, body, audience, pinned, expiresAt } = {}) {
    if (!NEWS_KINDS.includes(kind)) return 'invalid_kind';
    if (!textOk(title, 140) || !textOk(body, 6000)) return 'title_required';
    if (!validAudience(audience)) return 'invalid_role';
    if (version != null && !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(String(version))) return 'invalid_field';
    if (kind === 'release' && !version) return 'invalid_field';
    if (pinned != null && typeof pinned !== 'boolean') return 'invalid_field';
    if (expiresAt && (check(expiresAt, [rules.date()]) || expiresAt < ctx.today)) return 'invalid_date';
    return null;
  },
  apply(ctx, { kind, version, title, body, audience, pinned = false, expiresAt }) {
    const id = ctx.newId('ann');
    const rec = { id, orgId: ctx.actor.orgId, kind, version: version || null, title: { mk: str(title.mk, 140), en: str(title.en, 140) }, body: { mk: str(body.mk, 6000), en: str(body.en, 6000) }, audience: normAudience(audience), pinned, status: 'published', publishedAt: ctx.now, expiresAt: expiresAt || null, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now };
    const to = ctx.repo.where('users', (u) => u.active && (rec.audience.includes(u.role) || u.role === 'admin'));
    return { writes: [{ collection: 'announcements', record: rec }], ...audit('announcement', id, 'audit.news.publish', { title: rec.title.en }),
      notify: to.map((u) => ({ userId: u.id, event: 'news.published', title: { key: 'notify.newsPublished', params: { kind, title: rec.title.en } }, link: '#/news' })), result: { id } };
  },
};

export const newsWithdraw = {
  cap: 'manageKnowledge',
  validate(ctx, { announcementId } = {}) {
    const a = ctx.repo.get('announcements', announcementId);
    if (!a) return 'not_found';
    return a.status === 'withdrawn' ? 'no_change' : null;
  },
  apply(ctx, { announcementId }) {
    const a = ctx.repo.get('announcements', announcementId);
    return { writes: [{ collection: 'announcements', record: { ...a, status: 'withdrawn', updatedAt: ctx.now } }], ...audit('announcement', a.id, 'audit.news.withdraw', { title: a.title.en }) };
  },
};

// Self-service read marker; only for something the person is allowed to see.
export const newsRead = {
  cap: 'view',
  validate(ctx, { announcementId } = {}) {
    return newsFor(ctx.repo, ctx.actor, false, ctx.today).some((a) => a.id === announcementId) ? null : 'not_found';
  },
  apply(ctx, { announcementId }) {
    const id = readId(ctx.actor.id, announcementId);
    if (ctx.repo.get('announcementReads', id)) return { noop: true };
    return { writes: [{ collection: 'announcementReads', record: { id, orgId: ctx.actor.orgId, userId: ctx.actor.id, announcementId, at: ctx.now } }], silent: true, entityType: 'announcement', entityId: announcementId, siteId: null, positionId: null, summary: { key: 'audit.news.read', params: {} } };
  },
};
