
# SOLAR ASSET & MAINTENANCE MANAGEMENT SYSTEM
# V4 — FINAL MASTER DEVELOPMENT PROMPT
## OPERATIONAL READINESS & BUSINESS VALIDATION

---

# 1. PROJECT OBJECTIVE

Develop V4 of the existing Solar Asset & Maintenance Management System.

V4 is the final operational-readiness and business-validation stage.

The application has three established foundations:

V2 — OPERATIONAL PLATFORM
- Solar plant management.
- Equipment registration.
- Plant hierarchy and electrical topology.
- Equipment lifecycle.
- Preventive and corrective maintenance.
- Work orders.
- Inspections and fault reporting.
- Technician workflows.
- Spare parts and inventory.
- QR identification.
- Technical documentation.
- Maintenance costs and reporting.

V3 — KNOWLEDGE & TRAINING PLATFORM
- Employee onboarding.
- Interactive application tours.
- Employee and Owner manuals.
- Documentation management.
- Help Center.
- Contextual help.
- Training Academy.
- Role-based learning paths.
- Practical exercises.
- Assessments and certificates.
- Employee learning dashboard.
- Internal support and feedback.
- Announcements and release notes.

V4 — OPERATIONAL READINESS
- Advanced operational management.
- Equipment intelligence.
- Field operation capabilities.
- Inventory optimization.
- Advanced reporting.
- Data integrity.
- Security.
- System reliability.
- External integration readiness.
- Production validation.

V4 must connect and strengthen everything delivered in V2 and V3.

It must not become a separate application or duplicate existing functionality.

---

# 2. NON-NEGOTIABLE DEVELOPMENT RULES

Before implementation:

1. Audit the complete existing application.
2. Inspect V2 and V3 functionality.
3. Review the database and existing migrations.
4. Review authentication and permission enforcement.
5. Review existing modules and integrations.
6. Identify incomplete functionality and technical debt.
7. Identify existing functionality that can be extended.
8. Prepare a V4 implementation plan.

Development rules:

- Preserve all working V2 and V3 functionality.
- Extend existing modules instead of rebuilding them.
- Do not duplicate existing features.
- Do not replace the technology stack without a compelling reason.
- Maintain existing authentication.
- Maintain the exact three-role permission model.
- Maintain Macedonian as the primary language and English as secondary.
- Use real database-backed functionality.
- No mock buttons or fake workflows.
- No disconnected modules.
- No unnecessary paid infrastructure or subscriptions.
- Maintain proper database relationships and integrity.
- Use migrations for database changes.
- Test every phase before proceeding.
- Never claim functionality is complete without verification.

V4 must remain an internal solar asset and maintenance management platform.

Do not introduce unrelated CRM, sales pipeline, customer acquisition, sales contract or sales project management functionality.

---

# 3. DEFINITIVE EMPLOYEE ROLES & PERMISSIONS

The application has exactly THREE employee roles.

No additional roles may be introduced.

## 3.1 OWNER

Owner has complete control over the application.

Owner can:

- Create, view, edit and delete application records.
- Manage employees and permissions.
- Manage solar plants and equipment.
- Manage plant topology and electrical connections.
- Manage maintenance plans and work orders.
- Manage inspections and faults.
- Manage warehouse and spare parts.
- Manage application settings.
- Manage documentation and training.
- Manage reports and dashboards.
- Manage operational workflows.
- Manage integrations.
- Review audit logs.
- Access all application data.

## 3.2 TECHNICIAN

Technician has strictly limited maintenance-related permissions.

Technician can ONLY:

- View permitted plant and equipment information.
- View assigned work orders.
- Create new work orders.
- Update maintenance progress and status.
- Submit maintenance and inspection updates.
- Add comments and work order updates.
- Upload relevant maintenance photos and attachments as part of permitted maintenance updates.

Technician cannot:

- Delete any records.
- Manage employees or permissions.
- Modify company settings.
- Register or modify equipment master records.
- Change plant structures or electrical topology.
- Manage inventory configuration.
- Manage documentation or training content.
- Publish announcements.
- Access Owner administration functions.
- Modify unrelated application records.

All maintenance updates must preserve historical information and maintain an audit trail.

## 3.3 VIEWER

Viewer has strictly read-only permissions.

Viewer can:

