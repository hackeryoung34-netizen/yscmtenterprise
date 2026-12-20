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
