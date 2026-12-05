import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { summarize, stats, backupAge } from '../../domain/monitoring.js';
import { checkIntegrity, critical } from '../../domain/integrity.js';
import { COLLECTIONS, DB_VERSION } from '../../store/collections.js';
import { schemaVersion } from '../../store/migrations.js';

// V4.11 / V4.12 / V4.20 system status for the Owner: connectivity, offline readiness, storage, data, local monitoring events.
export const title = (app) => app.t('sys.title');
const KIND_TONE = { error: 'danger', auth_fail: 'warn', action_error: 'danger', slow: 'neutral', integrity: 'warn', storage: 'warn' };

export function render(app) {
  const { t, repo, i18n } = app;
  const today = app.clock.todayIso();
  const events = repo.all('monitoringEvents').sort((a, b) => b.at.localeCompare(a.at));
  const sum = summarize([...events], app.clock.nowIso());
  const d = stats(app.metrics.dispatch), r = stats(app.metrics.render);
  const bk = backupAge(repo, today);
  const online = navigator.onLine;
  const counts = COLLECTIONS.map((c) => [c, repo.count(c)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const tiles = html`<div class="kpi-grid">${kpiTile({ label: t('sys.connection'), value: online ? t('sys.online') : t('sys.offline'), icon: online ? 'circle-check' : 'circle-x', tone: online ? 'ok' : 'warn' })}${kpiTile({ label: t('sys.errors24'), value: i18n.num(sum.by.error + sum.by.action_error), icon: 'alert-triangle', tone: sum.by.error + sum.by.action_error ? 'danger' : undefined })}${kpiTile({ label: t('sys.authFails24'), value: i18n.num(sum.by.auth_fail), icon: 'shield-check', tone: sum.by.auth_fail > 4 ? 'warn' : undefined })}
    ${kpiTile({ label: t('sys.actionMs'), value: d.n ? `${d.avg} / ${d.p95} ms` : '—', icon: 'activity', sub: t('sys.avgP95', { n: d.n }) })}${kpiTile({ label: t('sys.renderMs'), value: r.n ? `${r.avg} / ${r.p95} ms` : '—', icon: 'layout-dashboard', sub: t('sys.avgP95', { n: r.n }) })}${kpiTile({ label: t('sys.lastBackup'), value: bk.last ? t('sys.daysAgo', { n: bk.days }) : t('sys.never'), icon: 'shield-check', tone: bk.days === null || bk.days > 7 ? 'warn' : 'ok', href: '#/backups' })}</div>`;
  const offline = card({ title: t('sys.offlineTitle'), icon: 'globe', body: html`<dl class="dl"><dt>${t('sys.shell')}</dt><dd id="sys-sw">${t('sys.checking')}</dd><dt>${t('sys.storage')}</dt><dd id="sys-storage">${t('sys.checking')}</dd><dt>${t('sys.persist')}</dt><dd id="sys-persist">${t('sys.checking')}</dd></dl>
    <div class="btn-row"><button class="btn" type="button" data-action="sysPersist">${t('sys.askPersist')}</button></div><p class="muted small">${t('sys.offlineHelp')}</p>` });
  const sync = card({ title: t('sys.syncTitle'), icon: 'arrow-right-left', body: html`<p>${pill(t('readiness.s.blocked'), 'danger')} ${t('sys.syncBody')}</p><p class="muted small">${t('sys.syncHelp')} <a href="#/readiness">${t('readiness.title')}</a></p>` });
  const data = card({ title: t('sys.dataTitle'), icon: 'database', body: html`<dl class="dl"><dt>${t('sys.versions')}</dt><dd>schema ${schemaVersion(repo)} · db ${DB_VERSION} · content ${repo.get('meta', 'contentVersion')?.value ?? '—'}</dd><dt>${t('sys.records')}</dt><dd>${i18n.num(counts.reduce((n, [, c]) => n + c, 0))}</dd></dl>
    <details><summary>${t('sys.byCollection')}</summary><p class="mono small">${counts.map(([c, n]) => `${c} ${n}`).join(' · ')}</p></details>
    <div class="btn-row"><button class="btn" type="button" data-action="sysIntegrity">${icon('check', 16)}${t('sys.runIntegrity')}</button></div><p id="sys-int" class="muted small" role="status"></p>` });
  const log = card({ title: t('sys.eventsTitle', { n: events.length }), icon: 'clipboard-list', flush: true, actions: events.length ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="sysClear">${t('sys.clear')}</button>` : '', body: events.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('cond.at')}</th><th>${t('inc.class')}</th><th>${t('sys.message')}</th><th>${t('sys.route')}</th><th>${t('acad.person')}</th></tr></thead><tbody>${events.slice(0, 100).map((e) => html`<tr data-event="${e.kind}"><td class="nowrap">${i18n.dateTime(e.at)}</td><td>${pill(t(`sys.kind.${e.kind}`), KIND_TONE[e.kind])}</td><td>${e.message}</td><td class="mono small">${e.route || ''}</td><td>${repo.get('users', e.userId)?.name || ''}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('sys.noEvents')}</p>` });
  setTimeout(() => fillAsync(app), 0);
  return html`<div class="page-head"><div><h1>${t('sys.title')}</h1><div class="sub">${t('sys.sub')}</div></div></div>${tiles}<div class="grid-2">${offline}${sync}</div>${data}${log}<p class="muted small">${icon('info', 14)} ${t('sys.privacy')}</p>`;
}

async function fillAsync(app) {
  const { t } = app;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  try {
    const regs = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations() : [];
    const keys = 'caches' in window ? await caches.keys() : [];
    let files = 0; for (const k of keys) files += (await (await caches.open(k)).keys()).length;
    set('sys-sw', regs.length && files ? t('sys.shellReady', { n: files }) : regs.length ? t('sys.shellPending') : t('sys.shellNone'));
  } catch { set('sys-sw', t('sys.unsupported')); }
  try {
    const est = await navigator.storage?.estimate?.();
    set('sys-storage', est ? t('sys.storageUsed', { used: `${(est.usage / 1048576).toFixed(1)} MB`, quota: `${Math.round(est.quota / 1048576)} MB`, pct: Math.round((est.usage / est.quota) * 1000) / 10 }) : t('sys.unsupported'));
    set('sys-persist', (await navigator.storage?.persisted?.()) ? t('sys.persistYes') : t('sys.persistNo'));
  } catch { set('sys-storage', t('sys.unsupported')); }
}

export const actions = {
  async sysPersist(app) { const ok = await navigator.storage?.persist?.(); app.toast(ok ? app.t('sys.persistYes') : app.t('sys.persistDenied')); fillAsync(app); },
  sysIntegrity(app) {
    const found = checkIntegrity(app.repo);
    const crit = critical(found);
    document.getElementById('sys-int').textContent = crit.length ? app.t('sys.intBad', { n: crit.length, minor: found.length - crit.length }) : app.t('sys.intOk', { n: found.length });
    if (crit.length) app.logEvent('integrity', `${crit.length} critical integrity findings`);
  },
  sysClear(app) { app.run('monitor.clear', {}); },
};
