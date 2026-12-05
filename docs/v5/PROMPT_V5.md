# Solar Asset & Maintenance Management System
## V5 — UI/UX Redesign Prototype Master Prompt

**Release:** V5 Design & UX Prototype  
**Purpose:** Redesign the existing solar asset-management prototype so it feels as clear, familiar, and usable as Fleetio while retaining the full solar-specific product scope.  
**Design reference:** Fleetio's professional asset-management experience: light interface, left sidebar navigation, practical tables, strong search/filter patterns, structured asset profiles, and contextual actions.  
**Primary language:** Macedonian. **Secondary language:** English.

## 1. Mission

You are the senior product designer, UX architect, frontend engineer, accessibility specialist, and QA lead.

Build **V5, a dedicated UI/UX redesign prototype** for the existing Solar Asset & Maintenance Management System.

The current product contains many capabilities, but presenting too many modules at the same navigation level makes it feel complicated. V5 must reduce cognitive load, clarify navigation, improve consistency, and make common tasks easy to discover.

This is a **design and interaction redesign**, not a new product definition and not a reduction of capabilities. Preserve the established solar asset-management scope and important workflows from previous versions. Simplify how users find and use those capabilities. Advanced features remain available in appropriate contextual locations or secondary navigation.

Do not merely reskin existing screens. Reconsider the information architecture, page hierarchy, navigation, density, labels, forms, tables, empty states, and interaction patterns.

## 2. Mandatory first step: inspect V4

Before changing anything:

1. Inspect the complete existing repository and identify the current V4 structure.
2. Review routes/pages, reusable components, styles, navigation, data models, sample data, interactions, and responsive behavior.
3. Run the existing prototype and inspect actual screens at desktop and mobile sizes.
4. Identify UX issues, duplicate patterns, inconsistent components, overloaded pages, dead controls, and navigation complexity.
5. Preserve working business logic, data relationships, and existing functionality wherever possible.
6. Prepare a concise redesign map: current experience → proposed experience → functionality preserved or relocated.

Do not assume the project structure or framework. Continue with the technology already used unless there is a clear reason to change it. Do not rewrite working functionality merely to change its code style.

If the V4 source is unavailable, stop and request the repository or source files. Do not fabricate an inspection report.

## 3. Product identity and design direction

The product is a professional **solar asset and maintenance management platform**. It is not primarily an electricity-production monitoring dashboard.

Use Fleetio as the principal UX reference for:
- Professional business-software layout.
- Light, calm interface.
- Left sidebar navigation.
- Clear page titles and breadcrumbs.
- Searchable, filterable data tables.
- Practical asset lists and detailed asset profiles.
- Contextual actions and predictable forms.
- Clear status indicators.
- Useful dashboards focused on operational actions.

Retain a distinct solar identity through terminology, equipment relationships, diagrams, and solar-specific workflows. Do not copy Fleetio branding or imply affiliation.

### Visual principles
- Light theme by default.
- Restrained neutral palette with a small number of purposeful accent colors.
- Use color primarily for status, priority, and meaningful feedback.
- Compact but comfortable spacing; avoid oversized cards and excessive empty space.
- Clear typography and strong hierarchy.
- Consistent icon style and sizing.
- Subtle borders and restrained shadows.
- Avoid glassmorphism, excessive gradients, flashy effects, oversized rounded cards, and decorative noise.
- Use charts only when they answer a real operational question.
- Use consistent component sizes, spacing, table density, forms, and status chips.

The interface should feel mature, reliable, practical, and easy to learn.

## 4. Core UX principles

### Progressive disclosure
Show the information needed for the current task first. Place advanced settings, technical metadata, and infrequent actions in tabs, expandable sections, detail panels, or contextual menus. Do not show every field and action at once.

### Task-first design
Organize pages around what users need to accomplish: find an asset; understand its condition; report a problem; create or update a work order; perform an inspection; review maintenance history; import or export equipment data; understand what needs attention.

