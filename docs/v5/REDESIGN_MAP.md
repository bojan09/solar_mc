# V5 — inspection of V4 and redesign map

## V4 as inspected (facts)
- Vanilla ES modules, hash router, 83 routes, 101 view files, single write path `dispatch`, IndexedDB. Tests: 406 unit, ~175 e2e.
- Sidebar: 7 groups, 42 entries (after the recent fold/regroup pass). Top bar: menu, search, bell, help, language, user.
- Theme follows the OS (dark on dark phones) → V5 wants light by default.
- Roles: **three** (Owner, Technician, Viewer) since V2.5; V5 text says "two-role model (Owner/Admin, Employee)". Conflict — see decisions.
- Import: guided wizard for CSV/XLSX (units, structure, stations, updates, links) + DXF diagram import. No PDF or FusionSolar-specific import; single file per run.
- Asset detail pages: site, block, station, position (inverter/MPPT/string/panel), unit. Tabs vary (unit has 9–10 tabs). Many action buttons (phone folds them now).
- Diagrams: viewer with zoom/pan exists on site/station/position.

## UX problems
1. Too many first-level destinations (42) incl. admin/V4 analytics next to daily work.
2. Detail pages: long tab rows, irrelevant/empty tabs, action walls.
3. Lists: inconsistent filters (chips vs selects vs tabs), some tables too wide.
4. Dashboard: long; mixes action items with portfolio stats.
5. Dark-by-OS theme contradicts the calm light business look.
6. Help/academy/news/support compete with work in the sidebar.

## Proposed IA (V5)
| Sidebar group | Contains | Moved here from |
|---|---|---|
| Почетна | Dashboard (attention list first, portfolio second) | dashboard, overview (as site filter) |
| Локации | Sites, Blocks, Plant structure, Diagrams (via site) | sites, structure |
| Опрема | All equipment, Transformer stations, Inverters, Panels, Catalogue | equipment, stations, catalog |
| Одржување | Work orders, Faults, Preventive, Inspections, Incidents | workOrders, faults, pm, inspections, incidents |
| Залихи | Inventory, Suppliers, Purchase orders (replenishment as tab) | supply group |
| Извештаи | Reports hub: reliability, costs, condition, warranty, downtime, activity | insights + V4 reports |

Not in the sidebar (still reachable):
- **Header**: search, notifications, language, help menu (KB, academy, news, support, tours), user menu.
- **User menu → Администрација** (Owner only): Employees, Roles & permissions, Approvals, Import, Export, Backups, Operations history, QR manager, Documentation, Data quality, Integrations, System, Readiness, Workload.
- **Contextual**: QR on every asset profile; Approvals also as a dashboard attention item; My work = technician home.

## Feature preservation
No route is removed. Every V4 route stays addressable; only its menu location changes. Tests guard that every route is reachable from a menu or a parent page.
