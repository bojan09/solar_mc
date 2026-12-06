import { html } from './html.js';
import { icon } from './icons.js';
import { DEMO_PIN } from '../domain/auth.js';

// V5.1 public pages (shown by the shell when nobody is signed in):
//  - #/ (landing): what the product does, with real screens of the app (tools/screenshots.mjs);
//  - #/signin: the three demo accounts (one per role) and a form for any other account.
// Everything described exists in the application; nothing is sold here (internal system).
export const DEMO_ACCOUNTS = [
  { role: 'admin', userId: 'usr_admin', icon: 'shield-check' },
  { role: 'technician', userId: 'usr_e1', icon: 'wrench' },
  { role: 'viewer', userId: 'usr_v1', icon: 'eye' },
];
const FEATURE_ICONS = { assets: 'cpu', topology: 'layers', maintenance: 'calendar', workorders: 'wrench', inspections: 'clipboard-check', parts: 'package', docs: 'file-text', reports: 'activity', learning: 'graduation-cap' };
const SHOWCASE = [['dashboard', 'home'], ['topology', 'layers'], ['workorder', 'wrench']];
const FLOWS = ['fault', 'planned', 'life', 'stock'];

const langBtns = (app) => html`<div class="login-lang">${['mk', 'en'].map((l) => html`<button type="button" class="btn btn-sm ${app.i18n.lang === l ? 'btn-primary' : 'btn-ghost'}" data-action="setLang" data-lang="${l}" aria-pressed="${app.i18n.lang === l}">${app.t(`lang.${l}`)}</button>`)}</div>`;
const brand = html`<a class="brand" href="#/" aria-label="SolarOps">${icon('sun', 24, 'logo')}<span>SolarOps</span></a>`;

export function loginHtml(app, error = '') {
  // a deep link (e.g. a scanned QR code) goes straight to sign-in and opens after it
  const h = location.hash;
  const deep = h && h !== '#' && h !== '#/' && !h.startsWith('#/signin');
  return h.startsWith('#/signin') || deep || error ? signinHtml(app, error) : landingHtml(app);
}

function signinHtml(app, error) {
  const { t, repo } = app;
  const users = repo.where('users', (u) => u.active).sort((a, b) => a.name.localeCompare(b.name));
  const cards = DEMO_ACCOUNTS.map((a) => ({ ...a, user: repo.get('users', a.userId) })).filter((a) => a.user?.active);
  return html`<main class="login signin" id="main" tabindex="-1">
    <header class="land-top">${brand}<div class="land-top-r">${langBtns(app)}<a class="btn btn-sm btn-ghost" href="#/">${icon('chevron-left', 14)}${t('signin.back')}</a></div></header>
    <section class="signin-box" aria-labelledby="signin-h">
      <h1 id="signin-h">${t('signin.title')}</h1>
      <p class="muted">${t('signin.sub')}</p>
      <div class="signin-cards">${cards.map((a) => html`<button type="button" class="signin-card" data-action="demoSignIn" data-user="${a.userId}" data-role="${a.role}">
        <span class="signin-ic">${icon(a.icon, 22)}</span>
        <span class="signin-tx"><strong>${t(`role.${a.role}`)}</strong><span class="signin-who">${a.user.name}</span><span class="muted small">${t(`signin.can.${a.role}`)}</span></span>
        ${icon('chevron-right', 18)}</button>`)}</div>
      <p class="err" role="alert" id="login-err">${error}</p>
      <details class="signin-other" ${error ? 'open' : ''}><summary>${t('signin.other')}</summary>
        <form class="login-card" data-submit="login" novalidate>
          <div class="field"><label for="login-user">${t('auth.user')}</label>
            <select class="select" id="login-user" name="userId" required><option value="">${t('common.choose')}</option>${users.map((u) => html`<option value="${u.id}">${u.name} · ${t(`role.${u.role}`)}</option>`)}</select></div>
          <div class="field"><label for="login-pin">${t('auth.pin')}</label>
            <input class="input" id="login-pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" required></div>
          <button class="btn btn-primary" type="submit">${icon('check', 16)}${t('auth.signIn')}</button>
        </form></details>
      <p class="proto-note">${icon('alert-triangle', 14)}${t('auth.demoNote', { pin: DEMO_PIN })}</p>
      <div class="signin-lang">${langBtns(app)}</div>
    </section>
  </main>`;
}

