import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { extractId, qrHash, resolveQr } from '../../domain/qr.js';
import * as H from '../../domain/hierarchy.js';
import { myActiveWoAt } from '../../domain/workbench.js';

let stream = null;
let raf = null;
let timer = null;
let torchOn = false;
function stop() {
  if (raf) cancelAnimationFrame(raf);
  if (timer) clearTimeout(timer);
  raf = null; timer = null; torchOn = false;
  stream?.getTracks().forEach((tr) => tr.stop());
  stream = null;
  document.querySelector('.scan-box')?.classList.remove('is-live');
  const tb = document.querySelector('[data-action="torch"]');
  if (tb) tb.hidden = true;
}
if (typeof window !== 'undefined') window.addEventListener('hashchange', stop);

// V5.2 decoder: the browser's BarcodeDetector where it reads QR (Android Chrome), otherwise the vendored jsQR (iPhone, Firefox).
let jsqrLoading = null;
function loadJsQr() {
  if (globalThis.jsQR) return Promise.resolve(globalThis.jsQR);
  jsqrLoading ??= new Promise((ok, fail) => {
    const sc = document.createElement('script');
    sc.src = 'js/vendor/jsQR.js';
    sc.onload = () => (globalThis.jsQR ? ok(globalThis.jsQR) : fail(new Error('jsQR missing')));
    sc.onerror = () => { jsqrLoading = null; fail(new Error('jsQR not loaded')); };
    document.head.appendChild(sc);
  });
  return jsqrLoading;
}
async function nativeDetector() {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const formats = await window.BarcodeDetector.getSupportedFormats?.();
    if (formats && !formats.includes('qr_code')) return null;
    return new window.BarcodeDetector({ formats: ['qr_code'] });
  } catch { return null; }
}
// One reader for video frames and photos: returns the decoded text or null.
async function makeReader() {
  const det = await nativeDetector();
  if (det) return async (src) => { const c = await det.detect(src); return c[0]?.rawValue || null; };
  const jsQR = await loadJsQr();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return async (src) => {
    const w = src.videoWidth || src.naturalWidth || src.width; const h = src.videoHeight || src.naturalHeight || src.height;
    if (!w || !h) return null;
    const k = Math.min(1, 800 / Math.max(w, h)); // downscale: fast enough for phones, plenty for a label
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data || null;
  };
}
const cameraErrorKey = (e) => (e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'scan.denied' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'scan.noCamera' : 'scan.cameraError');

function go(app, raw) {
  const id = extractId(raw);
  const r = resolveQr(app.repo, id);
  if (!r) { app.toast(app.t('scan.notFound'), 'err'); return; }
  stop();
  try { navigator.vibrate?.(60); } catch { /* not supported */ }
  // V2.11: a unit or position with my active WO opens that WO.
  const wo = myActiveWoAt(app.repo, app.user?.id, r);
  if (wo) { app.toast(app.t('wb.openedYourWo', { number: wo.number })); app.navigate(`#/work-orders/${wo.id}`); return; }
  app.navigate(qrHash(id));
}

export const title = (app) => app.t('scan.title');

