import { detect, fingerprint, ISSUE_STATUSES } from '../dataQuality.js';

// Owner (configure). A scan records what it found and what disappeared; it never edits operational data.
export const scan = {
  cap: 'configure',
  validate() { return null; },
  apply(ctx) {
    const found = detect(ctx.repo, ctx.today);
    const writes = [];
    const keys = new Set();
    const counts = { open: 0, new: 0, autoResolved: 0 };
    for (const x of found) {
      const id = fingerprint(x.rule, x.collection, x.id); keys.add(id);
      const cur = ctx.repo.get('dqIssues', id);
      if (!cur) { writes.push({ collection: 'dqIssues', record: { ...x, id, recordId: x.id, orgId: ctx.actor.orgId, status: 'open', firstSeen: ctx.now, lastSeen: ctx.now, note: '', history: [{ at: ctx.now, by: ctx.actor.id, action: 'found' }] } }); counts.new += 1; }
      else {
        const reopened = cur.status === 'resolved';
        writes.push({ collection: 'dqIssues', record: { ...cur, severity: x.severity, link: x.link, params: x.params, lastSeen: ctx.now, status: reopened ? 'open' : cur.status, history: reopened ? [...cur.history, { at: ctx.now, by: ctx.actor.id, action: 'reopened' }] : cur.history } });
      }
      if ((cur?.status || 'open') === 'open' || cur?.status === 'resolved') counts.open += 1;
    }
    for (const cur of ctx.repo.all('dqIssues')) if (!keys.has(cur.id) && cur.status !== 'resolved') { writes.push({ collection: 'dqIssues', record: { ...cur, status: 'resolved', resolvedAt: ctx.now, history: [...cur.history, { at: ctx.now, by: 'system', action: 'resolved_in_data' }] } }); counts.autoResolved += 1; }
    const sev = (s) => found.filter((x) => x.severity === s).length;
    const run = { id: ctx.newId('dqr'), orgId: ctx.actor.orgId, at: ctx.now, by: ctx.actor.id, total: found.length, critical: sev('critical'), major: sev('major'), minor: sev('minor'), new: counts.new, autoResolved: counts.autoResolved };
    writes.push({ collection: 'dqRuns', record: run });
    return { writes, entityType: 'org', entityId: ctx.org.id, siteId: null, positionId: null, summary: { key: 'audit.dq.scan', params: { total: found.length, critical: run.critical } }, result: run };
  },
};
export const setStatus = {
  cap: 'configure',
  validate(ctx, { issueId, status, note } = {}) {
    const i = ctx.repo.get('dqIssues', issueId);
    if (!i) return 'not_found';
    if (!ISSUE_STATUSES.includes(status) || status === 'resolved') return 'invalid_field';
    return status === 'ignored' && String(note || '').trim().length < 3 ? 'reason_required' : null;
  },
  apply(ctx, { issueId, status, note }) {
    const i = ctx.repo.get('dqIssues', issueId);
    return { writes: [{ collection: 'dqIssues', record: { ...i, status, note: String(note || '').trim().slice(0, 300), history: [...i.history, { at: ctx.now, by: ctx.actor.id, action: status, note: String(note || '').trim() }] } }], entityType: 'org', entityId: ctx.org.id, siteId: null, positionId: null, summary: { key: 'audit.dq.status', params: { rule: i.rule, status } } };
  },
};
