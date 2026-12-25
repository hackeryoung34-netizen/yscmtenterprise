# Student Admin Dashboard — Security Review

**Status:** Review of the feature branch only. No production deployment or database changes.

## Current implementation inspected

- The Student Admin Dashboard navigation item and panel are inside `/admin/`.
- The client requests `GET /api/revenue?route=admin-session` before showing the admin workspace.
- The server-side `adminSession` handler calls `centralAdminAuth`, which validates the Supabase Auth bearer token and checks an active row in `public.central_admin_roles`.
- The client currently displays the student section only when the verified role is `super_admin`.
- There is no Student Management API route in the current router, and the panel is explicitly marked setup-pending. It does not read or write student records.

## Security findings and required controls

1. **Client-side visibility is not authorization.** Hiding the navigation item and panel is only a user-interface convenience. Every future student API endpoint must independently call `centralAdminAuth` and enforce Super Admin authorization (or a deliberately approved student-specific permission) before querying data.
2. **No student data access yet.** Do not add student queries to the existing Revenue or Template Store handlers. Student records must use the separately approved student database described in `STUDENT-MANAGEMENT-DATABASE-DESIGN.md`.
3. **No secrets in the browser.** Database credentials and service-role credentials must remain server-side. Browser requests should carry only the existing user session token.
4. **Audit sensitive changes.** Create, update, enrolment, attendance, assessment, and certificate actions must record actor, target, action, timestamp, and a minimal change summary.
5. **Payments stay read-only.** Student payment status must come from a verified payment source. The student dashboard must not provide a manual “mark paid” action.
6. **Protect personal data.** Validate and normalize inputs server-side, use parameterized SQL, return only fields required by the UI, and prevent caching of private student responses.
7. **Test authorization explicitly.** Verify unauthenticated requests return 401; authenticated users without student permission return 403; the authorized Super Admin can access permitted operations; and invalid inputs cannot alter records.

## Release blockers

- Approval of a dedicated student database and its ownership/connection configuration.
- Agreement on student account model and required student profile fields.
- Implementation and review of server-side student API authorization.
- Database migration review, audit logging, and authorization tests.
- Separate approval before production environment changes, merge, or deployment.

## Current safety boundary

This review changes documentation only. It does not provision a database, migrate or delete data, modify environment variables, merge into `main`, or deploy the application.

## Follow-up source review — 20 December 2026

The feature-branch source was re-read after the initial review.

### Confirmed in source

- The Student Admin Dashboard navigation control is located inside the Central Admin sidebar in `admin/index.html`; it is not added to the public homepage navigation.
- The student panel is part of the same `/admin/` workspace and is labelled as setup-pending.
- The browser obtains its admin session from `GET /api/revenue?route=admin-session`. The corresponding server handler calls `centralAdminAuth`.
- `centralAdminAuth` checks the bearer token with Supabase Auth, then requires an active row in `public.central_admin_roles`.
- The client shows the student navigation and panel only when the server-verified role is `super_admin`.
- The Student Management route and student database queries are not yet present in `api/revenue.js`.
- The public homepage navigation retains its general Admin Portal entry; the Student Admin Dashboard is not a public navigation item.

### Validation not yet completed

- No authenticated browser session was available for an end-to-end click-through of the live admin workspace.
- The Vercel project API returned 403 in the previous access check, so production deployment status and runtime logs could not be verified.
- The build-check script was inspected, but it has not been executed against a local checkout in this session.
- No automated 401/403/Super Admin API tests exist yet for student endpoints because those endpoints have not been implemented.

### Review conclusion

The current feature-branch UI placement and the existing central-admin session gate are consistent with the requested separation. This is a source-level review, not a production verification or security certification. The next implementation milestone remains a separately approved student data source and server API; do not expose create/edit controls or display fabricated student counts before those services exist.

No source code, production configuration, database, or live data was changed during this follow-up review.