function landingHtml(app) {
  const { t } = app;
  const lang = app.i18n.lang;
  const c = { site: 0, inverter: 0, module: 0 };
  for (const p of app.repo.all('positions')) if (p.kind in c) c[p.kind] += 1;
  const n = (v) => app.i18n.num(v);
  const shot = (k, cls = '') => html`<figure class="land-frame ${cls}"><div class="land-frame-bar" aria-hidden="true"><i></i><i></i><i></i></div><img src="assets/shots/${k}-${lang}.jpg" alt="${t(`land.shots.${k}`)}" width="1280" height="800" loading="${cls ? 'eager' : 'lazy'}"></figure>`;
  return html`<main class="login landing" id="main" tabindex="-1">
    <header class="land-top">${brand}
      <nav class="land-nav" aria-label="${t('land5.navLabel')}">${['features', 'roles', 'flows'].map((k) => html`<button type="button" class="btn btn-sm btn-ghost" data-action="landScroll" data-target="land-${k}">${t(`land.nav.${k}`)}</button>`)}</nav>
      <div class="land-top-r">${langBtns(app)}<a class="btn btn-sm btn-primary" href="#/signin" data-signin>${t('land.signIn')}</a></div></header>

    <section class="land-hero5">
      <div class="land-intro"><span class="land-eyebrow">${t('land5.eyebrow')}</span>
        <h1>${t('land.tag')}</h1>
        <p class="land-lead">${t('land5.lead')}</p>
        <div class="btn-row"><a class="btn btn-primary btn-lg" href="#/signin" data-signin>${icon('play', 16)}${t('land5.try')}</a><button type="button" class="btn btn-lg" data-action="landScroll" data-target="land-features">${t('land.how')}</button></div>
        <ul class="land-proof"><li><strong>${n(c.site)}</strong> ${t('land5.sites')}</li><li><strong>${n(c.inverter)}</strong> ${t('land5.inverters')}</li><li><strong>${n(c.module)}</strong> ${t('land5.panels')}</li></ul>
        <p class="muted small">${t('land5.demoData')}</p></div>
      ${shot('plant', 'land-hero-shot')}
    </section>

    <section class="land-sec" id="land-features" aria-labelledby="land-h-features">
      <h2 id="land-h-features">${t('land5.showTitle')}</h2><p class="muted">${t('land5.showSub')}</p>
      ${SHOWCASE.map(([k, ic], i) => html`<div class="land-row ${i % 2 ? 'rev' : ''}"><div class="land-row-tx"><span class="hub-ic">${icon(ic, 20)}</span><h3>${t(`land5.show.${k}.t`)}</h3><p>${t(`land5.show.${k}.d`)}</p><ul>${app.i18n.list(`land5.show.${k}.p`).map((p) => html`<li>${icon('check', 14)}${p}</li>`)}</ul></div>${shot(k)}</div>`)}
      <h3 class="land-sub">${t('land5.allTitle')}</h3>
      <div class="land-grid">${Object.keys(FEATURE_ICONS).map((k) => html`<article class="land-feature"><h3>${icon(FEATURE_ICONS[k], 18)}${t(`land.features.${k}.t`)}</h3><p>${t(`land.features.${k}.d`)}</p></article>`)}</div>
    </section>

    <section class="land-sec" id="land-roles" aria-labelledby="land-h-roles"><h2 id="land-h-roles">${t('land.rolesTitle')}</h2><p class="muted">${t('land.rolesSub')}</p>
      <div class="land-grid land-roles">${['admin', 'technician', 'viewer'].map((r) => html`<article class="land-feature land-role"><h3>${t(`land.roles.${r}.t`)}</h3><p>${t(`land.roles.${r}.d`)}</p><a class="btn btn-sm" href="#/signin" data-signin>${t('land5.tryAs', { role: t(`role.${r}`) })}</a></article>`)}</div></section>

    <section class="land-sec" id="land-flows" aria-labelledby="land-h-flows"><h2 id="land-h-flows">${t('land.flowsTitle')}</h2>
      <div class="land-flows">${FLOWS.map((k) => html`<details class="land-flow"><summary>${t(`land.flows.${k}.t`)}</summary><ol>${app.i18n.list(`land.flows.${k}.s`).map((s) => html`<li>${s}</li>`)}</ol></details>`)}</div></section>

    <section class="land-cta"><h2>${t('land5.ctaTitle')}</h2><p>${t('land5.ctaSub')}</p><a class="btn btn-primary btn-lg" href="#/signin" data-signin>${t('land5.try')}</a></section>
    <footer class="land-foot"><p>SolarOps V5.1 · ${t('land5.foot')}</p><div class="signin-lang">${langBtns(app)}</div></footer>
  </main>`;
}
