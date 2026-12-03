
# SOLAR ASSET & MAINTENANCE MANAGEMENT SYSTEM
# V2 — FINAL MASTER DEVELOPMENT PROMPT

## 1. PROJECT OBJECTIVE

Upgrade the existing V1 prototype into a fully functional Solar Asset & Maintenance Management System.

The application is internal company software used to manage and maintain solar plants that the company has installed.

The primary objective is to provide complete visibility and control over:

- Solar plants and installed equipment.
- Equipment quantities, locations and technical specifications.
- Blocks, inverters, MPPT channels, strings and individual panels.
- Physical equipment locations and electrical connectivity.
- Preventive and corrective maintenance.
- Faults, inspections and work orders.
- Technicians, assignments and maintenance schedules.
- Spare parts, warehouse inventory and equipment replacements.
- Maintenance history, costs and operational performance.

This is a maintenance and asset management platform.

DO NOT introduce CRM, sales pipelines, customer acquisition, quotations, sales contracts or sales project management.

---

# 2. DEVELOPMENT RULES

Before implementation:

1. Inspect the complete existing V1 application.
2. Review the architecture, database, components, routes, authentication and existing functionality.
3. Identify what is already implemented and what is missing.
4. Prepare a short implementation assessment.
5. Create a phase-by-phase development plan based on this prompt.

IMPORTANT:

- Preserve working V1 functionality.
- Extend existing components and architecture where appropriate.
- Do not rebuild functioning modules unnecessarily.
- Do not replace the existing technology stack without a compelling technical reason.
- Do not introduce unnecessary dependencies or paid infrastructure.
- Do not use mock functionality in place of real implementations.
- All buttons, forms, filters, actions and navigation must work.
- All modules must share consistent database relationships.
- Avoid duplicate records and disconnected data.
- Validate all user inputs.
- Implement proper loading, empty, error and success states.
- Maintain responsive layouts across desktop, tablet and mobile.
- Test every phase before proceeding.

Do not attempt to implement all 18 phases in one operation.

Complete each phase independently, verify it, and then proceed to the next.

---

# 3. PRODUCTION VISUALS — IMPORTANT CLARIFICATION

Actual solar plant visuals will be provided during the production stage.

These may include:

- Actual solar plant layouts.
- Physical block layouts.
- Electrical diagrams.
- Single-line diagrams.
- Equipment photographs.
- Technical drawings.
- Other site-specific visual documentation.

During V2 development:

1. Do not invent actual plant layouts or electrical configurations.
2. Do not generate fictional diagrams and present them as real installations.
3. Do not require actual production photographs or diagrams to complete V2.
4. Build the underlying functionality and data structures needed to support these materials.
5. Use neutral placeholders where a visual asset is not yet available.
6. Allow production visuals to be uploaded, replaced and associated with registered equipment later.
7. Make visual references linkable to plants, blocks, equipment and electrical connections.
8. Ensure actual production visuals can be integrated without restructuring the database.

The system must remain fully usable through structured data and hierarchy navigation even before production visuals are supplied.

Plant topology and electrical relationships must be implemented as real data, not simulated by static images.

---

# 4. LANGUAGE REQUIREMENTS

Macedonian is the master language.

Requirements:

- Application launches in Macedonian by default.
- English is available as a secondary language.
- All navigation, forms, notifications, dashboards, reports and system messages must support both languages.
- Language switching must work throughout the application.
- Store translation strings centrally.
- Avoid hardcoded interface text.
- Use natural, professional Macedonian terminology.
- Maintain consistent terminology across all modules.

---

# 5. V2 DEVELOPMENT PHASES

## V2.1 — Architecture & Application Foundation

Establish a reliable foundation for the entire system.

Implement:

- Application architecture review and improvements.
- Database structure and relationships.
- Authentication and session management.
- Global application state where required.
- Reusable UI components.
- Centralized validation and error handling.
- Language management.
- Theme management.
- Responsive application shell.
- Navigation and routing.
- Application-wide search foundation.
- Database migration strategy.

Ensure the architecture can support all subsequent modules without unnecessary restructuring.

## V2.2 — Company, Employees & Permissions

Build the internal company structure.

Implement:

- Employee management.
- Employee profiles.
- Departments and organizational structure.
- Employee activation and deactivation.
- Role-based permissions.
- Access control by module and action.
- Assignment of employees to maintenance responsibilities.
- Employee activity history.

Initial roles:

- Administrator.
- Management.
- Maintenance Manager.
- Maintenance Coordinator.
- Technician.
- Warehouse Manager.
- Viewer.

Permissions must be configurable and enforced on both frontend and backend.

## V2.3 — Solar Plant Management

Create the central solar plant registry.

Each plant should have:

- Plant name.
- Unique plant identification.
- Address and geographic coordinates.
- Installed capacity.
- DC capacity.
- AC capacity.
- Commissioning date.
- Operational status.
- Technical information.
- Plant photographs.
- Attached documentation.
- Assigned maintenance personnel.
- Plant equipment overview.

Support multiple solar plants managed by the same company.

Each plant must have its own equipment structure, maintenance history, documents and operational information.

Plant dashboards must calculate their information from registered equipment rather than hardcoded values.

## V2.4 — Plant Topology & Electrical Asset Mapping

This is one of the most important modules in the entire application.

Build a flexible digital representation of each solar plant.

### A. Equipment hierarchy

Example:

Solar Plant
- Block A
  - Inverter 01
    - MPPT 01
      - String 01
        - Panel 001
        - Panel 002
        - Additional panels
      - String 02
    - MPPT 02
  - Inverter 02
- Block B
- Additional blocks and equipment.

Support variable configurations. Do not assume every plant has the same structure or equipment quantities.

### B. Additional electrical equipment

Support:

- Transformers.
- Combiner boxes.
- DC protection equipment.
- AC protection equipment.
- Switchgear.
- Energy meters.
- Monitoring devices.
- Weather stations.
- Communication equipment.
- Other configurable equipment types.

### C. Three separate data relationships

The system must distinguish between:

1. Asset structure — how equipment is grouped.
2. Physical structure — where equipment is physically located.
3. Electrical connectivity — how equipment is electrically connected.

These relationships must be independently maintained and connected through asset records.

Do not assume physical parent-child relationships always represent electrical connectivity.

### D. Interactive plant navigation

Implement three visualization modes, designed to accept production visuals later:

- Hierarchy view: expandable plant, block and equipment structure.
- Physical layout: visual representation of equipment locations.
- Electrical diagram: representation of actual registered electrical connections.

During V2, these must function using registered data and neutral placeholders where actual visuals are unavailable.

Selecting an asset should open its detailed profile.

Selecting a block should display its equipment.

Selecting an inverter should display its MPPT channels, strings and connected panels.

Selecting a panel should display its exact location and electrical connection.

### E. Plant calculations

Automatically calculate:

- Total blocks.
- Total inverters.
- Total strings.
- Total registered panels.
- Total installed equipment.
- Installed DC capacity.
- Installed AC capacity.
- Operational equipment.
- Faulty equipment.
- Equipment under maintenance.
- Retired equipment.

All values must be derived from actual registered data.

### F. Historical topology

When equipment is moved, replaced or disconnected:

- Preserve previous relationships.
- Record the change date.
- Record the responsible employee.
- Preserve previous equipment identification.
- Maintain historical plant configurations.

Do not overwrite historical information.

### G. Production visual compatibility

Allow future production materials to be associated with:

- Entire plants.
- Individual blocks.
- Inverters.
- Other equipment.
- Electrical connections.
- Physical positions.

Support future image, PDF and technical drawing uploads without requiring changes to the underlying asset model.

## V2.5 — Equipment Register & Technical Profiles

Create a centralized equipment register.

Every equipment record should support:

- Unique asset ID.
- Equipment category.
- Equipment type.
- Manufacturer.
- Model.
- Serial number.
- Technical specifications.
- Installation date.
- Commissioning date.
- Warranty information.
- Operational status.
- Physical location.
- Electrical connections.
- Parent and related equipment.
- QR identification.
- Photographs.
- Technical documentation.
- Maintenance history.

Create configurable technical profiles for different equipment categories.

Examples:

- Solar panels.
- Inverters.
- Transformers.
- Batteries, where applicable.
- Combiner boxes.
- Protection equipment.
- Monitoring equipment.

Technical fields should adapt to the equipment type.

## V2.6 — Bulk Import & Equipment Validation

Implement efficient equipment registration for large solar plants.

Features:

- Excel import.
- CSV import.
- Bulk equipment registration.
- Bulk asset ID generation.
- Import preview.
- Column mapping.
- Serial number validation.
- Duplicate detection.
- Equipment relationship mapping.
- Block and inverter assignment.
- MPPT, string and panel mapping.
- Import validation report.
- Error identification.
- Import history.

