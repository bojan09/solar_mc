// V5.3 demo extras (production history and contacts) for the synthetic data, added once to fresh and existing demo stores.
import { demoProduction } from '../domain/production.js';
import { demoContacts } from '../domain/contacts.js';
import { demoDeadlines } from '../domain/deadlines.js';
import * as H from '../domain/hierarchy.js';
import { makeRng } from '../core/prng.js';

export function ensureDemoExtras(repo, todayIso) {
  if (!repo.get('meta', 'seedVersion')) return false;
  // Deadlines came after production and contacts: devices that already have those still get them, once.
  if (!repo.get('meta', 'demoDeadlines53') && repo.all('orgs')[0]) {
    if (!repo.all('deadlines').length) repo.putMany('deadlines', demoDeadlines(repo.all('positions'), repo.all('orgs')[0].id, todayIso, `${todayIso}T08:00:00.000Z`));
    repo.put('meta', { id: 'demoDeadlines53', value: todayIso });
  }
  if (repo.get('meta', 'demoExtras53')) return false;
  const org = repo.all('orgs')[0];
  if (!org) return false;
  const positions = repo.all('positions');
  const rng = makeRng(53);
  const now = `${todayIso}T08:00:00.000Z`;
  if (!repo.all('production').length) repo.putMany('production', demoProduction(positions, (id) => H.kwp(repo, id), todayIso, org.id, org.settings, () => rng.float(0, 1)));
  if (!repo.all('contacts').length) repo.putMany('contacts', demoContacts(positions, org.id, now));
  repo.put('meta', { id: 'demoExtras53', value: now });
  return true;
}
