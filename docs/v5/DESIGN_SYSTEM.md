# V5 design system (SolarOps)

Source of truth: `css/tokens.css` (tokens), `css/components.css` (components), `css/layout.css` (shell).

## Tokens
- **Colour (light, default):** background `#F8FAFC`, surface `#FFFFFF`, surface-2 `#F1F5F9`, border `#E2E8F0`, text `#0F172A` / `#475569` / `#64748B`, primary `#0369A1` (actions, links, focus), brand `#F59E0B` (logo only). Status: ok, warn, danger, info, neutral (+ soft backgrounds). Colour is used for status and actions only; every status also carries an icon or text.
- **Themes:** light (default), dark, sunlight (high contrast) — chosen in the globe menu, remembered per device.
- **Type:** Fira Sans 14px base; scale xs .8 / sm .867 / md .933 / lg 1.067 / xl 1.333 / 2xl 1.6 rem. Mono (Fira Code) for codes, serials, numbers in tables.
- **Spacing:** 4 / 8 / 12 / 16 / 20 / 24 / 32. **Radius:** 6 / 10 / full. **Shadow:** one subtle level for cards, one for dialogs/menus.
- **Motion:** 180 ms ease-out; disabled by prefers-reduced-motion.

## Shell
Light sidebar (240 px) with six areas — Почетна, Локации, Опрема, Одржување, Залихи, Извештаи — each folds; the area of the current page opens by itself. Desktop can collapse to a 64 px icon rail (flyout on hover/focus). Header: search, notifications, help, language/theme, user menu (Administration for the Owner). Phone: drawer + bottom bar (Home, My work, Scan QR, Report fault, More).

## Page templates
- **List:** page head (title, one-line purpose, one primary action) → filter chips / selects → table (`dataTable`): search, sort, pagination, `priority` columns hidden on narrower screens, `rowHref` makes the whole row open the record. Phone: rows become compact cards.
- **Detail:** breadcrumbs → title (code) + type chip + status chips → up to three visible actions, the rest in "More actions" (phone: the main action + More) → tabs relevant to the record type → cards.
- **Form (`formDialog`):** fields grouped by `section`; optional fields marked `advanced` sit in a closed "More options" group; required fields marked *; errors appear under the field, the first invalid field is focused, its group opens.
- **Hub:** card grid of destinations with a one-line description (Administration, Reports).

## Components
Buttons (primary, default, ghost, danger, icon), inputs/selects (≥40 px; 16 px font on phone), badges/status chips (icon + text), tabs (scrollable, position kept), breadcrumbs, cards, data table, dropdown menus, dialogs, toasts (aria-live), empty states, filter chips, tree (plant structure).
