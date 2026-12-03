import { notFound } from './common.js';

export const title = (app) => app.t('notfound.title');
export const render = (app) => notFound(app);
