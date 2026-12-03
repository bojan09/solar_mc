import { html } from './html.js';
import { icon } from './icons.js';
import { DEMO_PIN } from '../domain/auth.js';

// Prototype sign-in screen (rendered by the shell instead of the app when there is no valid session).
export function loginHtml(app, error = '') {
  const { t } = app;
  const users = app.repo.where('users', (u) => u.active).sort((a, b) => a.name.localeCompare(b.name));
  return html`<main class="login" id="main" tabindex="-1">
  <form class="login-card" data-submit="login" novalidate>
    <div class="brand">${icon('sun', 28, 'logo')}<span>SolarOps</span></div>
    <h1>${t('auth.title')}</h1>
    <p class="muted small">${t('auth.sub')}</p>
    <div class="field"><label for="login-user">${t('auth.user')}</label>
      <select class="select" id="login-user" name="userId" required><option value="">${t('common.choose')}</option>${users.map((u) => html`<option value="${u.id}">${u.name} · ${t(`role.${u.role}`)}</option>`)}</select></div>
    <div class="field"><label for="login-pin">${t('auth.pin')}</label>
      <input class="input" id="login-pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" required></div>
    <p class="err" role="alert" id="login-err">${error}</p>
    <button class="btn btn-primary" type="submit">${icon('check', 16)}${t('auth.signIn')}</button>
    <p class="proto-note">${icon('alert-triangle', 14)}${t('auth.demoNote', { pin: DEMO_PIN })}</p>
    <div class="login-lang">${['mk', 'en'].map((l) => html`<button type="button" class="btn btn-sm ${app.i18n.lang === l ? 'btn-primary' : 'btn-ghost'}" data-action="setLang" data-lang="${l}" aria-pressed="${app.i18n.lang === l}">${t(`lang.${l}`)}</button>`)}</div>
  </form></main>`;
}
