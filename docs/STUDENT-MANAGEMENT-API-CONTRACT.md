# Student Management API Contract

**Status:** Phase 1 student-profile API implemented on the feature branch only; not connected to production.

## 1. Hosting and routing constraint

The existing Vercel Hobby project is checked by `scripts/build-check.js`, which enforces a maximum of 12 top-level API function files. Do not create a new top-level `api/students.js` function.

When implementation is approved, expose the student operations through the existing `api/revenue.js` function using a dedicated route (for example, `?route=admin-students`) and a separate helper module under `api/_lib/`. Add only the minimum required Vercel rewrite if a clean public route is needed, and update the build-check route assertions in the same change. This preserves the existing function count.

## 2. Authentication and authorization

1. Every request must validate the existing YSCMT Central Admin bearer token server-side using the established `centralAdminAuth` flow.
2. Every student-management request must then require `auth.role === "super_admin"` for Phase 1. A hidden menu item or browser-side role check is never sufficient.
3. Return `401` for missing/invalid sessions and `403` for valid non-Super-Admin sessions.
4. Do not accept a user ID, role, permissions object, or claimed identity from the request body as proof of authorization.
5. Do not create student logins or alter Supabase Auth as part of Phase 1. Student self-service identity is deferred until separately approved.

## 3. Database isolation

- Use a dedicated Neon PostgreSQL database and a server-only connection variable named `STUDENT_DATABASE_URL`; it is configured in Vercel as a sensitive Production-only variable and points to the dedicated Neon production branch.
- Do not reuse the Revenue database, Template Store data, or any legacy Hatchable data.
- The database client must be created in a server-only module. Never expose the connection string or database credentials to HTML, browser JavaScript, logs, or API responses.
- If `STUDENT_DATABASE_URL` is missing, return a safe `503` configuration response. Do not silently fall back to the Revenue database.
- Keep student tables and student audit records in the dedicated student database.

## 4. Proposed route contract

All routes are authenticated and Super-Admin-only in Phase 1.

| Route | Methods | Purpose |
|---|---|---|
| `admin-students` | GET, POST | List students; create a student profile |
| `admin-student` | GET, PATCH | Read or update one student using a validated UUID |
| `admin-student-courses` | GET, POST, PATCH | Manage course records and active status |
| `admin-student-enrolments` | GET, POST, PATCH | Create and update enrolment status |
| `admin-student-attendance` | GET, POST | Read and record attendance |
| `admin-student-assessments` | GET, POST, PATCH | Manage assessments and results |
| `admin-student-certificates` | GET | Read certificate records; issuance remains disabled in Phase 1 |
| `admin-student-payments` | GET | Read verified payment references only |
| `admin-student-audit` | GET | Read student-module audit history |

The final public rewrite paths and query parameter names must match the existing routing conventions and be asserted in `scripts/build-check.js`. Do not add a new top-level API function merely to create these routes.

## 5. Request and response rules

- Use JSON request bodies for mutations; reject arrays, malformed JSON, oversized bodies, and unknown fields.
- Validate UUIDs, email addresses, enum values, lengths, required fields, and date formats on the server.
- Use parameterized Neon SQL only. Never concatenate user input into SQL.
- Use pagination with bounded page size (default 25, maximum 100), deterministic ordering, and validated search filters.
- Return only fields required by the admin screen. Do not return internal database metadata, secrets, password hashes, or unnecessary personal data.
- Return `Cache-Control: no-store` on every student response.
- Use consistent JSON errors: `400` invalid input, `401` unauthenticated, `403` unauthorized, `404` missing record, `409` conflict, `405` unsupported method, and `503` unavailable database/configuration.
- Enforce method allowlists and set the `Allow` response header on `405`.

## 6. Audit and data integrity

- Record the authenticated admin UUID, action, target record, timestamp, and a minimal before/after change summary for every student-data mutation.
- Never place full student contact details, credentials, payment credentials, or sensitive free-text content in audit JSON.
- Use database constraints for unique student identifiers, foreign keys, unique enrolment attempt numbers per student/course, and valid status values.
- A student may enrol in the same course more than once. Each retake is a separate enrolment row with its own `attempt_number`; attendance, assessment results and certificates must reference that exact enrolment.
- Use transactions for multi-table changes that must succeed or fail together.
- Do not hard-delete student records through ordinary admin endpoints. Use an approved archival/deactivation process with an audit trail.
- Payment information is read-only and must be matched to a trusted, verified payment source. No endpoint may manually mark an invoice or payment as paid.

## 7. Phase 1 endpoints deliberately excluded

- Student sign-up, student login, password reset, or student self-service portal.
- Bulk import, bulk delete, or destructive data migration.
- Certificate PDF generation, public certificate verification, or issuance.
- Payment initiation, refunds, payment edits, or manual payment approval.
- Any write to Revenue or Template Store databases.

## 8. Required tests before production

1. No bearer token → `401`.
2. Expired/invalid bearer token → `401`.
3. Active non-Super-Admin account → `403`.
4. Super Admin with a valid session → permitted only for the route's allowed method.
5. Missing student database configuration → `503`, with no Revenue database fallback.
6. Invalid UUID, oversized payload, unknown fields, invalid enum, and malformed date → `400`.
7. Duplicate student identifiers or duplicate enrolment attempt numbers → safe `409`; separate retake attempts for the same student/course are permitted.
8. Cross-student or cross-enrolment references that do not exist → safe `404` or `400` according to contract.
9. Mutation creates an audit record in the student database.
10. Responses contain no-store headers and no secret/internal fields.
11. Student operations do not alter Revenue or Template Store records.
12. Build check confirms no more than 12 top-level Vercel API functions and all route rewrites are correct.

