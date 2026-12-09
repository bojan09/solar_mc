import { createRepo } from './store/repo.js';
import { ensureDemoExtras } from './seed/extras.js';
import { openIdb } from './store/db.js';
import { COLLECTIONS, DB_VERSION } from './store/collections.js';
import { generateSeed } from './seed/generate.js';
import { createDispatcher } from './domain/dispatch.js';
import { registerCoreActions } from './domain/actions/index.js';
import { can } from './domain/permissions.js';
import { DEFAULT_SETTINGS } from './domain/settings.js';
import { SYSTEM_ACTOR } from './domain/pm.js';
import { sessionValid } from './domain/auth.js';
import { migrate, MIN_MIGRATABLE_SEED } from './store/migrations.js';
import { refreshStarterContent } from './seed/content.js';
import { SLOW_MS } from './domain/monitoring.js';
import { session } from './ui/session.js';
import { createClock } from './core/dates.js';
import { createBus } from './core/events.js';
import { createIdGen } from './core/ids.js';
import { createI18n } from './i18n/index.js';
import { dicts } from './i18n/dict.js';
import { prefs } from './ui/prefs.js';
import { startShell } from './ui/shell.js';
import { qrActions } from './ui/qrActions.js';
import { lossActions } from './ui/lossUi.js';
import { prodActions } from './ui/productionUi.js';
import { startAlertPush } from './ui/alertPush.js';
import { startOffline } from './ui/offline.js';
import { isStaleError, recoverFromStaleFiles } from './core/staleRecovery.js';
import { treeActions } from './ui/components/structureTree.js';
import { docActions } from './ui/views/documents.js';
import { topoActions } from './ui/views/topology.js';
import { faultActions } from './ui/views/faultCommon.js';
import { notifActions } from './ui/notifActions.js';
import { reportActions } from './ui/reportPdf.js';
import { onboardingActions } from './ui/views/onboarding.js';
import { tourActions } from './ui/tour.js';
import { kbPdfActions } from './ui/kbPdf.js';
import { trainingActions } from './ui/trainingPanel.js';
import { certActions } from './ui/certificatePdf.js';

const demoToday = (repo) => repo.get('meta', 'simToday')?.value || new Date().toISOString().slice(0, 10);
async function reseed(repo) {
  await repo.clear();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  ensureDemoExtras(repo, demoToday(repo));
}

