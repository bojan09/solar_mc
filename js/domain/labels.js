// Label layouts (mm) and content (V2.13). Pure: used by the canvas renderer and tests.
import * as H from './hierarchy.js';
import { typeName } from './catalog.js';
import { tokenFor } from './qr.js';

export const LAYOUTS = {
  a4_24: { page: [210, 297], cols: 3, rows: 8, label: [70, 37], origin: [0, 0.5], gap: [0, 0] },
  a4_10: { page: [210, 297], cols: 2, rows: 5, label: [99.1, 57], origin: [5.9, 6], gap: [0, 0] },
  single_50x30: { page: [50, 30], cols: 1, rows: 1, label: [50, 30], origin: [0, 0], gap: [0, 0] },
};
export const LAYOUT_IDS = Object.keys(LAYOUTS);
export const perPage = (id) => LAYOUTS[id].cols * LAYOUTS[id].rows;

// Items → pages of slots { item, x, y, w, h } in mm (row-major).
export function paginate(items, layoutId) {
  const L = LAYOUTS[layoutId];
  if (!L) throw new Error('unknown layout');
  const n = perPage(layoutId);
  const pages = [];
  items.forEach((item, i) => {
    const k = i % n;
    if (k === 0) pages.push([]);
    const c = k % L.cols, r = Math.floor(k / L.cols);
    pages[pages.length - 1].push({ item, x: L.origin[0] + c * (L.label[0] + L.gap[0]), y: L.origin[1] + r * (L.label[1] + L.gap[1]), w: L.label[0], h: L.label[1] });
  });
  return pages;
}

// Text lines for a label. Title = asset ID (unit) or position code.
export function labelFor(repo, type, rec, { lang = 'mk', company = '', kindLabel = (k) => k } = {}) {
  if (type === 'equipment') {
    const m = repo.get('models', rec.modelId);
    const pos = H.currentPosition(repo, rec.id);
    const site = pos ? H.siteOf(repo, pos.id) : null;
    return {
      type, id: rec.id, token: tokenFor(type, rec), title: rec.assetCode || rec.serial,
      line1: `S/N ${rec.serial}`, line2: m ? `${m.manufacturer} ${m.model}` : '', line3: [site?.code, pos?.code].filter(Boolean).join(' · ') || typeName(repo.get('equipmentTypes', m?.typeId), lang) || '', company,
    };
  }
  const site = H.siteOf(repo, rec.id);
  const kind = rec.kind === 'device' ? typeName(repo.get('equipmentTypes', rec.typeId), lang) : kindLabel(rec.kind);
  return { type, id: rec.id, token: tokenFor(type, rec), title: rec.code, line1: kind, line2: rec.name, line3: site && site.id !== rec.id ? site.code : '', company };
}