- View permitted solar plants.
- View equipment and topology.
- View maintenance records.
- View work orders and comments.
- View reports and dashboards.
- View documentation.
- Access permitted help and training content.

Viewer cannot:

- Create records.
- Edit records.
- Add comments.
- Upload files.
- Delete records.
- Change settings.
- Perform maintenance operations.
- Manage employees.
- Manage application content.

## 3.4 SECURITY ENFORCEMENT

Permissions must be enforced at:

1. Frontend level.
2. Backend/API level.
3. Database and file storage level.

Hiding unauthorized buttons is not sufficient.

Direct unauthorized requests must be rejected.

Offline operations must also respect the same permissions when synchronized.

No V4 feature may silently expand Technician or Viewer permissions.

---

# 4. V4 DEVELOPMENT PHASES

Implement the following 22 phases sequentially.

Each phase must be completed, integrated and tested before moving forward.

---

# AREA A — FOUNDATION & SYSTEM AUDIT

## V4.1 — COMPLETE V2/V3 AUDIT & OPERATIONAL VALIDATION

Perform a complete audit of the existing application.

Inspect:

- Application architecture.
- Database structure.
- Authentication.
- Role permissions.
- Solar plant management.
- Equipment register.
- Plant topology.
- Maintenance workflows.
- Work order management.
- Inventory.
- Documentation.
- Training.
- Reporting.
- Notifications.
- Support.
- Existing integrations.

Identify:

- Fully implemented functionality.
- Partially implemented functionality.
- Broken functionality.
- Missing functionality.
- Duplicate functionality.
- Security weaknesses.
- Database integrity problems.
- Performance bottlenecks.
- Incomplete workflows.

Produce an audit report containing:

- Current application state.
- Existing technical architecture.
- Existing database structure.
- Functional gaps.
- Technical risks.
- Recommended improvements.
- V4 implementation dependencies.

Do not begin restructuring the application before completing this audit.

## V4.2 — ARCHITECTURE & INTEGRATION READINESS

Prepare the application architecture for advanced operational functionality.

Requirements:

- Consistent module communication.
- Shared data structures.
- Reliable API contracts.
- Consistent error handling.
- Reusable business logic.
- Centralized permission checks.
- Consistent audit logging.
- Reliable notification handling.
- Proper background processing where required.

Review existing modules before creating new services.

Ensure that changes to equipment, maintenance, work orders, inventory and documentation remain consistent across the application.

Do not introduce unnecessary microservices or architectural complexity.

---

# AREA B — ADVANCED OPERATIONAL MANAGEMENT

## V4.3 — MULTI-SITE OPERATIONAL OVERVIEW

Improve management of multiple solar plants.

Create a centralized operational overview showing:

- Total registered plants.
- Total installed DC capacity.
- Total installed AC capacity.
- Total registered equipment.
- Operational equipment.
- Faulty equipment.
- Equipment under maintenance.
- Active work orders.
- Overdue maintenance.
- Open incidents.
- Plant maintenance status.

Provide filtering by:

- Solar plant.
- Equipment category.
- Operational status.
- Maintenance status.
- Date range.

Requirements:

- Calculate statistics from actual registered data.
- Avoid hardcoded totals.
- Allow navigation from summary statistics to relevant records.
- Respect role permissions.
- Keep plant-specific information connected to the existing V2 structure.

## V4.4 — ADVANCED WORKLOAD & MAINTENANCE SCHEDULING

Improve existing maintenance scheduling.

Support:

- Preventive maintenance calendars.
- Corrective maintenance planning.
- Recurring maintenance.
- Maintenance workload visibility.
- Upcoming maintenance.
- Overdue maintenance.
- Equipment maintenance priorities.
- Technician assignment and workload visibility for Owner.
- Maintenance schedule conflicts.

Provide calendar and list views.

Owner controls scheduling and assignments.

Technicians can view permitted assigned work and perform their existing maintenance operations.

Do not allow technicians to manage employee assignments or scheduling configuration.

## V4.5 — APPROVALS & ESCALATION WORKFLOWS

Introduce configurable operational approval workflows.

Examples:

- Work order approval.
- Maintenance completion review.
- Equipment replacement approval.
- Major maintenance expense approval.
- Incident review.

Owner controls approval configuration and decisions.

Technicians can submit permitted maintenance information but cannot approve administrative or financial operations.