export async function boot() {
  const adapter = await openIdb('solar-om', COLLECTIONS, DB_VERSION).catch((e) => { console.warn('IndexedDB unavailable, using memory only', e); return null; });
  const repo = createRepo(adapter);
  await repo.load();
  // Macedonian is the master language (V2 §4); English is a saved per-device choice.
  const i18n = createI18n(dicts, prefs.get('lang') || 'mk');
  // Empty or pre-migration store → seed; otherwise upgrade in place, keeping the user's data.
  const seedVersion = repo.get('meta', 'seedVersion')?.value;
  if (!seedVersion || seedVersion < MIN_MIGRATABLE_SEED) {
    document.querySelector('.boot').textContent = i18n.t('app.loading');
    await reseed(repo);
  } else {
    migrate(repo);
    refreshStarterContent(repo);
    ensureDemoExtras(repo, demoToday(repo));
  }
  const bus = createBus();
  const clock = createClock(() => repo.get('meta', 'simToday')?.value || null);
  const dispatcher = createDispatcher({ repo, clock, newId: createIdGen(), bus });
  registerCoreActions(dispatcher);

  // V3.10: while a training sandbox is active, `app.repo`, `app.dispatcher` and `app.clock` point at an in-memory copy; the live store is not touched.
  const live = { repo, clock, dispatcher };
  let cur = live;
  const tables = new Map();
  const app = {
    bus, i18n, extraActions: { ...treeActions, ...qrActions, ...lossActions, ...prodActions, ...docActions, ...topoActions, ...faultActions, ...notifActions, ...reportActions, ...onboardingActions, ...tourActions, ...kbPdfActions, ...trainingActions, ...certActions },
    get repo() { return cur.repo; },
    get clock() { return cur.clock; },
    get dispatcher() { return cur.dispatcher; },
    live,
    get sandbox() { return cur === live ? null : cur; },
    enterSandbox(sb) { cur = sb; tables.clear(); },
    leaveSandbox() { cur = live; tables.clear(); },
    t: (k, p) => i18n.t(k, p),
    org: () => cur.repo.all('orgs')[0],
    settings: () => cur.repo.all('orgs')[0]?.settings || DEFAULT_SETTINGS,
    // Signed-in user, or null. Checked on every access, so expiry and deactivation take effect at once.
    get user() {
      const s = session.get();
      const u = s && cur.repo.get('users', s.userId);
      return sessionValid(s, u, Date.now()) ? u : null;
    },
    // A list of capabilities means "any of these".
    can(cap) { return Array.isArray(cap) ? cap.some((c) => can(this.user, c, this.settings())) : can(this.user, cap, this.settings()); },
    metrics: { dispatch: [], render: [] },
    _lastSlow: 0,
    // V4.20: a short note about what happened on this device (never payloads or secrets). Live store only; rate limited for slow events.
    logEvent(kind, message, { user = null, route = location.hash.split('?')[0], ms } = {}) {
      if (cur !== live) return;
      const who = user || this.user;
      if (!who) return;
      if (kind === 'slow') { if (Date.now() - this._lastSlow < 5000) return; this._lastSlow = Date.now(); }
      try { live.dispatcher.dispatch('monitor.log', { kind, message, route, ms }, who); } catch { /* monitoring must never break the app */ }
    },
    run(action, payload) {
      const t0 = performance.now();
      const r = cur.dispatcher.dispatch(action, payload, this.user);
      const ms = performance.now() - t0;
      this.metrics.dispatch.push(ms); if (this.metrics.dispatch.length > 300) this.metrics.dispatch.shift();
      if (ms > SLOW_MS && action !== 'monitor.log') this.logEvent('slow', `${action} ${Math.round(ms)} ms`, { ms });
      if (!r.ok && r.error === 'internal_error') this.logEvent('action_error', `${action}: internal_error`);
      if (!r.ok) {
        const base = app.t(`err.${r.error}`);
        const details = (r.details || []).filter((d) => typeof d === 'string').map((d) => app.t(`err.${d}`)).join(', ');
        app.toast(details ? `${base}: ${details}` : base, 'err');
      }
      return r;
    },
    tableState(id, defaults = {}) {
      if (!tables.has(id)) tables.set(id, { q: '', sort: null, dir: 'asc', page: 1, pageSize: 25, ...defaults });
      return tables.get(id);
    },
    // Never while training: the reset belongs to the live store only.
    async reseed() { if (cur !== live) return; await reseed(repo); tables.clear(); },
  };
  // PM evaluator: at boot (system actor) and after every action that can change the plan. Idempotent. Live store only.
  const evaluatePm = () => dispatcher.dispatch('pm.evaluate', {}, SYSTEM_ACTOR(app.org().id));
  const PM_TRIGGERS = ['pm.apply', 'pm.scheduleSet', 'pm.skip', 'pmTemplate.update', 'wo.transition', 'sim.setDate'];
  bus.on('change', ({ action, sandbox }) => { if (!sandbox && PM_TRIGGERS.includes(action)) evaluatePm(); });
  evaluatePm();
  // Daily notification sweep (warranty alerts, pruning): boot and when the simulated date moves. Idempotent.
  const sweepNotifs = () => dispatcher.dispatch('notif.sweep', {}, SYSTEM_ACTOR(app.org().id));
  bus.on('change', ({ action, sandbox }) => { if (!sandbox && action === 'sim.setDate') sweepNotifs(); });
  sweepNotifs();
  // V4.5: reviews waiting longer than the Owner's escalation period are flagged and the Owner reminded (idempotent).
  const escalate = () => dispatcher.dispatch('approval.escalate', {}, SYSTEM_ACTOR(app.org().id));
  bus.on('change', ({ action, sandbox }) => { if (!sandbox && action === 'sim.setDate') escalate(); });
  escalate();
  // V5.2 Owner alerts: at start, after changes that can raise one, and every minute (an inverter stopped longer than X minutes).
  const evaluateAlerts = () => dispatcher.dispatch('alerts.evaluate', {}, SYSTEM_ACTOR(app.org().id));
  const ALERT_TRIGGERS = ['alarm.import', 'alarm.review', 'alarm.assign', 'equipment.setStatus', 'fault.report', 'fault.createWo', 'wo.create', 'wo.transition', 'stock.move', 'alerts.setRules', 'sim.setDate'];
  bus.on('change', ({ action, sandbox }) => { if (!sandbox && ALERT_TRIGGERS.includes(action)) evaluateAlerts(); });
  evaluateAlerts();
  if (typeof setInterval === 'function') setInterval(evaluateAlerts, 60000);
  startShell(app);
  startAlertPush(app);
  startOffline(app);
  let lastErr = 0;
  const onError = (e) => {
    console.error(e);
    if (isStaleError(e) && recoverFromStaleFiles()) return; // old and new app files mixed: reload once with fresh files
    app.logEvent('error', e?.message || String(e));
    if (Date.now() - lastErr > 3000) { lastErr = Date.now(); app.toast(app.t('err.internal_error'), 'err'); }
  };
  window.addEventListener('error', (e) => onError(e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => onError(e.reason));
  return app;
}