### Consistency
Use the same interaction patterns for similar tasks. Lists should behave alike. Asset profiles should share a common structure. Forms, dialogs, confirmations, tabs, filters, and status changes should be predictable.

### Clear hierarchy
Every page should make it obvious where the user is, what the page is for, what information matters most, what the primary action is, and where secondary actions can be found.

### Role-aware simplicity
Employees see the tools relevant to their work. The owner/admin has management, configuration, approvals, imports, exports, and financial oversight. Do not expose admin-only actions to employees.

### Useful feedback
Provide clear loading, success, error, validation, empty, and confirmation states. Never leave a user uncertain whether an action worked.

## 5. Navigation and information architecture

Use a **Fleetio-style left sidebar** with a clean light appearance. Organize it into a small number of meaningful groups. Do not display every feature as a top-level item.

### Proposed primary navigation
1. **Почетна / Dashboard**
2. **Локации**
   - Sites
   - Blocks / Arrays
   - Site diagrams
3. **Опрема**
   - All equipment
   - Transformer stations
   - Inverters
   - Solar panels
   - Other equipment categories
4. **Одржување**
   - Work orders
   - Preventive maintenance
   - Inspections
5. **Залихи**
   - Inventory
   - Suppliers
   - Purchase orders
6. **Извештаи**
   - Reports and analytics
   - Costs
   - Activity / audit history

Place **QR management**, **Data Import & Export**, **Approvals**, **Notifications**, **Employees**, and **Settings** in appropriate contextual areas, admin tools, or the user/account menu. Do not make each one a permanent primary navigation item.

Navigation requirements:
- Collapsible sidebar with clear expanded and collapsed states.
- Text labels and consistent icons when expanded.
- Tooltips or accessible labels when collapsed.
- Clear active-page indication.
- Nested navigation only where it improves orientation.
- Preserve the current page when expanding/collapsing navigation.
- On smaller screens, use a usable drawer or compact navigation pattern.
- Keep the sidebar appropriately narrow.
- Keep global search, notifications, language selector, and user menu in a consistent top header.
- Show unread notification counts only when relevant.

The exact labels may be refined after inspecting V4, but navigation must remain compact and understandable.

## 6. Dashboard redesign

The dashboard should answer: **What needs attention, and what should I do next?**

Do not create a wall of metric cards.

Prioritize:
- Open and overdue work orders.
- Equipment not operational or in maintenance.
- Preventive maintenance due soon or overdue.
- Pending owner approvals.
- Failed or upcoming inspections.
- Low-stock items, where relevant.

Secondary portfolio context may include:
- Number of sites, blocks, transformer stations, inverters, and solar panels.
- Equipment status distribution.
- Maintenance cost summary over a selected period.

Dashboard requirements:
- Use a small number of meaningful summary metrics.
- Give urgent items visual priority without making the whole dashboard look alarming.
- Use compact lists for actionable items.
- Link each item to the relevant record or workflow.
- Allow company-wide and site-level context.
- Avoid live power output and production-monitoring metrics unless a verified monitoring integration exists.
- All numbers derive from prototype data and update when records change.
- Provide a useful empty/first-time dashboard state.

## 7. Consistent page templates

Create reusable page patterns instead of designing every module independently.

### List page
Use for equipment, sites, work orders, inspections, inventory, suppliers, and collections.

Include:
- Page title and short description where useful.
- One clear primary action.
- Search.
- Relevant filters.
- Table or list with readable columns.
- Sorting and pagination or progressive loading where appropriate.
- Bulk actions only when useful.
- Clear empty and no-results states.
- Row click or explicit action to open details.
- Secondary actions in a contextual menu.

Do not show every possible field as a table column. Open the record for detail.

### Detail page
Use a consistent layout for sites, blocks, transformer stations, inverters, panels, and other assets.

Include:
- Breadcrumbs.
- Name, identifier, equipment type, and status.
- Primary contextual actions.
- Compact overview of important information.
- Relevant tabs/sections for Overview, Technical details, Connected equipment, Work orders, Maintenance, Inspections, Documents, Costs, and History / activity.

