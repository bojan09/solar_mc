import { html, raw } from '../html.js';

export function tabsNav(items, active, base, label = 'Tabs') {
  return html`<nav class="tabs" aria-label="${label}">${items.map(([key, text]) =>
    html`<a href="${base}?tab=${key}" ${key === active ? raw('aria-current="page"') : ''}>${text}</a>`)}</nav>`;
}
