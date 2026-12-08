// V5.2 Owner alerts: channels, what to alert about, quiet hours and the daily summary, a test alert, and the log of
// what was sent where. Email (Resend) and Viber show previews: sending needs the production server.
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { ntfText } from '../components/bell.js';
import { ALERT_KINDS, CHANNELS, alertSettings, recent } from '../../domain/ownerAlerts.js';

export const title = (app) => app.t('nav.ownerAlerts');
const TONE = { shown: 'ok', sent: 'ok', preview: 'info', held: 'warn', off: 'neutral' };
const perm = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
const alertText = (app, a) => ntfText(app, a);

const toggle = (id, checked, label, path) => html`<label class="oa-check" for="${id}"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} data-change="oaSet" data-path="${path}">${label}</label>`;

export function render(app) {
  const { t, i18n, repo } = app;
  const cfg = alertSettings(app.settings());
  const p = perm();
  const pushState = p === 'granted' ? html`<span class="badge badge-ok">${t('oa.push.on')}</span>` : p === 'denied' ? html`<span class="badge badge-danger">${t('oa.push.denied')}</span>` : p === 'unsupported' ? html`<span class="badge badge-neutral">${t('oa.push.unsupported')}</span>`
    : html`<button class="btn btn-sm" type="button" data-action="oaPermit">${icon('bell', 14)}${t('oa.push.allow')}</button>`;
  const prod = (txt) => html`<span class="badge badge-info prov">${txt}</span>`;
  const channels = card({ title: t('oa.channels'), icon: 'send', body: html`<div class="oa-rows">
    <div class="oa-row">${toggle('oa-ch-inapp', cfg.channels.inapp, t('oa.ch.inapp'), 'channels.inapp')}<p class="muted small">${t('oa.ch.inappHelp')}</p></div>
    <div class="oa-row">${toggle('oa-ch-push', cfg.channels.push, t('oa.ch.push'), 'channels.push')} ${pushState}<p class="muted small">${t('oa.ch.pushHelp')}</p></div>
    <div class="oa-row">${toggle('oa-ch-email', cfg.channels.email, t('oa.ch.email'), 'channels.email')} ${prod(t('oa.inProduction'))}
      <div class="field"><label for="oa-email">${t('oa.emailAddr')}</label><input class="input" id="oa-email" type="email" value="${cfg.email}" placeholder="owner@company.mk" data-change="oaSet" data-path="email"></div><p class="muted small">${t('oa.ch.emailHelp')}</p></div>
    <div class="oa-row">${toggle('oa-ch-viber', cfg.channels.viber, t('oa.ch.viber'), 'channels.viber')} ${prod(t('oa.inProduction'))}
      <div class="field"><label for="oa-viber">${t('oa.viberPhone')}</label><input class="input" id="oa-viber" type="tel" value="${cfg.viberPhone}" placeholder="+389 7x xxx xxx" data-change="oaSet" data-path="viberPhone"></div><p class="muted small">${t('oa.ch.viberHelp')}</p></div>
  </div>` });
  const kinds = card({ title: t('oa.what'), icon: 'bell', body: html`<div class="oa-rows">${ALERT_KINDS.map((k) => html`<div class="oa-row">${toggle(`oa-k-${k}`, cfg.kinds[k], t(`oa.k.${k}`), `kinds.${k}`)}<p class="muted small">${t(`oa.kh.${k}`)}</p>
    ${k === 'inverterDown' ? html`<div class="field oa-inline"><label for="oa-down">${t('oa.downMinutes')}</label><input class="input" id="oa-down" type="number" min="5" max="1440" value="${cfg.downMinutes}" data-change="oaSet" data-path="downMinutes" data-num="1"></div>` : ''}</div>`)}</div>` });
  const timing = card({ title: t('oa.timing'), icon: 'clock', body: html`<div class="oa-rows">
    <div class="oa-row">${toggle('oa-quiet', cfg.quiet.on, t('oa.quiet'), 'quiet.on')}
      <div class="oa-inline-row"><div class="field oa-inline"><label for="oa-qfrom">${t('oa.from')}</label><input class="input" id="oa-qfrom" type="time" value="${cfg.quiet.from}" data-change="oaSet" data-path="quiet.from"></div>
      <div class="field oa-inline"><label for="oa-qto">${t('oa.to')}</label><input class="input" id="oa-qto" type="time" value="${cfg.quiet.to}" data-change="oaSet" data-path="quiet.to"></div></div>
      ${toggle('oa-qcrit', cfg.quiet.critical, t('oa.quietCritical'), 'quiet.critical')}<p class="muted small">${t('oa.quietHelp')}</p></div>
    <div class="oa-row">${toggle('oa-digest', cfg.digest.on, t('oa.digest'), 'digest.on')}
      <div class="field oa-inline"><label for="oa-dat">${t('oa.at')}</label><input class="input" id="oa-dat" type="time" value="${cfg.digest.at}" data-change="oaSet" data-path="digest.at"></div><p class="muted small">${t('oa.digestHelp')}</p></div>
  </div>` });
  const list = recent(repo, 30);
  const log = card({ title: t('oa.log'), icon: 'history', flush: true, actions: html`<button class="btn btn-sm" type="button" data-action="oaTest">${icon('send', 14)}${t('oa.test')}</button>`, body: list.length
    ? html`<div class="table-wrap"><table class="dt" id="oa-log"><thead><tr><th>${t('common.date')}</th><th>${t('oa.alert')}</th>${CHANNELS.map((c) => html`<th class="p2">${t(`oa.chShort.${c}`)}</th>`)}<th><span class="sr-only">${t('common.actions')}</span></th></tr></thead><tbody>
      ${list.map((a) => html`<tr><td class="nowrap small">${i18n.dateTime(a.at)}${a.quiet ? html`<br><span class="muted">${t('oa.wasQuiet')}</span>` : ''}</td><td>${a.link ? html`<a href="${a.link}">${alertText(app, a)}</a>` : alertText(app, a)}</td>
        ${CHANNELS.map((c) => { const d = a.deliveries.find((x) => x.channel === c); return html`<td class="p2"><span class="badge badge-${TONE[d?.status || 'off']}">${t(`oa.st.${d?.status || 'off'}`)}</span></td>`; })}
        <td><button class="btn btn-sm" type="button" data-action="oaPreview" data-id="${a.id}">${icon('eye', 14)}${t('oa.preview')}</button></td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('oa.none')}</div>` });
  return html`<div class="page-head"><div><h1>${t('nav.ownerAlerts')}</h1><div class="sub">${t('oa.sub')}</div></div></div>
  <div class="grid-2">${channels}<div class="stack">${kinds}${timing}</div></div>${log}`;
}

// Email and Viber text exactly as production would send them.
export function messages(app, a) {
  const { t, i18n } = app;
  const text = alertText(app, a);
  const url = `${location.origin}${location.pathname}${a.link || '#/'}`;
  return {
    subject: `[SolarOps] ${text}`,
    email: [text, `${t('oa.mail.when')}: ${i18n.dateTime(a.eventAt || a.at)}`, `${t('oa.mail.open')}: ${url}`, '', t('oa.mail.footer')].join('\n'),
    viber: `SolarOps: ${text}\n${url}`,
  };
}

const setPath = (path, value) => path.split('.').reverse().reduce((acc, k) => ({ [k]: acc }), value);

export const actions = {
  async oaPermit(app) {
    if (typeof Notification === 'undefined') return;
    const r = await Notification.requestPermission();
    app.toast(app.t(r === 'granted' ? 'oa.push.granted' : 'oa.push.notGranted'), r === 'granted' ? undefined : 'err');
    app.renderMain();
  },
  oaTest(app) {
    const r = app.run('alerts.test', {});
    if (r.ok) app.toast(app.t('oa.testSent'));
    app.renderMain();
  },
  async oaPreview(app, el) {
    const { t } = app;
    const a = app.repo.get('ownerAlerts', el.dataset.id);
    if (!a) return;
    const m = messages(app, a);
    const cfg = alertSettings(app.settings());
    await app.form({ title: t('oa.preview'), submitLabel: t('oa.close'), body: html`
      <h3 class="section-title small">${t('oa.ch.email')} · ${cfg.email || t('oa.noAddress')}</h3><div class="oa-mail"><div class="oa-mail-subj">${m.subject}</div><pre>${m.email}</pre></div>
      <h3 class="section-title small">${t('oa.ch.viber')} · ${cfg.viberPhone || t('oa.noAddress')}</h3><div class="oa-viber"><pre>${m.viber}</pre></div>
      <p class="muted small">${t('oa.previewNote')}</p>` });
  },
  oaSet(app, el) {
    const v = el.type === 'checkbox' ? el.checked : el.dataset.num ? Number(el.value) : el.value;
    const r = app.run('alerts.setRules', { rules: setPath(el.dataset.path, v) });
    if (r.ok) app.toast(app.t('oa.saved'));
    app.renderMain();
  },
};