Only show tabs relevant to that equipment type. Do not overwhelm users with empty or irrelevant tabs.

### Forms
- Group fields by meaning.
- Keep forms short by default.
- Use progressive sections for advanced or optional fields.
- Clearly distinguish required and optional fields.
- Use safe defaults.
- Validate inline and explain how to fix errors.
- Confirm destructive or high-impact actions.
- Preserve entered data if validation fails.

Use drawers or compact dialogs for previews and lightweight actions. Use full pages for complex workflows; do not squeeze multi-step workflows into tiny dialogs.

## 8. Solar-specific domain must remain intact

Do not simplify away the solar data model.

Support:
- Organization
- Sites
- Blocks / arrays
- Transformer stations
- Inverters
- MPPT inputs
- Strings
- Solar panels
- Other relevant electrical and site equipment

The topology must remain flexible. Do not assume every installation has the same hierarchy or that every inverter has the same number of MPPTs, strings, or panels.

An inverter may be associated with approximately 150–200 panels in the owner's typical installations. Support large equipment collections without making them unwieldy.

Equipment relationships must be visible when relevant, but should not dominate every page. Use concise relationship summaries with links to related records.

### Equipment profiles
Present the most important information first:
- Name / identifier.
- Equipment type and status.
- Site and location.
- Manufacturer, model, and serial number where applicable.
- Key technical specifications.
- Connected equipment.
- Current work or maintenance state.

Advanced details, documents, costs, lifecycle history, and full technical metadata belong in organized sections or tabs.

### QR codes
Preserve unique, permanent QR identities for blocks, transformer stations, inverters, and supported individual panels. QR identity must use an immutable internal identifier, not a changeable name or serial number.

QR actions should be available in the relevant asset profile and admin QR manager. Avoid making QR management a distracting primary navigation destination.

## 9. Diagrams and electrical relationships

Diagrams are a core solar capability and must remain easy to find from a site or relevant equipment profile.

Support the established direction:
- View site layouts and electrical diagrams.
- Navigate from a site to blocks, transformer stations, inverters, and connected equipment.
- Select a diagram element to open its asset profile.
- Show equipment status where meaningful.
- Zoom and pan.
- Provide clear controls for returning to the site overview.
- Keep diagram editing and advanced tools separate from simple viewing.
- Support the future direction of importing drawings and electrical data from FusionSolar exports, Excel, PDF, and DXF.

Do not imply all diagram data can always be extracted automatically. Imported data must be reviewed and validated.

## 10. Maintenance workflows

Keep work orders central and easy to use.

### Work orders
The list should prioritize work order number, asset, site, issue, priority, assignee, status, and due/updated information.

The detail page should clearly separate:
- Problem reported.
- Assignment and status.
- Work performed.
- Findings and comments.
- Parts and labor.
- Attachments.
- Completion report.
- Linked equipment history.

Make common actions obvious: create, assign, update status, add findings, and complete. A meaningful completion note remains required.

### Preventive maintenance
Present upcoming, due, and overdue maintenance in a clear schedule/list. Keep recurring rules and templates in a secondary management area rather than exposing all configuration on the everyday maintenance screen.

### Inspections
Make starting and completing an inspection straightforward. Keep templates and advanced configuration in admin settings. Display failed items and follow-up actions clearly.

## 11. Inventory and purchasing

Keep day-to-day inventory practical:
- Searchable parts list.
- Stock quantity and minimum level.
- Clear low-stock state.
- Part details and movement history.
- Quick receiving and issuing actions.

Group suppliers and purchase orders under inventory/procurement rather than making them unrelated top-level destinations.

Keep financial and supplier details permission-aware.

## 12. Import and export — owner/admin only

The owner/admin is the only role allowed to import equipment. Make importing a guided workflow, not a complicated technical screen.

### Supported source types
- FusionSolar exports.
- Excel / CSV files.
- PDF files.
- DXF files where supported by the prototype import demonstration.

