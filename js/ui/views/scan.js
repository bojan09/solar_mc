import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { extractId, qrHash, resolveQr } from '../../domain/qr.js';
import * as H from '../../domain/hierarchy.js';
import { myActiveWoAt } from '../../domain/workbench.js';

let stream = null;
let raf = null;
function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  stream?.getTracks().forEach((tr) => tr.stop());
  stream = null;
}
if (typeof window !== 'undefined') window.addEventListener('hashchange', stop);

function go(app, raw) {
  const id = extractId(raw);
  const r = resolveQr(app.repo, id);
  if (!r) { app.toast(app.t('scan.notFound'), 'err'); return; }
  stop();
  // V2.11: a unit or position with my active WO opens that WO.
  const wo = myActiveWoAt(app.repo, app.user?.id, r);
  if (wo) { app.toast(app.t('wb.openedYourWo', { number: wo.number })); app.navigate(`#/work-orders/${wo.id}`); return; }
  app.navigate(qrHash(id));
}

export const title = (app) => app.t('scan.title');

export function render(app) {
  const { repo, t } = app;
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  const invs = H.subtree(repo, null).filter((p) => p.kind === 'inverter').slice(0, 3);
  const samples = [...invs.map((p) => [p.id, p.code]), ...invs.slice(0, 2).map((p) => { const e = H.currentEquipment(repo, p.id); return [e.assetCode || e.id, e.assetCode || e.serial]; })];
  return html`<div class="page-head"><div><h1>${t('scan.title')}</h1><div class="sub">${t('scan.sub')}</div></div></div>
  <div class="grid-2">
    ${card({ title: t('scan.camera'), icon: 'camera', body: supported
      ? html`<video class="scan" id="scan-video" playsinline muted></video><div class="btn-row"><button class="btn btn-primary" type="button" data-action="camera">${icon('camera', 16)}${t('scan.camera')}</button><button class="btn" type="button" data-action="stopCamera">${t('scan.stop')}</button></div>`
      : html`<p class="muted">${t('scan.unsupported')}</p>` })}
    ${card({ title: t('scan.manual'), icon: 'qr-code', body: html`<form class="stack" data-submit="manual"><label class="sr-only" for="scan-code">${t('scan.manual')}</label><input class="input" id="scan-code" name="code" autocomplete="off" placeholder="INV-000001 / https://…#/q/…"><div><button class="btn btn-primary" type="submit">${t('scan.go')}</button></div></form>
      <h3 class="section-title small">${t('scan.demo')}</h3><div class="demo-list">${samples.map(([id, label]) => html`<button class="btn btn-sm" type="button" data-action="simulate" data-id="${id}">${icon('qr-code', 14)}<span class="mono">${label}</span></button>`)}</div>` })}
  </div>`;
}

export const actions = {
  async camera(app) {
    try {
      stop();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = document.getElementById('scan-video');
      video.srcObject = stream;
      await video.play();
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!stream) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length) { go(app, codes[0].rawValue); return; }
        } catch { /* frame not ready */ }
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch { stop(); app.toast(app.t('scan.cameraError'), 'err'); }
  },
  stopCamera() { stop(); },
  manual(app, form) { go(app, new FormData(form).get('code')); },
  simulate(app, el) { go(app, el.dataset.id); },
};
