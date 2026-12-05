import { helpFor } from '../domain/contextHelp.js';
import { esc } from './html.js';
import { icon } from './icons.js';

// V3.8: after every screen render, attach the matching help to the Help menu and to the page header.
export function applyContextHelp(app, routePath) {
  const { t, i18n } = app;
  const items = app.user ? helpFor(app.repo, app.user, routePath, i18n.lang) : [];
  const slot = document.getElementById('help-context');
  if (slot) slot.innerHTML = items.length ? `<hr><div class="lbl">${esc(t('kb.onThisPage'))}</div>${items.slice(0, 4).map((x) => `<a class="mi" href="#/kb/${esc(x.a.id)}">${icon('book-open', 16)}${esc(x.title)}</a>`).join('')}` : '';
  document.querySelectorAll('#main .ctx-help').forEach((e) => e.remove());
  const head = document.querySelector('#main .page-head');
  if (head && items.length) {
    const a = document.createElement('a');
    a.className = 'btn btn-ghost btn-icon ctx-help';
    a.href = `#/kb/${items[0].a.id}`;
    a.title = `${t('kb.helpFor')}: ${items[0].title}`;
    a.setAttribute('aria-label', a.title);
    a.innerHTML = String(icon('circle-help', 20));
    head.appendChild(a);
  }
}
