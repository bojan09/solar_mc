import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { notFound, userName } from './common.js';
import { checksList } from './backups.js';
import { verificationOf, fileStateOf, bkChain } from '../../domain/backups.js';
import { humanSize } from '../exportFile.js';

export const title = (app, { id }) => app.repo.get('backups', id)?.number || app.t('notfound.title');
export const actions = {};

export function render(app, { id }) {
  const { t, repo, i18n } = app;
  const b = repo.get('backups', id);
  if (!b) return notFound(app);
  const v = verificationOf(repo, b);
  const later = bkChain(repo).filter((r) => r.type === 'verify' && r.ref === b.id).reverse();
  const ref = b.ref && repo.get('backups', b.ref);
  const pre = b.preRestoreId && repo.get('backups', b.preRestoreId);
  const dash = (x) => (x === null || x === undefined || x === '' ? '—' : x);
  const info = html`<dl class="dl"><dt>${t('bak.number')}</dt><dd class="mono">${b.number}</dd><dt>${t('common.type')}</dt><dd>${t(`bak.type.${b.type}`)}</dd><dt>${t('common.status')}</dt><dd>${pill(t(`bak.state.${b.type === 'restore' ? 'restored' : v.state}`), b.type === 'restore' ? 'info' : v.state === 'verified' ? 'ok' : v.state === 'findings' ? 'warn' : 'danger')}</dd>
    <dt>${t('common.date')}</dt><dd>${i18n.dateTime(b.at)}</dd><dt>${t('common.user')}</dt><dd>${b.userName || userName(app, b.userId)} · ${t(`role.${b.role}`)}</dd><dt>${t('bak.fileName')}</dt><dd class="mono small">${dash(b.fileName)}</dd>
    <dt>${t('bak.size')}</dt><dd>${b.fileBytes ? humanSize(b.fileBytes) : '—'}</dd><dt>${t('bak.protection')}</dt><dd>${b.encrypted ? t('bak.encrypted') : t('bak.plain')}</dd><dt>${t('bak.copy')}</dt><dd>${b.type === 'backup' ? t(`bak.file.${fileStateOf(repo, b)}`) : '—'}</dd>
    ${b.manifest ? html`<dt>${t('bak.records')}</dt><dd>${i18n.num(b.manifest.totalRecords)}</dd><dt>${t('bak.schema')}</dt><dd>${dash(b.manifest.schemaVersion)}</dd>` : ''}
    ${b.type === 'restore' ? html`<dt>${t('bak.change')}</dt><dd>${t('bak.changeLine', { added: i18n.num(b.counts.added), changed: i18n.num(b.counts.changed), removed: i18n.num(b.counts.removed) })}</dd>
      <dt>${t('bak.source')}</dt><dd>${ref ? html`<a class="mono" href="#/backups/${ref.id}">${ref.number}</a>` : dash(b.fileName)}</dd><dt>${t('bak.safety')}</dt><dd>${pre ? html`<a class="mono" href="#/backups/${pre.id}">${pre.number}</a>` : '—'}</dd>` : ''}
    ${b.note ? html`<dt>${t('common.notes')}</dt><dd>${b.note}</dd>` : ''}
    <dt>${t('hist.hash')}</dt><dd class="mono small break">${b.hash}</dd><dt>${t('hist.prevHash')}</dt><dd class="mono small break">${b.prevHash}</dd></dl>`;
  const checks = b.verification ? card({ title: t('bak.checks'), icon: 'shield-check', body: html`${checksList(app, v.checks)}<p class="muted small">${t('bak.checksAt', { date: i18n.dateTime(v.at), by: v.by || '' })}</p>` }) : '';
  const hist = later.length ? card({ title: t('bak.laterChecks'), icon: 'history', flush: true, body: html`<div class="table-wrap"><table class="dt"><tbody>${later.map((r) => html`<tr><td class="mono"><a href="#/backups/${r.id}">${r.number}</a></td><td>${i18n.dateTime(r.at)}</td><td>${r.userName}</td><td>${pill(t(`bak.state.${r.verification?.ok ? 'verified' : r.verification?.restorable ? 'findings' : 'failed'}`), r.verification?.ok ? 'ok' : 'danger')}</td></tr>`)}</tbody></table></div>` }) : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/backups">${t('bak.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${b.number}</span></nav>
    <div class="page-head"><div><h1 class="mono">${b.number}</h1><div class="sub">${t(`bak.type.${b.type}`)} · ${i18n.dateTime(b.at)}</div></div></div>
    <div class="grid-2">${card({ title: t('common.details'), icon: 'file-text', body: info })}<div>${checks}${hist}</div></div>`;
}