## 9. Approval gates

Before implementation, confirm the dedicated Neon student database, student profile fields, student identifier policy, enrolment rules, and retention/deletion policy. Before release, require a reviewed migration, endpoint tests, authorization tests, and a separate explicit approval for merging to `main` and deploying.

**Historical note:** This document began as a contract proposal. The Neon development database and Phase 1 student-profile API have since been provisioned/implemented as recorded below.

## Provisioned database target — 20 December 2026

The approved dedicated Neon project now exists:

- Project ID: `plain-shadow-37430540`.
- Project name: `YSCMT-Student-Management`.
- Database: `yscmt_students`.
- Default branch: `development` (`br-withered-leaf-bgqns6x6`).
- Application role: `yscmt_student_app` (database-scoped; no table DELETE; audit log UPDATE/DELETE denied).
- Initial schema and certificate/enrolment integrity refinement are applied and verified.

The server-only environment variable `STUDENT_DATABASE_URL` is configured in Vercel as a sensitive Production-only variable; it points to the dedicated Neon production branch and must never be exposed to browser code or committed. The connection string/password must not be committed to GitHub or sent to browser code. Do not use the owner role for the application. Do not deploy or enable API writes until the Vercel connection is configured and the endpoint implementation and tests are reviewed.

The database is currently an empty development database. The schema does not imply that any real student, course, payment, assessment or certificate records have been migrated.

## Implemented feature-branch slice — 25 December 2026

The first student-profile API slice is now implemented on `feature/student-management-admin`:

- `GET /api/admin/students` — paginated search by name, email or student number; optional status filter.
- `POST /api/admin/students` — create a student profile; student number is generated server-side.
- `GET /api/admin/students?id=<uuid>` — read one student profile.
- `PATCH /api/admin/students?id=<uuid>` — update name, email, phone or status; hard deletion is not supported.
- Every request validates the existing Central Admin bearer session and requires `super_admin` on the server.
- Student data uses only the dedicated `STUDENT_DATABASE_URL` client. Missing configuration returns a safe 503; no Revenue database fallback exists.
- Create/update statements append an audit event in the same PostgreSQL statement. Responses are marked `no-store`.
- The route reuses `api/revenue.js`; no new top-level Vercel function was added.

The first academic-management slice now implements course and enrolment list/create/update endpoints and connects them to the Student Admin Dashboard. Attendance, assessments, certificate workflows and verified-payment read-only integration remain future work. The production environment variable is configured, but the feature branch has not been merged or deployed. The user confirmed on 25 December 2026 that students may repeat a course. Migration `004_course_retake_support.sql` has been applied and verified on the Neon development branch. The student-number format still requires confirmation before real onboarding.


## Retake policy confirmed — 25 December 2026

The user confirmed that a student may enrol in the same course more than once. Migration `004_course_retake_support.sql` is committed on `feature/student-management-admin`. It adds a positive `attempt_number`, assigns each new attempt sequentially under a per-student/course transaction lock, and replaces the old unique student/course pair with a unique student/course/attempt constraint. The migration has been applied and verified on the Neon development branch. The database trigger assigns sequential attempt numbers under a transaction-scoped advisory lock; the application role retains SELECT/INSERT and no DELETE access.


## Retake migration applied — 25 December 2026

Migration `004_course_retake_support.sql` was applied in one transaction to Neon project `plain-shadow-37430540`, database `yscmt_students`, development branch `br-withered-leaf-bgqns6x6`. Verification confirmed:

- `attempt_number` is a non-null integer with default 1 and a positive-value check.
- The previous unique constraint on `(student_id, course_id)` is removed.
- `(student_id, course_id, attempt_number)` is unique.
- A BEFORE INSERT trigger allocates the next attempt number safely for each student/course pair.
- The application role can SELECT and INSERT enrolments and cannot DELETE them.
- Existing enrolment count remains zero; no student records were created or changed.

The migration was applied only to development. No production environment variable, merge or deployment was changed.


## Production preparation and academic APIs — 25 December 2026

- Neon production branch `br-dark-mouse-bg6x7ew2` was created from the reviewed development branch.
- Vercel project `yscmtenterprise` has a sensitive `STUDENT_DATABASE_URL` variable scoped to Production only, using the `yscmt_student_app` database role.
- `GET/POST/PATCH /api/admin/student-courses` supports course listing, creation, title/description updates and draft/active/archive status changes.
- `GET/POST/PATCH /api/admin/student-enrolments` supports enrolment listing, creation and safe status progression. The database assigns sequential retake attempt numbers.
- Both API families require the existing verified Central Admin bearer session and Super Admin role; mutations are audit logged and responses are no-store.
- The dashboard now includes course creation/archiving and enrolment creation/status progression. It does not import course prices or product records from Template Store.
- Attendance, assessments, certificate issuance/verification and payment integration remain outside this release slice.

The production branch is empty of real student/course data. No production deployment has been triggered yet; merge/release requires successful latest preview checks and a final smoke test.
