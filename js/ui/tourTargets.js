// One registry of tour targets: semantic name -> CSS selector. A UI refactor changes this file, not the tours.
export const TARGETS = {
  sidebar: '.sidebar',
  search: '.topbar .search',
  bell: '.topbar .bell-btn',
  help: '.topbar [data-menu="help"]',
  userMenu: '.topbar [data-menu="user"]',
  pageTitle: '#main h1',
  attention: '#main .attn-card',
  fleet: '#main .dash-tier2 > :first-child',
  week: '#main .dash-tier2 > :nth-child(2)',
  jobCard: '#main .job-card',
  jobActions: '#main .job-actions',
  woFilters: '#main .wo-filters',
  woChips: '#main .chips',
  tableWrap: '#main .table-wrap',
  tabs: '#main .tabs',
  permMatrix: '#main .matrix',
  notifRules: '#main .ntf-rules',
};
const visible = (el) => !!el && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0);
export function findTarget(name, doc = document) {
  const sel = TARGETS[name];
  if (!sel) return null;
  const el = [...doc.querySelectorAll(sel)].find(visible);
  return el || null;
}
