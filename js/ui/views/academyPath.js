export { pathPage as render } from './academy.js';

export const title = (app, { id }) => { const p = app.repo.get('lrnPaths', id); return p ? p.title[app.i18n.lang] || p.title.mk : app.t('acad.title'); };
