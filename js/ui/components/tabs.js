import { html, raw } from '../html.js';

// V5 detail template: up to MAX tabs inline; the rest (rarely used: QR, history, documents…) go into a "More" menu.
// The active tab is always shown inline. moreLabel is set by the shell in the current language.
const MAX = 6;
export const tabsLabels = { more: 'More' };
export function tabsNav(items, active, base, label = 'Tabs') {
  const link = ([key, text]) => html`<a href="${base}?tab=${key}" ${key === active ? raw('aria-current="page"') : ''}>${text}</a>`;
  if (items.length <= MAX + 1) return html`<nav class="tabs" aria-label="${label}">${items.map(link)}</nav>`;
  const inline = items.slice(0, MAX);
  const rest = items.slice(MAX);
  const activeRest = rest.find(([k]) => k === active);
  return html`<nav class="tabs" aria-label="${label}">${inline.map(link)}${activeRest ? link(activeRest) : ''}<details class="tabs-more"><summary>${tabsLabels.more}</summary><div class="tabs-more-pop">${rest.filter(([k]) => k !== active).map(link)}</div></details></nav>`;
}
