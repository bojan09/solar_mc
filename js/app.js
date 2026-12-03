import { createRepo } from './store/repo.js';
import { openIdb } from './store/db.js';
import { COLLECTIONS } from './store/collections.js';
import { generateSeed, SEED_VERSION } from './seed/generate.js';
import { createDispatcher } from './domain/dispatch.js';
import { registerCoreActions } from './domain/actions/index.js';
import { can } from './domain/permissions.js';
import { DEFAULT_SETTINGS } from './domain/settings.js';
import { SYSTEM_ACTOR } from './domain/pm.js';
import { createClock } from './core/dates.js';
import { createBus } from './core/events.js';
import { createIdGen } from './core/ids.js';
import { createI18n } from './i18n/index.js';
import { dicts } from './i18n/dict.js';
import { prefs } from './ui/prefs.js';
import { startShell } from './ui/shell.js';
import { qrActions } from './ui/qrActions.js';
import { docActions } from './ui/views/documents.js';

async function reseed(repo) {
  await repo.clear();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
}

export async function boot() {
  const adapter = await openIdb('solar-om', COLLECTIONS).catch((e) => { console.warn('IndexedDB unavailable, using memory only', e); return null; });
  const repo = createRepo(adapter);
  await repo.load();
  const lang = prefs.get('lang') || (navigator.language?.toLowerCase().startsWith('mk') ? 'mk' : 'en');
  const i18n = createI18n(dicts, lang);
  if (repo.get('meta', 'seedVersion')?.value !== SEED_VERSION) {
    document.querySelector('.boot').textContent = i18n.t('app.loading');
    await reseed(repo);
  }
  const bus = createBus();
  const clock = createClock(() => repo.get('meta', 'simToday')?.value || null);
  const dispatcher = createDispatcher({ repo, clock, newId: createIdGen(), bus });
  registerCoreActions(dispatcher);

  const tables = new Map();
  const app = {
    repo, bus, clock, i18n, dispatcher, extraActions: { ...qrActions, ...docActions },
    t: (k, p) => i18n.t(k, p),
    org: () => repo.all('orgs')[0],
    settings: () => repo.all('orgs')[0]?.settings || DEFAULT_SETTINGS,
    get user() {
      const u = repo.get('users', prefs.get('userId'));
      return u && u.active ? u : repo.get('users', 'usr_admin');
    },
    can(cap) { return can(this.user, cap, this.settings()); },
    run(action, payload) {
      const r = dispatcher.dispatch(action, payload, this.user);
      if (!r.ok) {
        const base = app.t(`err.${r.error}`);
        const details = (r.details || []).map((d) => app.t(`err.${d}`)).join(', ');
        app.toast(details ? `${base}: ${details}` : base, 'err');
      }
      return r;
    },
    tableState(id, defaults = {}) {
      if (!tables.has(id)) tables.set(id, { q: '', sort: null, dir: 'asc', page: 1, pageSize: 25, ...defaults });
      return tables.get(id);
    },
    async reseed() { await reseed(repo); tables.clear(); },
  };
  // PM evaluator: at boot (system actor) and after every action that can change the plan. Idempotent.
  const evaluatePm = () => dispatcher.dispatch('pm.evaluate', {}, SYSTEM_ACTOR(app.org().id));
  const PM_TRIGGERS = ['pm.apply', 'pm.scheduleSet', 'pm.skip', 'pmTemplate.update', 'wo.transition', 'sim.setDate'];
  bus.on('change', ({ action }) => { if (PM_TRIGGERS.includes(action)) evaluatePm(); });
  evaluatePm();
  startShell(app);
  return app;
}