Allow multiple files to be uploaded together, including complementary files such as a spreadsheet with serial numbers and a PDF with the electrical drawing.

### Import workflow
1. Select a site or allow the system to identify it where possible.
2. Upload one or more source files.
3. Review extracted equipment and relationships.
4. Show validation results, duplicate serial numbers, missing values, uncertain relationships, and conflicts.
5. Allow the admin to correct or map fields.
6. Present a final summary of records to create, update, skip, or flag.
7. Require explicit admin confirmation.
8. Automatically create validated equipment profiles and permanent QR identities.
9. Show an import completion report.

Never invent missing equipment relationships. Mark uncertain information for review.

### Export and backup
Provide owner/admin export tools for:
- Entire equipment database.
- Selected sites, blocks, equipment types, or assets.
- Equipment technical details and electrical relationships.
- Excel-compatible exports.
- PDF reports or equipment registers.
- Complete data backup where supported by the prototype.

Explain the export scope before generating it. Keep export tools discoverable but outside the everyday primary workflow.

Employees must not see or use equipment import actions. Export permissions remain controlled by admin permissions.

## 13. Roles and permissions

Preserve the established two-role model:
- Owner / Admin.
- Employee.

All employees may access all sites and equipment, subject to configured permissions. Employees may perform permitted operational tasks, including creating work orders, updating work, and performing inspections. Employees cannot delete records.

Equipment import is owner/admin only. Equipment creation or replacement may require owner approval according to settings. The owner can configure permissions for uploads, inventory, purchases, financial visibility, reports, and other sensitive functions.

The UI must reflect permissions:
- Hide unavailable actions where appropriate.
- Explain restricted actions when context is needed.
- Enforce permissions in action handlers, not merely by hiding buttons.
- Provide a realistic role switcher for prototype demonstration.
- Do not clutter employee screens with owner-only administration.

## 14. Localization

Macedonian is the default and master language. English is secondary.

All navigation, buttons, forms, tables, statuses, notifications, validation, dialogs, empty states, and help text must be translated. Provide a clear language switcher and save the selected preference.

Switching languages must not change equipment data, serial numbers, model names, or source technical values. Use consistent Macedonian terminology. Avoid mixed-language labels except technical terms conventionally retained. Ensure longer Macedonian labels do not clip.

## 15. Responsive and field usability

The application must work on desktop, tablet, and mobile.

**Desktop:** full Fleetio-style left sidebar, consistent top header, efficient tables and detail pages.

**Tablet:** collapsible sidebar, sensible column prioritization, comfortable touch targets.

**Mobile:** drawer or compact navigation; prioritize QR entry, asset lookup, fault reporting, work order viewing/updating, and inspection completion. Do not squeeze desktop tables into unreadable layouts. Use stacked cards or focused list rows where appropriate. Make forms touch-friendly and critical actions reachable.

## 16. Accessibility

Apply practical accessibility standards:
- Keyboard-accessible navigation and controls.
- Visible focus states.
- Semantic headings and labels.
- Sufficient contrast.
- Status must not rely on color alone.
- Accessible names for icon-only buttons.
- Clear validation messages.
- Respect reduced-motion preferences.
- Touch targets suitable for mobile.

Use plain, understandable language. Technical terminology belongs where it helps identify equipment or complete specialist tasks.

## 17. Prototype data and realistic demonstrations

Preserve existing V4 data where practical. Otherwise create coherent, interconnected sample data:
- Multiple sites and blocks.
- Transformer stations.
- Inverters with realistic relationships.
- MPPTs and strings for selected inverters.
- A large panel collection.
- Different equipment statuses.
- Work orders in different states.
- Upcoming and overdue maintenance.
- Inspections and failed inspection examples.
- Inventory and low-stock examples.
- Suppliers and purchase orders.
- Pending approvals.
- Costs and lifecycle events.
- Notifications and activity history.
- Import preview with duplicate, missing, and uncertain-data examples.
- Export preview and completion state.