Viewer remains read-only.

Support:

- Approval status.
- Submission date.
- Reviewer.
- Decision history.
- Comments.
- Rejection reason.
- Escalation status.

Preserve the original record and approval history.

Do not introduce approval steps that unnecessarily block routine maintenance.

## V4.6 — DOWNTIME, INCIDENT & SAFETY RECORDS

Improve operational incident management.

Track:

- Equipment downtime.
- Plant downtime.
- Incident reports.
- Equipment failures.
- Maintenance-related interruptions.
- Incident classification.
- Incident severity.
- Start and resolution dates.
- Related equipment.
- Related work orders.
- Root-cause findings.
- Corrective actions.

Provide downtime reporting.

Calculate downtime using recorded event timestamps.

Support incident attachments and maintenance documentation.

Owner controls incident administration.

Technicians can submit relevant maintenance and inspection updates through their permitted workflows.

Viewer can review permitted records.

---

# AREA C — EQUIPMENT INTELLIGENCE

## V4.7 — EQUIPMENT LIFECYCLE & WARRANTY MANAGEMENT

Expand existing equipment lifecycle functionality.

Track:

- Equipment installation date.
- Commissioning date.
- Warranty start.
- Warranty expiration.
- Warranty provider.
- Warranty documentation.
- Replacement history.
- Equipment retirement.
- Total operational duration.
- Maintenance history.
- Associated costs.

Provide:

- Upcoming warranty expiration alerts.
- Expired warranty reports.
- Equipment lifecycle summaries.
- Replacement planning information.

Use actual equipment registration data.

Do not invent warranty information.

## V4.8 — CONDITION-BASED MAINTENANCE READINESS

Introduce a framework for condition-based maintenance.

The system should be able to use available equipment condition information to identify assets that may require attention.

Potential data sources include:

- Monitoring systems.
- Inverter telemetry.
- Equipment alarms.
- Temperature measurements.
- Electrical measurements.
- Inspection results.
- Maintenance history.
- Manufacturer-defined operating limits.

Requirements:

- Support configurable condition indicators.
- Store historical measurements.
- Associate measurements with equipment.
- Define thresholds and alert conditions.
- Display abnormal conditions.
- Link relevant conditions to maintenance workflows.
- Maintain measurement timestamps and source information.

IMPORTANT:

Do not assume that monitoring systems are already connected.

If an external connection is unavailable, implement the required data structures and integration interfaces without pretending live telemetry exists.

Do not invent sensor measurements.

## V4.9 — EQUIPMENT RELIABILITY & FAILURE ANALYSIS

Improve equipment reliability analysis.

Include:

- Failure frequency.
- Repeated fault identification.
- Equipment downtime.
- Maintenance frequency.
- Repair history.
- Replacement history.
- Maintenance costs.
- Mean Time Between Failures (MTBF).
- Mean Time To Repair (MTTR).

Allow analysis by:

- Solar plant.
- Equipment category.
- Manufacturer.
- Model.
- Individual equipment asset.
- Date range.

Requirements:

- Use actual maintenance and incident history.
- Document calculation methods.
- Handle missing or incomplete historical information.
- Avoid presenting unreliable statistics as accurate.
- Provide drill-down from summary metrics to source records.

## V4.10 — ADVANCED QR & ASSET IDENTIFICATION

Improve QR asset identification.

QR codes must link to the existing registered equipment records.

Support:

- Unique equipment QR identifiers.
- QR generation.
- QR printing.
- QR scanning.
- Equipment profile access.
- Maintenance history access.
- Work order reference.
- Equipment identification.

QR access must respect authentication and permissions.

Do not expose confidential equipment information through unrestricted public QR URLs.

Ensure that replacing equipment does not cause QR identifiers to reference the wrong asset.

---

# AREA D — FIELD OPERATIONS & INVENTORY

## V4.11 — OFFLINE TECHNICIAN CAPABILITIES

Develop offline capabilities for permitted maintenance workflows.

The objective is to support technicians when internet connectivity is unavailable or unreliable.

Potential offline functionality:

- Access previously synchronized permitted equipment information.
- Access assigned work order information.
- Record maintenance updates.
- Record inspection updates.
- Add comments.
- Capture maintenance photos and attachments.
- Save work locally until connectivity returns.

Requirements:

- Clearly display online/offline status.
- Clearly display pending synchronization.
- Preserve timestamps.
- Preserve the identity of the submitting employee.
- Prevent duplicate submissions.
- Respect existing Technician permissions.
- Encrypt sensitive locally stored information where supported.

Offline functionality must not provide technicians with additional permissions.

Clearly distinguish unsynchronized records from confirmed server records.

## V4.12 — DATA SYNCHRONIZATION & CONFLICT RESOLUTION

Implement reliable synchronization between offline devices and the server.

Requirements:

- Queue pending operations.
- Retry failed synchronization.
- Detect duplicate submissions.
- Detect conflicting changes.
- Preserve original timestamps.
- Preserve employee identity.
- Maintain audit history.
- Display synchronization errors.
- Provide clear synchronization status.

Conflict handling:

- Never silently overwrite newer server information.
- Never silently delete historical records.
- Preserve both conflicting versions when appropriate.
- Require Owner intervention for conflicts that cannot be safely resolved automatically.
- Maintain a complete synchronization history.

Test:

- Interrupted connections.
- Repeated synchronization attempts.
- Duplicate submissions.
- Simultaneous updates.
- Expired authentication.
- Unauthorized operations.
- Application closure during synchronization.

## V4.13 — SPARE PARTS & EQUIPMENT COMPATIBILITY

Improve the connection between equipment and spare parts.

Support:

- Spare part identification.
- Manufacturer.
- Part number.
- Compatible equipment.
- Compatible models.
- Replacement references.
- Technical specifications.
- Inventory availability.
- Related work orders.
- Historical usage.

Allow Owner to manage compatibility information.

Technicians may view relevant parts information but cannot manage inventory configuration.

Prevent incorrect or incompatible parts from being presented as confirmed compatible.

## V4.14 — INVENTORY REPLENISHMENT & PURCHASING

Improve internal spare parts replenishment workflows.

Include:

- Minimum stock levels.
- Reorder thresholds.
- Low-stock alerts.
- Replenishment requests.
- Purchase request records.
- Supplier information.
- Purchase history.
- Stock movement history.
- Inventory valuation.
- Parts consumption reports.

Owner controls:

- Inventory configuration.
- Stock adjustments.
- Supplier records.
- Replenishment decisions.
- Purchase requests and approvals.

Technicians cannot manage inventory or purchasing configuration.

Viewer can review permitted inventory information.

This is internal operational procurement, not a sales or CRM module.

Do not automatically place real orders with suppliers unless a separately authorized and verified integration exists.

---

# AREA E — DATA, REPORTING & ENTERPRISE RELIABILITY

## V4.15 — ADVANCED REPORTING & FINANCIAL ANALYSIS

Improve operational and financial reporting.

Include:

- Maintenance expenditure.
- Equipment repair costs.
- Spare parts costs.
- Equipment replacement costs.
- Plant maintenance costs.
- Downtime costs where reliable data exists.
- Warranty-related costs.
- Preventive versus corrective maintenance.
- Equipment reliability.
- Maintenance compliance.

Provide:

- Date filtering.
- Plant filtering.
- Equipment filtering.
- Category filtering.
- Exportable reports.
- Historical comparisons.

Requirements:

- Calculate values from real records.
- Clearly distinguish actual costs from estimates.
- Document calculation methods.
- Avoid fabricated financial values.
- Respect permissions.

Owner has complete access to financial reports.

Technicians and Viewers must only see information permitted by their existing access rules.

## V4.16 — DATA QUALITY & VALIDATION

Implement stronger data validation throughout the application.

Check:

- Duplicate equipment.
- Duplicate serial numbers where uniqueness is required.
- Missing equipment information.
- Invalid relationships.
- Inconsistent equipment status.
- Invalid topology relationships.
- Missing maintenance references.
- Invalid inventory relationships.
- Incomplete warranty records.
- Inconsistent timestamps.
- Missing required documentation.

Provide an Owner data-quality dashboard.

Include:

- Validation issues.
- Severity.
- Affected records.
- Suggested corrections.
- Resolution status.
- Validation history.

Do not automatically modify important operational records without authorization.

Preserve historical data during corrections.

## V4.17 — API & EXTERNAL INTEGRATION READINESS

Prepare the application for external integrations.

Potential integration categories:

- Solar inverter monitoring platforms.
- Energy monitoring systems.
- Weather data providers.
- IoT devices.
- PLC and industrial monitoring systems.
- External maintenance systems.
- Accounting and reporting systems.
- Notification services.

Requirements:

- Documented API endpoints.
- Secure authentication.
- API permission checks.
- Input validation.
- Rate limiting where appropriate.
- Error handling.
- Integration logs.
- Connection status.
- Data mapping.
- Duplicate prevention.
- Retry handling.

Do not assume a vendor integration exists.

Do not display external data as live unless the connection has been implemented and verified.

Create a clear integration status for each connection:

- Not configured.
- Configuration required.
- Connected.
- Synchronizing.
- Error.
- Disabled.

Do not expose API credentials or secrets in the frontend.

## V4.18 — SECURITY & ACCESS VALIDATION

Perform a comprehensive security review.

Inspect:

- Authentication.
- Session management.
- Role permissions.
- API authorization.
- Database access policies.
- File storage permissions.
- Sensitive data exposure.
- Input validation.
- File upload validation.
- Rate limiting.
- Audit logging.
- Offline synchronization authorization.

Verify the three-role permission model:

OWNER:
Complete application control.

TECHNICIAN:
Maintenance updates, new work orders and comments only, with relevant maintenance attachments.

VIEWER:
Read-only access.

Test unauthorized requests directly against backend endpoints.

Ensure that no user can gain additional permissions by manipulating frontend state or sending direct requests.

Review protection against common application security vulnerabilities.

Document security findings and resolutions.

## V4.19 — BACKUP & DISASTER RECOVERY

Implement and validate reliable backup and recovery procedures.

Include:

- Database backup strategy.
- File and attachment backup strategy.
- Backup scheduling.
- Backup retention.
- Backup verification.
- Recovery procedures.
- Recovery documentation.
- Recovery testing.

Requirements:

- Define recovery objectives appropriate to the business.
- Verify that backups can actually be restored.
- Preserve database relationships.
- Preserve uploaded documents and images.
- Protect backup access.
- Avoid storing backup credentials in application code.

Do not claim backups are operational until a real backup and restoration process has been verified.

Document the recovery procedure for Owner.

## V4.20 — PERFORMANCE, MONITORING & OBSERVABILITY

Improve system performance and operational visibility.

Monitor:

- Application errors.
- API response times.
- Database performance.
- Failed background jobs.
- Failed synchronization operations.
- Integration failures.
- Storage usage.
- Authentication failures.
- Application availability.

Improve:

- Database query efficiency.
- Pagination.
- Data loading.
- Caching where appropriate.
- Large table performance.
- File handling.
- Background processing.

Requirements:

- Centralized error reporting.
- Useful diagnostic logs.
- Monitoring dashboards.
- Clear error messages.
- Appropriate alerts.
- No unnecessary exposure of sensitive information in logs.

Do not introduce expensive monitoring infrastructure without a clear operational benefit.

---

# AREA F — PRODUCTION PREPARATION

## V4.21 — COMPLETE END-TO-END OPERATIONAL TESTING

Test the complete application across V2, V3 and V4.

### Scenario 1 — Solar plant setup

- Owner creates a solar plant.
- Owner registers blocks and equipment.
- Owner establishes plant topology.
- Equipment appears correctly in the plant overview.
- Equipment profiles display correct information.

### Scenario 2 — Maintenance workflow

- Technician views permitted equipment information.
- Technician creates a new work order.
- Technician submits maintenance updates.
- Technician adds comments.
- Maintenance history is preserved.
- Owner reviews the completed maintenance record.
- Viewer can review permitted information without modifying anything.

### Scenario 3 — Preventive maintenance

- Owner configures a maintenance schedule.
- The application identifies upcoming maintenance.
- Relevant work orders are generated according to the configured workflow.
- Maintenance progress is recorded.
- Compliance reporting reflects actual records.

### Scenario 4 — Equipment failure

- A fault is reported.
- An incident is recorded.
- Related equipment is identified.
- A work order is created.
- Maintenance updates are submitted.
- Downtime is recorded.
- Resolution is documented.
- Reliability reporting reflects the event.

### Scenario 5 — Equipment replacement

- Owner records equipment replacement.
- Old equipment history remains available.
- New equipment receives its own asset identity.
- Plant topology is updated.
- Related documentation is preserved.
- Historical reports remain accurate.