Allow users to correct errors before confirming an import.

Prevent invalid equipment relationships and duplicate asset identification.

## V2.7 — Equipment Lifecycle & History

Implement complete equipment lifecycle management.

Equipment statuses should include:

- Registered.
- Installed.
- Operational.
- Warning.
- Faulty.
- Under maintenance.
- Out of service.
- Replaced.
- Relocated.
- Retired.

Support:

- Equipment installation.
- Equipment commissioning.
- Equipment replacement.
- Equipment relocation.
- Equipment removal.
- Equipment retirement.
- Warranty tracking.
- Historical serial numbers.
- Previous equipment relationships.
- Lifecycle activity history.

Every lifecycle change must be traceable.

Replacing an inverter must not erase the previous inverter's maintenance records or historical connections.

## V2.8 — Maintenance Plans & Scheduling

Build preventive and recurring maintenance management.

Implement:

- Preventive maintenance plans.
- Corrective maintenance plans.
- Recurring maintenance schedules.
- Equipment-specific maintenance templates.
- Maintenance intervals.
- Due dates.
- Inspection schedules.
- Assigned maintenance personnel.
- Maintenance calendars.
- Overdue maintenance alerts.
- Maintenance completion tracking.

Maintenance plans should be assignable to:

- Entire plants.
- Specific blocks.
- Individual equipment.
- Equipment categories.

Support maintenance checklists based on equipment type.

## V2.9 — Work Order Management

Create a complete work order system.

Work orders should support:

- Work order number.
- Related plant.
- Related block.
- Related equipment.
- Reported problem.
- Fault category.
- Priority.
- Description.
- Attachments.
- Assigned technician.
- Planned start date.
- Due date.
- Completion date.
- Required spare parts.
- Labour hours.
- Repair notes.
- Verification.
- Completion status.

Work order statuses:

- New.
- Assigned.
- Accepted.
- In progress.
- Waiting for parts.
- Waiting for approval.
- Completed.
- Closed.
- Cancelled.

Support work order creation from equipment profiles, fault reports and maintenance plans.

Maintain a complete work order history.

## V2.10 — Inspections & Fault Reporting

Create inspection and fault management functionality.

Implement:

- Routine inspections.
- Preventive inspections.
- Equipment condition reports.
- Fault reporting.
- Fault categorization.
- Fault severity.
- Fault photographs.
- Supporting documents.
- Inspection checklists.
- Inspection results.
- Recommended corrective actions.
- Work order creation from reported faults.
- Inspection history.

Faults must be linked to the exact affected equipment whenever possible.

Allow reporting against a plant, block, inverter, string or individual panel.

## V2.11 — Technician Workbench

Build a dedicated interface for technicians.

Provide:

- Assigned work orders.
- Daily assignments.
- Upcoming maintenance.
- Overdue tasks.
- Equipment details.
- Equipment QR scanning.
- Inspection checklists.
- Repair documentation.
- Photograph uploads.
- Work progress updates.
- Parts usage recording.
- Labour hour recording.
- Completion submissions.

The interface must be optimized for mobile devices.

Technicians should be able to access the information needed for their assigned work without navigating unnecessary administrative modules.

## V2.12 — Warehouse & Spare Parts Management

Build a connected warehouse and inventory module.

Implement:

- Spare parts register.
- Part categories.
- Part numbers.
- Manufacturers.
- Compatible equipment models.
- Stock quantities.
- Warehouse locations.
- Minimum stock levels.
- Stock reservations.
- Stock movements.
- Stock adjustments.
- Incoming stock.
- Outgoing stock.
- Parts consumption.
- Work order part allocation.
- Inventory history.
- Low-stock notifications.

Every part used in maintenance must be traceable to its related work order and equipment.

## V2.13 — QR Asset Identification

Implement QR-based equipment identification.

Requirements:

- Generate a unique QR code for each applicable asset.
- Permanent asset identification.
- QR code generation from equipment profiles.
- Individual QR downloads.
- Bulk QR generation.
- PNG and PDF export.
- Printable QR label layouts.
- QR scanning using mobile devices.
- Direct access to the corresponding equipment profile.
- QR reprinting.
- QR generation history.

QR codes should identify the asset independently of its physical location.

Moving equipment must not invalidate its permanent asset identity.

## V2.14 — Documents & Technical Library