export function render(app) {
  const { repo, t } = app;
  const hasCamera = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const secure = typeof window === 'undefined' || window.isSecureContext;
  const invs = H.subtree(repo, null).filter((p) => p.kind === 'inverter').slice(0, 3);
  const samples = [...invs.map((p) => [p.id, p.code]), ...invs.slice(0, 2).map((p) => { const e = H.currentEquipment(repo, p.id); return [e.assetCode || e.id, e.assetCode || e.serial]; })];
  const photo = html`<label class="btn scan-photo">${icon('image', 16)}${t('scan.photo')}<input type="file" accept="image/*" capture="environment" data-change="scanPhoto" hidden></label>`;
  const cameraBody = hasCamera && secure
    ? html`<div class="scan-box"><video class="scan" id="scan-video" playsinline muted></video><div class="scan-frame" aria-hidden="true"></div><p class="scan-hint">${t('scan.hint')}</p></div>
      <div class="btn-row"><button class="btn btn-primary" type="button" data-action="camera">${icon('camera', 16)}${t('scan.camera')}</button><button class="btn" type="button" data-action="torch" hidden aria-pressed="false">${icon('sun', 16)}${t('scan.torch')}</button><button class="btn" type="button" data-action="stopCamera">${t('scan.stop')}</button>${photo}</div>
      <p class="muted small" id="scan-msg" role="status" aria-live="polite"></p>`
    : html`<p class="muted">${t(secure ? 'scan.unsupported' : 'scan.insecure')}</p><div class="btn-row">${photo}</div><p class="muted small" id="scan-msg" role="status" aria-live="polite"></p>`;
  return html`<div class="page-head"><div><h1>${t('scan.title')}</h1><div class="sub">${t('scan.sub')}</div></div></div>
  <div class="grid-2">
    ${card({ title: t('scan.camera'), icon: 'camera', body: cameraBody })}
    ${card({ title: t('scan.manual'), icon: 'qr-code', body: html`<form class="stack" data-submit="manual"><label class="sr-only" for="scan-code">${t('scan.manual')}</label><input class="input" id="scan-code" name="code" autocomplete="off" placeholder="INV-000001 / https://…#/q/…"><div><button class="btn btn-primary" type="submit">${t('scan.go')}</button></div></form>
      <h3 class="section-title small">${t('scan.demo')}</h3><div class="demo-list">${samples.map(([id, label]) => html`<button class="btn btn-sm" type="button" data-action="simulate" data-id="${id}">${icon('qr-code', 14)}<span class="mono">${label}</span></button>`)}</div>` })}
  </div>`;
}

const say = (text) => { const m = document.getElementById('scan-msg'); if (m) m.textContent = text || ''; };

export const actions = {
  async camera(app) {
    stop();
    say(app.t('scan.starting'));
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) { stop(); say(app.t(cameraErrorKey(e))); app.toast(app.t(cameraErrorKey(e)), 'err'); return; }
    let read;
    try { read = await makeReader(); } catch { stop(); say(app.t('scan.decoderError')); app.toast(app.t('scan.decoderError'), 'err'); return; }
    const video = document.getElementById('scan-video');
    if (!video || !stream) { stop(); return; }
    video.srcObject = stream;
    try { await video.play(); } catch { /* autoplay policies: frames still arrive */ }
    document.querySelector('.scan-box')?.classList.add('is-live');
    say(app.t('scan.hint'));
    const track = stream.getVideoTracks()[0];
    const tb = document.querySelector('[data-action="torch"]');
    if (tb && track?.getCapabilities?.().torch) tb.hidden = false;
    const tick = async () => {
      if (!stream) return;
      let text = null;
      try { if (video.readyState >= 2) text = await read(video); } catch { /* frame not ready */ }
      if (text) { go(app, text); return; }
      timer = setTimeout(() => { raf = requestAnimationFrame(tick); }, 120);
    };
    tick();
  },
  async torch(app, el) {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    torchOn = !torchOn;
    try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); el.setAttribute('aria-pressed', String(torchOn)); } catch { torchOn = false; el.hidden = true; }
  },
  stopCamera() { stop(); say(''); },
  async scanPhoto(app, el) {
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    say(app.t('scan.reading'));
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const read = await makeReader();
      const text = await read(img);
      if (text) go(app, text); else { say(app.t('scan.photoNone')); app.toast(app.t('scan.photoNone'), 'err'); }
    } catch { say(app.t('scan.photoNone')); app.toast(app.t('scan.photoNone'), 'err'); } finally { URL.revokeObjectURL(url); }
  },
  manual(app, form) { go(app, new FormData(form).get('code')); },
  simulate(app, el) { go(app, el.dataset.id); },
};