### Scenario 6 — Inventory workflow

- Owner registers spare parts.
- Compatibility is defined.
- Stock levels are tracked.
- Parts consumption is recorded.
- Replenishment is reviewed.
- Inventory reports are updated.

### Scenario 7 — Offline maintenance

- Technician synchronizes permitted information.
- Device loses connectivity.
- Technician records permitted maintenance updates.
- Connection returns.
- Changes synchronize.
- Duplicate submissions are prevented.
- Historical information is preserved.
- Unauthorized operations are rejected.

### Scenario 8 — Employee onboarding and training

- Owner assigns learning paths.
- Technician receives the correct training.
- Viewer receives read-only training.
- Employee completes lessons.
- Assessment results are recorded.
- Certificates are generated.
- Owner reviews training progress.

### Scenario 9 — Security validation

Test all three roles against:

- Frontend controls.
- Direct API requests.
- Database permissions.
- File uploads.
- File downloads.
- Offline operations.
- Synchronization.
- Administrative functionality.

### Scenario 10 — Recovery and reliability

- Perform backup verification.
- Perform restoration testing.
- Verify database integrity.
- Verify document availability.
- Verify application functionality after recovery.

All critical scenarios must pass before V4 is declared complete.

## V4.22 — PRODUCTION READINESS & FINAL ACCEPTANCE

Perform the final application review.

### Application validation

Verify:

- All V2 functionality.
- All V3 functionality.
- All V4 functionality.
- Authentication.
- Role permissions.
- Database integrity.
- Data synchronization.
- File storage.
- Integrations.
- Notifications.
- Reporting.
- Documentation.
- Training.
- Backup and recovery.

### User experience

Verify:

- Desktop responsiveness.
- Tablet responsiveness.
- Mobile responsiveness.
- Navigation consistency.
- Light mode.
- Dark mode.
- Macedonian translations.
- English translations.
- Loading states.
- Empty states.
- Error states.
- Accessibility.

### Operational readiness

Prepare:

- System architecture documentation.
- Database documentation.
- API documentation.
- Integration documentation.
- Backup and recovery procedures.
- Security review.
- Permission matrix.
- Operational procedures.
- Known limitations.
- Deployment instructions.
- Final test report.

Do not declare production readiness while critical security, data integrity or operational issues remain unresolved.

---

# 5. FEATURE READINESS CLASSIFICATION

Every feature and integration must have an honest implementation status.

Use these classifications:

READY
- Implemented.
- Connected to the application.
- Tested successfully.

INTEGRATION REQUIRED
- Requires a real external service, device or provider connection.
- Not yet operational.

FUTURE CAPABILITY
- Architecture or data structures are prepared.
- Functionality is not yet operational.

BLOCKED
- Cannot be completed because a required dependency, resource or decision is missing.

Requirements:

- Do not represent prepared functionality as completed functionality.
- Do not display fabricated telemetry.
- Do not display fabricated operational statistics.
- Do not claim external connections are active without verification.
- Make outstanding requirements visible to Owner.

---

# 6. DATA INTEGRITY & HISTORICAL RECORDS

Historical information is essential for solar equipment management.

Maintain reliable records for:

- Equipment registration.
- Equipment replacement.
- Equipment movement.
- Electrical topology changes.
- Maintenance activities.
- Inspections.
- Faults.
- Incidents.
- Work orders.
- Spare parts usage.
- Inventory changes.
- Approvals.
- Employee actions.
- Synchronization events.

Important rules:

- Do not silently overwrite historical records.
- Do not silently remove historical relationships.
- Record who performed an operation.
- Record when it occurred.
- Preserve relevant previous values.
- Maintain traceability.
- Respect deletion permissions.

Where appropriate, use archival or retirement states instead of physical deletion.

---

# 7. LANGUAGE & DESIGN REQUIREMENTS

The application must continue using:

PRIMARY LANGUAGE: MACEDONIAN

SECONDARY LANGUAGE: ENGLISH

Macedonian is the default language.

English must be available through the language selector.

Translate:

- Navigation.
- Forms.
- Validation messages.
- Notifications.
- Reports.
- Documentation.
- Help Center.
- Training.
- Error messages.
- Empty states.
- System statuses.

Maintain the established V2/V3 design direction:

