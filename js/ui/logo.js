import { raw } from './html.js';

// SolarOps mark: sun rising over a solar panel with a swoosh (brand colours, works on light and dark backgrounds).
export const logoMark = (size = 28) => raw(`<svg class="logo-mark" width="${Math.round(size * 64 / 56)}" height="${size}" viewBox="0 0 64 56" aria-hidden="true" focusable="false">
  <g fill="none" stroke="#F5A524" stroke-width="4" stroke-linecap="round"><path d="M22 27a10 10 0 0 1 20 0"/><path d="M32 5v6M17.5 11l4 4.4M46.5 11l-4 4.4M10 22.5l5.8 2M54 22.5l-5.8 2"/></g>
  <path d="M15 31h37l-8 15H7z" fill="#1E7BE0"/><path d="M24.5 31l-8 15M34 31l-8 15M43.5 31l-8 15M11 38.5h37" stroke="#fff" stroke-width="1.6" stroke-opacity=".85"/>
  <path d="M4 51c16 4 38 0 54-21" fill="none" stroke="#1565C0" stroke-width="3.2" stroke-linecap="round"/></svg>`);