Create centralized document management.

Support:

- Equipment manuals.
- Technical datasheets.
- Electrical diagrams.
- Installation documentation.
- Certificates.
- Warranty documents.
- Inspection reports.
- Maintenance reports.
- Photographs.
- Internal procedures.
- Production plant layouts.
- Single-line diagrams.
- Technical drawings.

Documents and visuals should be attachable to:

- Solar plants.
- Blocks.
- Individual equipment.
- Electrical connections.
- Maintenance plans.
- Work orders.
- Inspections.

Implement document categories, search, version history and access permissions.

Support replacing production visuals while preserving relevant document history and references.

## V2.15 — Notifications & Internal Communication

Implement an application-wide notification system.

Support:

- New work order assignments.
- Fault reports.
- Overdue maintenance.
- Upcoming maintenance.
- Low inventory.
- Warranty expiration.
- Work order status changes.
- Inspection results.
- Approval requests.

Provide:

- In-app notifications.
- Read/unread status.
- Notification history.
- User notification preferences.
- Role-based notification delivery.

Avoid unnecessary notifications and duplicate alerts.

## V2.16 — Maintenance Costs & Reporting

Implement maintenance cost tracking.

Track:

- Labour costs.
- Spare part costs.
- External repair costs.
- Equipment replacement costs.
- Maintenance costs per plant.
- Maintenance costs per block.
- Maintenance costs per asset.
- Costs by maintenance category.
- Costs over time.

Reports should support filtering by:

- Plant.
- Equipment.
- Date range.
- Maintenance type.
- Technician.
- Work order status.

Support report export where appropriate.

## V2.17 — Dashboards, Analytics & Equipment Reliability

Build operational dashboards using real application data.

### Company dashboard

Show:

- Total maintained plants.
- Total installed equipment.
- Equipment operational status.
- Open work orders.
- Overdue maintenance.
- Active faults.
- Upcoming maintenance.
- Inventory warnings.
- Maintenance costs.

### Plant dashboard

Show:

- Plant capacity.
- Equipment quantities.
- Equipment status.
- Block overview.
- Inverter overview.
- Fault distribution.
- Maintenance history.
- Maintenance costs.

### Reliability analytics

Implement:

- Mean Time Between Failures (MTBF).
- Mean Time To Repair (MTTR).
- Equipment failure frequency.
- Repeated faults.
- Equipment downtime.
- Maintenance completion rate.
- Preventive versus corrective maintenance.
- Equipment reliability trends.

Clearly distinguish between measured values, manually entered values and calculated indicators.

Do not generate fictional operational statistics.

## V2.18 — Integration, Workflow Testing & Final Validation

Complete the integration of all V2 modules.

Validate complete operational workflows.

### Workflow 1: Equipment registration

Plant creation → Block creation → Inverter registration → MPPT configuration → String registration → Panel mapping.

### Workflow 2: Equipment maintenance

Equipment fault → Fault report → Work order → Technician assignment → Repair → Parts consumption → Verification → Closure.

### Workflow 3: Preventive maintenance

Maintenance plan → Schedule → Notification → Work order → Inspection → Completion → History update.

### Workflow 4: Equipment replacement

Equipment failure → Replacement record → New equipment registration → Electrical reconnection → Historical record preservation.

### Workflow 5: Inventory

Spare part registration → Stock receipt → Work order reservation → Part consumption → Inventory update.

### Workflow 6: Plant overview

Plant dashboard → Block selection → Inverter selection → MPPT → String → Individual panel profile.

### Workflow 7: Production visual integration readiness

Plant registration → Visual document upload → Link to plant or equipment → Reference from relevant asset profile → Replace visual while preserving history.

Validate:

- Database relationships.
- Permissions.
- Data consistency.
- Form validation.
- Search and filters.
- Notifications.
- Equipment history.
- Language switching.
- Responsive layouts.
- Mobile workflows.
- Error handling.
- Data persistence.
- Module integration.

Resolve all critical issues before declaring V2 complete.

---

# 6. UI/UX DESIGN REQUIREMENTS

Maintain a premium enterprise software experience.

Design principles:

- Modern, clean and professional.
- Compact layouts.
- Clear information hierarchy.
- Consistent spacing.
- Excellent typography.
- Purposeful animations.
- Smooth transitions.
- Useful microinteractions.
- Light and dark themes.
- Responsive desktop, tablet and mobile layouts.
- Functional dashboards.
- Clear data tables.
- Efficient filters and search.
- Consistent forms and modals.
- Professional charts and diagrams.