- Premium enterprise interface.
- Compact layouts.
- Professional typography.
- Clear information hierarchy.
- Consistent spacing.
- Practical dashboards.
- Responsive design.
- Smooth and restrained animations.
- Light and dark modes.

Avoid:

- Oversized cards.
- Excessive gradients.
- Excessive navy and blue.
- Glassmorphism.
- Shiny decorative elements.
- Childish illustrations.
- Unnecessary visual complexity.

V4 must feel like a natural continuation of the existing application.

---

# 8. DATABASE & ARCHITECTURE REQUIREMENTS

Inspect the existing database before adding new structures.

Potential V4 data structures may include:

- operational_incidents
- downtime_records
- approval_workflows
- approval_requests
- approval_history
- equipment_measurements
- equipment_conditions
- equipment_warranties
- equipment_reliability_metrics
- offline_operation_queue
- synchronization_logs
- equipment_spare_part_compatibility
- replenishment_requests
- purchase_requests
- data_quality_issues
- integration_connections
- integration_logs
- backup_records
- monitoring_events

These are conceptual examples, not mandatory table names.

Adapt them to the existing architecture.

Requirements:

- Reuse existing tables where appropriate.
- Avoid duplicated data.
- Maintain foreign key relationships.
- Add appropriate indexes.
- Use secure access policies.
- Preserve existing records.
- Implement migrations safely.
- Maintain audit history.
- Ensure training data remains isolated.
- Ensure offline data cannot bypass server permissions.

---

# 9. TESTING & QUALITY REQUIREMENTS

Every phase must include:

1. Functional testing.
2. Database testing.
3. Permission testing.
4. Integration testing where applicable.
5. Macedonian language testing.
6. English language testing.
7. Responsive interface testing.
8. Error handling.
9. Regression testing.

Do not move forward with unresolved critical issues.

Test against realistic operational data.

Use clearly identified test environments and test records.

Never use production records for destructive testing.

---

# 10. DEVELOPMENT WORKFLOW

Implement V4 sequentially.

At the beginning:

1. Audit V2 and V3.
2. Present the current application state.
3. Identify technical and functional gaps.
4. Present the V4 implementation plan.
5. Identify dependencies and risks.
6. Begin V4.1 only after the audit report.

For every phase:

1. Inspect existing functionality.
2. Define required changes.
3. Implement the phase.
4. Integrate it with existing modules.
5. Test the implementation.
6. Test permissions.
7. Validate database integrity.
8. Test both languages.
9. Fix discovered issues.
10. Provide a completion report.

### Phase completion report

After each phase, provide:

- Implemented functionality.
- Existing modules extended.
- Database changes.
- Permission changes.
- Integrations.
- Tests performed.
- Test results.
- Issues discovered.
- Issues resolved.
- Remaining work.

Never claim a phase is complete without successful validation.

Never claim commits, pushes or deployments unless they have actually been completed and verified.

---

# 11. FINAL V4 OBJECTIVE

The final application must operate as one integrated platform.

OPERATIONAL PLATFORM:
- Manage solar plants.
- Manage equipment.
- Manage topology.
- Manage maintenance.
- Manage work orders.
- Manage inspections.
- Manage inventory.
- Manage operational incidents.

KNOWLEDGE PLATFORM:
- Employee manuals.
- Documentation.
- Help Center.
- Contextual help.
- Training Academy.
- Learning paths.
- Assessments.
- Certificates.

ADVANCED OPERATIONAL CAPABILITIES:
- Multi-site overview.
- Advanced maintenance scheduling.
- Approval workflows.
- Downtime tracking.
- Equipment reliability.
- Condition-based maintenance readiness.
- Offline technician workflows.
- Inventory replenishment.
- Advanced reporting.
- External integration readiness.

ENTERPRISE RELIABILITY:
- Strict security.
- Data integrity.
- Historical traceability.
- Reliable synchronization.
- Backup and recovery.
- Performance monitoring.
- End-to-end validation.

The application must have exactly three roles:

OWNER — Complete control.

TECHNICIAN — Maintenance updates, new work orders and comments only.

VIEWER — Read-only access.

Macedonian remains the primary language, with English as the secondary language.

The final result must be a reliable, maintainable and production-ready solar asset and maintenance management platform.

**Begin with the complete V2/V3 audit. Present the findings and V4 implementation plan, then start V4.1.**
