// V5.3 Plant map page (Локации → Мапа на централи): the map, and the same plants as a list (works without network).
import { html } from '../html.js';
import { mapBox, stateLegend } from '../plantMap.js';
import { plantMarkers } from '../../domain/plantMap.js';
import { plantStatusBadge } from './plantCommon.js';

export const title = (app) => app.t('map.title');
const DOT = { ok: 'ok', warn: 'warn', down: 'danger', idle: 'neutral' };

export function render(app) {
  const { t, i18n, repo } = app;
  const list = plantMarkers(repo, app.settings(), app.clock.nowIso());
  return html`<div class="page-head"><div><h1>${t('map.title')}</h1><div class="sub">${t('map.sub')}</div></div></div>
  <section class="card">${mapBox(app, { height: 460 })}${stateLegend(app)}</section>
  <section class="card flush"><div class="table-wrap"><table class="dt" id="map-list"><thead><tr><th>${t('common.site')}</th><th>${t('map.stateCol')}</th><th>${t('plant.status')}</th><th class="num">${t('map.stoppedCol')}</th><th class="num">${t('map.criticalCol')}</th><th class="p3">${t('map.coords')}</th></tr></thead><tbody>
    ${list.map((m) => html`<tr class="row-link-tr" data-href="#/sites/${m.site.id}"><td><a href="#/sites/${m.site.id}">${m.site.code} · ${m.site.name}</a></td><td><span class="badge badge-${DOT[m.state]}">${t(`map.state.${m.state}`)}</span></td><td>${plantStatusBadge(app, m.site.status || 'operational')}</td>
      <td class="num mono">${m.stoppedKwp ? `${i18n.num(m.stoppedKwp)} kWp` : '—'}</td><td class="num">${m.openCritical || '—'}</td><td class="p3 mono small">${m.lat != null ? `${m.lat}, ${m.lng}` : t('map.noCoordsShort')}</td></tr>`)}</tbody></table></div></section>`;
}
