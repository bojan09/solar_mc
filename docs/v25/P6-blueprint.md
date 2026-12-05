# Implementation Plan — V2.5 P6 Permissions and Field Integration

**Status:** Approved for execution 2026-12-05 (the user delegated the remaining phases; decisions below are mine).

## What we are building
Proof that access is enforced where data is written, that the Owner controls the new capabilities, and that field work (QR scan, faults with photos, maintenance on stations) works on a phone.

## Decisions and why
1. **Enforcement test, not new screens.** The permission model already exists (three roles, capability matrix, per-person overrides). What was missing was evidence that it holds at the data-operation level. I added tests that (a) pin the least-privilege defaults, (b) call 40 owner-only actions directly as technician and viewer with valid payloads and require a refusal that writes nothing, (c) call every registered action with an empty payload as technician and viewer and require a clean failure without writes or exceptions, (d) check that role grants, personal overrides and revocations take effect at once and are audited.
2. **Fix what the tests found.** `pm.evaluate` and `notif.sweep` carried the `view` capability, so any signed-in person could trigger the scheduler and housekeeping directly. They now require the system actor (the app calls them as `system`).
3. **No offline mode.** The prompt says to preserve offline operation "where the existing application supports it". It does not (no service worker, no local queue), so there is nothing to preserve or synchronise, and an offline write path would risk losing maintenance records. Not built; recorded for V3.
4. **QR access stays permission-controlled through the sign-in screen.** A signed-out scan shows the sign-in page, then opens the station; tested on a phone.
5. **Mobile workflows are tested as the technician would do them:** scan a station, report a fault with a photo, see it and the station's work orders on the Maintenance tab, open a work order, no horizontal overflow, tap targets of at least 36 px.
6. Out of scope: offline queue, background sync, push notifications.

## Success criteria
- A technician or viewer cannot run any owner-only action directly; refusals leave data untouched.
- The Owner can grant and revoke export and backup creation per role or person; restore cannot be granted.
- The phone workflow passes with no overflow or console errors.

## Completion report (2026-12-05)
**Implemented:** the two permission hardening fixes above; 4 unit tests (295 total) and 4 browser tests (technician on a phone, QR sign-in, permission matrix as the Owner, read-only viewer across the new modules).
**Known limits:** all checks run in the browser; a user with developer tools can bypass them (no backend).
