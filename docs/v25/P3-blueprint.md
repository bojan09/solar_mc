# Implementation Plan — V2.5 P3 Electrical Diagram Integration

**Status:** Approved for execution 2026-12-04 (decisions agreed with the phase plan; the PDF limit below is stated openly).

## What we are building
In-app viewing of existing electrical diagrams with zoom and pan, equipment markers that open real records, maintenance information next to each marker, and the reverse view (which diagrams show this equipment). Diagrams stay documents, so versions, access roles and links to sites, blocks and stations already work.

## Language
- **Diagram:** a document of kind electrical diagram, single-line, drawing or layout.
- **Marker (hotspot):** a point on one version of a diagram that references a real position or unit by id. Coordinates are fractions (0–1) of the drawing, so they survive resizing.
- **Viewable:** a PNG, JPEG or WebP image, or a DXF drawing. A PDF is shown in the browser's own viewer.

## Decisions
1. Markers are stored on the document record (`hotspots: [{id, x, y, label, targetType, targetId, note}]`), one list per version. A new version starts with a copy marked `carried` so the old version keeps its own markers and the user re-checks the new ones. No new collection; migration v19 only adds `hotspots: []`.
2. Actions `doc.hotspotAdd`, `doc.hotspotUpdate`, `doc.hotspotRemove` (same capabilities as editing the document; at most 300 markers per version; targets must exist; only viewable diagram kinds). Audited and append-only history comes from the application audit log.
3. Viewer component: zoom (wheel, buttons, pinch), pan (drag, keyboard), fit, reset; DXF is drawn as SVG by the existing converter and images as-is. Markers are drawn as an overlay; selecting one shows identification, status, open work orders, open faults, next planned maintenance and the latest inspection, with links to the profile (stations open the station page).
4. Edit mode (Owner and Technician): add a marker by clicking the drawing and choosing the position or asset ID, drag to move, edit or remove. Viewers see markers read-only.
5. PDFs: shown in the page with the browser's viewer (its own zoom), no overlay (the browser does not expose page coordinates). Their equipment references are listed in a table under the viewer, which gives the same links without an overlay. Rendering PDFs to a canvas would need a large vendored library; not done in this phase.
6. Reverse view: station and unit profiles list diagrams that mark them and open the viewer centred on the marker.
7. Out of scope: drawing or editing diagrams, electrical calculations, live data, automatic recognition of symbols.

## Risks
- Large DXF files: the converter already limits entities; the viewer shows a notice when the drawing was truncated.
- Marker precision on phones: markers have a 44 px touch target and a list of markers sits under the drawing.
- A marker whose target was removed shows as "record not found" and can be deleted.

## Steps
1. Domain `diagrams.js` (marker info, reverse lookup) and actions; migration v19.
2. Viewer component, document page integration, station and unit documentation tabs, i18n.
3. Unit and browser tests; completion report; commit.

## Success criteria
- Upload an image or DXF diagram, link it to a site and a station, open it in the viewer, zoom and pan.
- Add markers to an inverter and a station; clicking opens the profile and shows work orders and faults.
- A new version keeps the old version's markers and starts with carried copies.
- Technicians can edit markers, viewers cannot; direct actions are refused without permission.
- `npm test` and `npm run test:e2e` pass; no overflow on a phone.
