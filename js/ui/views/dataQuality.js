import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { SEVERITIES, ISSUE_STATUSES, suggestionOf } from '../../domain/dataQuality.js';

// V4.16 Owner data-quality dashboard: findings, severity, affected records, suggested corrections, resolution status, scan history.
export const title = (app) => app.t('dq.title');
const SEV = { critical: 'danger', major: 'warn', minor: 'neutral' };
const ST = { open: 'warn', acknowledged: 'info', ignored: 'neutral', resolved: 'ok' };

export function ruleText(app, i) {
  const { t } = app;
  const key = i.rule.startsWith('int_') ? 'dq.rule.int' : `dq.rule.${i.rule}`;
  return t(key, { ...i.params, rule: i.rule.replace(/^int_/, '') });
}

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const sev = SEVERITIES.includes(q.sev) ? q.sev : '', st = ISSUE_STATUSES.includes(q.status) ? q.status : 'open';
  const all = repo.all('dqIssues');
  const rows = all.filter((i) => (!sev || i.severity === sev) && (!st || i.status === st)).sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.lastSeen.localeCompare(a.lastSeen));
  const runs = repo.all('dqRuns').sort((a, b) => b.at.localeCompare(a.at));
  const open = (s) => all.filter((i) => i.severity === s && i.status === 'open').length;
  const last = runs[0];
  const sel = (id, k, label, cur, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="${id}" data-change="dqFilter" data-key="${k}"><option value="">${label}</option>${opts.map(([v, l]) => html`<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const tiles = html`<div class="kpi-grid">${kpiTile({ label: t('dq.sev.critical'), value: i18n.num(open('critical')), icon: 'circle-x', tone: open('critical') ? 'danger' : 'ok' })}${kpiTile({ label: t('dq.sev.major'), value: i18n.num(open('major')), icon: 'alert-triangle', tone: open('major') ? 'warn' : undefined })}${kpiTile({ label: t('dq.sev.minor'), value: i18n.num(open('minor')), icon: 'info' })}${kpiTile({ label: t('dq.status.resolved'), value: i18n.num(all.filter((i) => i.status === 'resolved').length), icon: 'circle-check', tone: 'ok' })}${kpiTile({ label: t('dq.lastRun'), value: last ? i18n.date(last.at) : t('sys.never'), icon: 'clock' })}</div>`;
  const table = card({ title: t('dq.findings', { n: rows.length }), icon: 'shield-check', flush: true, actions: html`<button class="btn btn-primary" type="button" data-action="dqScan">${icon('check', 16)}${t('dq.run')}</button>`,
    body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inc.severity')}</th><th>${t('dq.problem')}</th><th>${t('dq.affected')}</th><th>${t('dq.suggestion')}</th><th>${t('kb.statusCol')}</th><th></th></tr></thead><tbody>${rows.slice(0, 300).map((i) => html`<tr data-issue="${i.id}" data-rule="${i.rule}"><td>${pill(t(`dq.sev.${i.severity}`), SEV[i.severity])}</td><td>${ruleText(app, i)}</td><td>${i.link ? html`<a class="mono" href="${i.link}">${i.collection}</a>` : html`<span class="mono small">${i.collection}/${String(i.recordId || '').slice(-8)}</span>`}</td><td>${t(`dq.fix.${suggestionOf(i.rule)}`)}</td><td>${pill(t(`dq.status.${i.status}`), ST[i.status])}${i.note ? html`<div class="muted small">${i.note}</div>` : ''}</td>
      <td class="nowrap">${i.status === 'open' ? html`<button class="btn btn-sm" type="button" data-action="dqSet" data-id="${i.id}" data-status="acknowledged">${t('dq.ack')}</button> <button class="btn btn-sm btn-ghost" type="button" data-action="dqSet" data-id="${i.id}" data-status="ignored">${t('dq.ignore')}</button>` : i.status !== 'resolved' ? html`<button class="btn btn-sm" type="button" data-action="dqSet" data-id="${i.id}" data-status="open">${t('dq.reopen')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${all.length ? t('common.noResults') : t('dq.neverRun')}</p>` });
  const hist = card({ title: t('dq.history'), icon: 'history', flush: true, body: runs.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('cond.at')}</th><th class="num">${t('dq.found')}</th><th class="num">${t('dq.sev.critical')}</th><th class="num">${t('dq.sev.major')}</th><th class="num">${t('dq.sev.minor')}</th><th class="num">${t('dq.new')}</th><th class="num">${t('dq.fixed')}</th></tr></thead><tbody>${runs.slice(0, 20).map((r) => html`<tr data-run="${r.id}"><td class="nowrap">${i18n.dateTime(r.at)}</td><td class="num">${r.total}</td><td class="num">${r.critical}</td><td class="num">${r.major}</td><td class="num">${r.minor}</td><td class="num">${r.new}</td><td class="num">${r.autoResolved}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('dq.neverRun')}</p>` });
  return html`<div class="page-head"><div><h1>${t('dq.title')}</h1><div class="sub">${t('dq.sub')}</div></div></div>${tiles}<div class="toolbar">${sel('dq-sev', 'sev', t('inc.severity'), sev, SEVERITIES.map((s) => [s, t(`dq.sev.${s}`)]))}${sel('dq-st', 'status', t('kb.statusCol'), st, ISSUE_STATUSES.map((s) => [s, t(`dq.status.${s}`)]))}</div>${table}${hist}<p class="muted small">${icon('info', 14)} ${t('dq.note')}</p>`;
}

export const actions = {
  dqFilter(app, el) { const q = new URLSearchParams((location.hash.split('?')[1]) || ''); if (el.value) q.set(el.dataset.key, el.value); else q.delete(el.dataset.key); if (el.dataset.key === 'status' && !el.value) q.set('status', ''); location.hash = `#/data-quality?${q.toString()}`; },
  dqScan(app) { const r = app.run('dq.scan', {}); if (r.ok) app.toast(app.t('dq.scanned', { n: r.result.total })); },
  async dqSet(app, el) {
    const ignore = el.dataset.status === 'ignored';
    const v = ignore ? await app.form({ title: app.t('dq.ignore'), submitLabel: app.t('dq.ignore'), fields: [{ name: 'note', label: app.t('common.reason'), required: true }] }) : { note: '' };
    if (v) app.run('dq.setStatus', { issueId: el.dataset.id, status: el.dataset.status, note: v.note });
  },
};
