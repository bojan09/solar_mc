import { html } from '../html.js';
import { structureTree } from '../components/structureTree.js';

export const title = (app) => app.t('tree.title');
export function render(app) {
  const { t } = app;
  return html`<div class="page-head"><div><h1>${t('tree.title')}</h1><div class="sub">${t('tree.sub')}</div></div></div>
  <section class="card"><div class="card-body">${structureTree(app, null)}</div></section>`;
}
