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

## Completion report (2026-12-04)

**Implemented**
- **Markers:** documents carry `hotspots` per version (migration v19 adds an empty list). Actions `doc.hotspotAdd`, `doc.hotspotUpdate`, `doc.hotspotRemove` (same permission as editing documents; Owner and Technician; at most 300 per version; targets must exist; only current versions of diagram kinds). All three are audited.
- **Viewer** (document page): zoom (wheel, pinch, buttons, keys), pan (drag, arrows), fit and 100%; images and DXF drawings take positioned markers; markers are coloured by state (open fault, open work order, missing record) with a 44 px touch target. PDFs are shown by the browser and take references without a position (a table lists them).
- **Maintenance information:** selecting a marker shows identification, model, serial, status, open work orders and faults (links), next planned maintenance with overdue flag, latest inspection and a link to the profile (stations open the station page, units the unit page).
- **Edit mode:** click the drawing to add a marker by position code or asset ID, drag a marker to move it, edit or remove it from the list. Viewers see the viewer and the list but no editing.
- **Versions:** a new version starts with copies of the previous markers, flagged "Copied from earlier version" until someone edits them; earlier versions keep their own markers; only the current version can be edited.
- **Reverse view:** station, position and unit documentation tabs list diagrams that mark them and open the viewer on the marker.
- **Association with sites, blocks and stations** uses the existing document links; versions and access roles are unchanged.
- **Fix found on the way:** pointer capture swallowed clicks on markers; capture now starts only when a drag begins.

**Tested**
- 252 unit tests (new: view modes, add / move / edit / remove with every refusal, live maintenance info, versions and carried markers, formats, limit, reverse view with access roles, migration v19).
- Browser: diagram journey (zoom, mark station and inverter, open profiles, back from the station), technician edit, viewer read-only, PDF references, DXF drawing, carried markers, mouse wheel / pan / marker drag, Macedonian phone without overflow. The full suite (104 tests) passed before this phase; this phase ran the document, QR, station and integration suites (24 tests) plus the 5 new ones.

**Known limits**
- PDF diagrams cannot carry positioned markers; the browser draws the page, so only a reference list is possible without a large PDF-rendering library.
- Marker positions are fractions of the drawing; a redrawn version needs its carried markers checked by a person.
- DXF support is the existing reader (lines, polylines, arcs, circles, text, inserts); other entities are skipped.
- No drawing tools, calculations or live data, as agreed.
