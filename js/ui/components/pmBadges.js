import { html } from '../html.js';
import { icon } from '../icons.js';

const OCC = { upcoming: ['neutral', 'calendar'], due: ['warn', 'calendar-check'], overdue: ['danger', 'clock'], wo_created: ['info', 'wrench'], done: ['ok', 'circle-check'], skipped: ['neutral', 'skip-forward'] };
const INS = { assigned: ['info', 'user-check'], in_progress: ['warn', 'clipboard-list'], submitted: ['info', 'clipboard-check'], reviewed: ['ok', 'circle-check'] };
const RES = { pass: ['ok', 'circle-check'], fail: ['danger', 'circle-x'], na: ['neutral', 'circle-pause'] };

const badge = ([tone, ic], text) => html`<span class="badge badge-${tone}">${icon(ic, 12)}${text}</span>`;
export const occBadge = (app, s) => badge(OCC[s], app.t(`pm.status.${s}`));
export const insStatusBadge = (app, s) => badge(INS[s], app.t(`ins.status.${s}`));
export const resultBadge = (app, r) => badge(RES[r], app.t(`ins.results.${r}`));