Avoid:

- Generic dashboard templates.
- Excessively large cards.
- Unnecessary gradients.
- Excessive blue or navy.
- Glassmorphism.
- Decorative elements without functionality.
- Excessive animations.
- Unnecessary navigation complexity.

Prioritize information density and usability.

Technical diagrams and plant topology visualizations must remain readable even when managing large solar plants.

Do not make the absence of production visuals prevent completion of the underlying functionality.

---

# 7. DATABASE & DATA INTEGRITY REQUIREMENTS

The application must maintain reliable relationships between all records.

Important principles:

- Every asset has a permanent unique identity.
- Every asset belongs to the appropriate plant.
- Equipment relationships must be validated.
- Physical locations and electrical connections must remain separate.
- Equipment replacement must preserve history.
- Work orders must reference their related assets.
- Inventory consumption must update stock.
- Historical records must not be silently overwritten.
- Deactivated employees must remain visible in historical records.
- Important changes must be recorded in an audit trail.
- Production visual references must be stored independently from asset topology.
- Uploaded visual documents must be linkable to multiple relevant assets where appropriate.
- Replacing a visual must not break equipment records or electrical relationships.

Use appropriate database constraints, indexes, validation and transaction handling.

Avoid unnecessary duplication of equipment data.

---

# 8. SECURITY & PERMISSIONS

Implement proper access control.

Requirements:

- Authentication.
- Role-based authorization.
- Backend permission enforcement.
- Protected routes.
- Secure file access.
- Input validation.
- Audit logging.
- Session management.
- Protection against unauthorized data modification.

A user must never gain access to restricted information simply by manipulating frontend routes or requests.

---

# 9. TESTING & DEVELOPMENT WORKFLOW

For every phase:

1. Inspect existing implementation.
2. Identify required changes.
3. Implement the phase.
4. Connect it to existing modules.
5. Run database migrations where necessary.
6. Test functionality.
7. Test permissions.
8. Test responsive behavior.
9. Fix discovered issues.
10. Verify that existing functionality remains intact.
11. Commit and push completed work according to the existing project workflow.
12. Provide a concise completion report.

Do not mark a feature complete simply because its interface exists.

A feature is complete only when its functionality, database integration, validation and relevant workflows have been tested.

At the end of every phase, report:

- What was implemented.
- What was modified.
- What was tested.
- Any remaining issues.
- Whether the phase is ready for the next phase.

Do not claim a deployment, commit or push succeeded unless the operation was actually completed and verified.

---

# 10. FINAL V2 ACCEPTANCE CRITERIA

V2 is considered complete when the company can:

1. Register and manage its solar plants.
2. See exactly what equipment is installed at each plant.
3. Identify how many blocks, inverters, strings and panels exist.
4. Identify which inverter belongs to which block.
5. Identify which MPPT and strings contain specific panels.
6. View and manage physical equipment locations.
7. Maintain actual electrical connections as structured data.
8. Navigate the plant through hierarchy views without requiring production visuals.
9. Upload and associate production visuals when they become available.
10. Import large equipment inventories.
11. Track equipment condition and lifecycle.
12. Plan preventive maintenance.
13. Report faults and inspections.
14. Create, assign and complete work orders.
15. Manage technicians and maintenance schedules.
16. Manage spare parts and inventory.
17. Identify assets through QR codes.
18. Access equipment documentation.
19. Track maintenance history and costs.
20. Analyze equipment reliability and operational performance.
21. Access the application in Macedonian and English.
22. Perform the main workflows reliably across desktop and mobile.

The result must be a genuinely usable internal solar plant maintenance platform, not simply a collection of disconnected modules.

---

# 11. START EXECUTION

Begin with a complete V1 audit.

Do not immediately start coding.

First provide:

1. Current V1 architecture assessment.
2. Existing functionality that can be preserved.
3. Missing functionality.
4. Required database changes.
5. Dependencies between the 18 phases.
6. Any technical risks.
7. Recommended implementation order.

After presenting the assessment, begin V2.1.

Proceed sequentially, completing and validating each phase before moving forward.

The priority is a reliable, connected and maintainable system that accurately represents the company's installed solar assets and supports their complete maintenance lifecycle.

**Build the data foundation and operational workflows first. Production visuals will be supplied later and must integrate into the system without requiring architectural rework.**
