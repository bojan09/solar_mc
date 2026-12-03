import { createRepo } from './store/repo.js';
import { openIdb } from './store/db.js';
import { COLLECTIONS } from './store/collections.js';
import { generateSeed, SEED_VERSION } from './seed/generate.js';
import { createDispatcher } from './domain/dispatch.js';
import { registerCoreActions } from './domain/actions/index.js';
import { can } from './domain/permissions.js';
import { DEFAULT_SETTINGS } from './domain/settings.js';
import { createClock } from './core/dates.js';
import { createBus } from './core/events.js';
import { createIdGen } from './core/ids.js';
import { createI18n } from './i18n/index.js';
import en from './i18n/en.js';
import mk from './i18n/mk.js';
import { prefs } from './ui/prefs.js';
import { startShell } from './ui/shell.js';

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
  const i18n = createI18n({ en, mk }, lang);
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
    repo, bus, clock, i18n, dispatcher,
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
      if (!r.ok) app.toast(app.t(`err.${r.error}`), 'err');
      return r;
    },
    tableState(id, defaults = {}) {
      if (!tables.has(id)) tables.set(id, { q: '', sort: null, dir: 'asc', page: 1, pageSize: 25, ...defaults });
      return tables.get(id);
    },
    async reseed() { await reseed(repo); tables.clear(); },
  };
  startShell(app);
  return app;
}