Use realistic Macedonian site names and Macedonian interface labels. Keep serial numbers and technical specifications plausible but clearly fictional.

## 18. Required end-to-end interactions

V5 must be interactive, not a static visual mockup.

Demonstrate:
1. User opens the dashboard and identifies an overdue work order.
2. User opens a site and navigates to one of its inverters.
3. User views connected equipment and opens a panel profile.
4. Employee reports a faulty inverter and creates a work order.
5. Admin assigns the work order.
6. Employee updates findings and completes the work order with a completion note.
7. Employee performs an inspection and records a failed item.
8. Admin reviews and approves an equipment replacement request.
9. Admin opens Data Import, uploads sample files, reviews validation, confirms import, and sees created equipment and QR identities.
10. Admin exports the full equipment register or a filtered site-level export.
11. User changes language from Macedonian to English and back.
12. User switches roles and sees the appropriate permission-aware experience.

Every visible major control must have a meaningful behavior. Avoid dead buttons, decorative controls that imply functionality, and disconnected screens.

## 19. Design system

Create a coherent design system before polishing individual pages.

Define reusable color tokens, typography scale, spacing scale, borders and radii, shadows, buttons, inputs, selects, tables, status badges, tabs, breadcrumbs, side navigation, dropdown menus, drawers, dialogs, toasts, alerts, empty states, loading states, pagination, and filter controls.

Use components consistently. Primary actions should be clear. Secondary and destructive actions should be differentiated. Destructive actions require confirmation.

## 20. Testing and acceptance criteria

### UX acceptance
- A new user can identify main navigation areas without being overwhelmed.
- Common tasks are discoverable without opening many unrelated modules.
- Advanced functionality remains available but does not dominate everyday screens.
- Dashboard prioritizes actions rather than decorative metrics.
- Similar pages use consistent layouts and interactions.
- Equipment profiles remain readable despite complex technical data.
- Employees do not see owner-only import and administration workflows.
- Macedonian is complete and is the default language.
- Desktop, tablet, and mobile layouts are usable.

### Functional acceptance
- Navigation works across all major sections.
- Search, filters, sorting, and pagination work where shown.
- List rows open the correct details.
- Forms validate and save.
- Work order and inspection flows work.
- Role permissions are enforced in interactions.
- Import preview, validation, approval, and completion are demonstrable.
- Export actions generate a meaningful prototype output or clearly simulated result.
- Language switching works and persists.
- No major visible control is dead.
- Existing data relationships and business rules are preserved.

### QA
Test major flows at desktop and mobile widths. Check clipping, horizontal overflow, broken layouts, inconsistent spacing, unreadable tables, and console errors. Do not claim tests or device checks that were not performed.

## 21. Implementation sequence

1. Inspect V4 and document the current experience.
2. Identify navigation and UX problems.
3. Propose V5 information architecture and page map.
4. Establish design system and application shell.
5. Redesign dashboard and global navigation.
6. Build reusable list, detail, and form patterns.
7. Apply patterns to sites, equipment, work orders, maintenance, inspections, inventory, reports, and admin workflows.
8. Redesign diagram entry and equipment relationship presentation.
9. Build owner-only import/export experience.
10. Complete localization and responsive behavior.
11. Test end-to-end journeys and polish inconsistencies.

Preserve the current repository's working structure and functionality. Do not remove a feature because it is not in the primary sidebar; relocate it to an appropriate contextual or administrative area.

## 22. Final deliverable

Deliver a cohesive V5 UI/UX prototype that looks and behaves like a polished Fleetio-inspired solar asset-management platform.

It should feel familiar to users of professional asset-management software, be clearly designed for solar installations and electrical equipment, make common tasks simple, keep complex technical capabilities organized and accessible, reduce visual and navigational overload, work across desktop/tablet/mobile, and use Macedonian by default with English as secondary.

**The V5 success measure is not how many features are visible at once. It is how easily users can find the right feature and complete their task.**
