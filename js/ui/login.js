import { html } from './html.js';
import { icon } from './icons.js';
import { DEMO_PIN } from '../domain/auth.js';

const FEATURE_ICONS = { assets: 'cpu', topology: 'layers', maintenance: 'calendar', workorders: 'wrench', inspections: 'clipboard-check', parts: 'package', docs: 'file-text', reports: 'activity', learning: 'graduation-cap' };
const SHOTS = ['dashboard', 'plant', 'topology', 'station', 'workorder', 'maintenance', 'inventory', 'reliability', 'help', 'academy'];
const FLOWS = ['fault', 'planned', 'life', 'stock'];

// Landing page with the sign-in card (rendered by the shell instead of the app when there is no valid session).
// Everything described here exists in the application; previews are generated from it (tools/screenshots.mjs).
export function loginHtml(app, error = '') {
  const { t } = app;
  const lang = app.i18n.lang;
  const users = app.repo.where('users', (u) => u.active).sort((a, b) => a.name.localeCompare(b.name));
  const langBtns = html`<div class="login-lang">${['mk', 'en'].map((l) => html`<button type="button" class="btn btn-sm ${lang === l ? 'btn-primary' : 'btn-ghost'}" data-action="setLang" data-lang="${l}" aria-pressed="${lang === l}">${t(`lang.${l}`)}</button>`)}</div>`;
  const card = html`<form class="login-card" data-submit="login" novalidate>
    <div class="brand">${icon('sun', 28, 'logo')}<span>SolarOps</span></div>
    <h2 class="login-h">${t('auth.title')}</h2>
    <p class="muted small">${t('auth.sub')}</p>
    <div class="field"><label for="login-user">${t('auth.user')}</label>
      <select class="select" id="login-user" name="userId" required><option value="">${t('common.choose')}</option>${users.map((u) => html`<option value="${u.id}">${u.name} · ${t(`role.${u.role}`)}</option>`)}</select></div>
    <div class="field"><label for="login-pin">${t('auth.pin')}</label>
      <input class="input" id="login-pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" required></div>
    <p class="err" role="alert" id="login-err">${error}</p>
    <button class="btn btn-primary" type="submit">${icon('check', 16)}${t('auth.signIn')}</button>
    <p class="proto-note">${icon('alert-triangle', 14)}${t('auth.demoNote', { pin: DEMO_PIN })}</p>
    ${langBtns}
  </form>`;
  const features = html`<section class="land-sec" id="land-features" aria-labelledby="land-h-features"><h2 id="land-h-features">${t('land.featuresTitle')}</h2><p class="muted">${t('land.featuresSub')}</p>
    <div class="land-grid">${Object.keys(FEATURE_ICONS).map((k) => html`<article class="land-feature"><h3>${icon(FEATURE_ICONS[k], 18)}${t(`land.features.${k}.t`)}</h3><p>${t(`land.features.${k}.d`)}</p></article>`)}</div></section>`;
  const screens = html`<section class="land-sec" id="land-screens" aria-labelledby="land-h-screens"><h2 id="land-h-screens">${t('land.screensTitle')}</h2><p class="muted">${t('land.screensSub')}</p>
    <div class="land-shots">${SHOTS.map((k) => html`<figure class="land-shot"><img src="assets/shots/${k}-${lang}.jpg" alt="${t(`land.shots.${k}`)}" width="1280" height="800" loading="lazy"><figcaption>${t(`land.shots.${k}`)}</figcaption></figure>`)}</div></section>`;
  const flows = html`<section class="land-sec" id="land-flows" aria-labelledby="land-h-flows"><h2 id="land-h-flows">${t('land.flowsTitle')}</h2>
    <div class="land-flows">${FLOWS.map((k) => html`<article class="land-flow"><h3>${t(`land.flows.${k}.t`)}</h3><ol>${app.i18n.list(`land.flows.${k}.s`).map((s) => html`<li>${s}</li>`)}</ol></article>`)}</div></section>`;
  const roles = html`<section class="land-sec" id="land-roles" aria-labelledby="land-h-roles"><h2 id="land-h-roles">${t('land.rolesTitle')}</h2><p class="muted">${t('land.rolesSub')}</p>
    <div class="land-grid land-roles">${['admin', 'technician', 'viewer'].map((r) => html`<article class="land-feature"><h3>${t(`land.roles.${r}.t`)}</h3><p>${t(`land.roles.${r}.d`)}</p></article>`)}</div></section>`;
  return html`<main class="login landing" id="main" tabindex="-1">
    <header class="land-top"><div class="brand">${icon('sun', 24, 'logo')}<span>SolarOps</span></div>
      <nav class="land-nav" aria-label="${t('land.signIn')}">${['features', 'screens', 'flows', 'roles'].map((k) => html`<button type="button" class="btn btn-sm btn-ghost" data-action="landScroll" data-target="land-${k}">${t(`land.nav.${k}`)}</button>`)}</nav></header>
    <section class="land-hero"><div class="land-intro"><h1>${t('land.tag')}</h1><p class="land-lead">${t('land.lead')}</p>
      <div class="btn-row"><button type="button" class="btn btn-primary" data-action="landScroll" data-target="login-user">${t('land.signIn')}</button><button type="button" class="btn" data-action="landScroll" data-target="land-features">${t('land.how')}</button></div></div>
      <div class="land-card">${card}</div></section>
    ${features}${screens}${flows}${roles}
    <footer class="land-foot"><p>${t('land.foot')}</p><button type="button" class="btn btn-primary" data-action="landScroll" data-target="login-user">${t('land.signIn')}</button></footer>
  </main>`;
}
