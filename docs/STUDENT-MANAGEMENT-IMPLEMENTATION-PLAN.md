# YSCMT Student Management — Implementation Plan

## Scope
Build a new Student Management module inside the existing Central Admin workspace at `/admin/`. The public homepage must not contain a Student Admin Dashboard link. The existing Admin Portal entry remains unchanged.

## Safety boundaries
- Work only on `feature/student-management-admin` until review and explicit approval.
- Do not deploy, merge into `main`, change DNS, or modify production environment variables.
- Do not delete or overwrite existing student, course, payment, or admin data.
- Do not reuse the Template Store database for student records.
- A dedicated student database and its migration require explicit approval before provisioning or applying schema changes.
- Keep payment status controlled by verified server-side payment events; never allow an admin UI to mark a payment paid manually.

## Proposed modules
1. Student profiles: identity/contact details, status, timestamps, searchable list.
2. Courses: course catalogue and course status.
3. Enrolments: student/course relationship, enrolment status and dates.
4. Attendance: session-level attendance records.
5. Assessments: quizzes, attempts, scores and grading.
6. Certificates: eligibility, issuance metadata and verification code.
7. Payments: read-only payment/order view linked to verified transactions.
8. Audit history: actor, action, target, timestamp and safe metadata.

## Access model
- `students.read`: view student records and course/enrolment summaries.
- `students.manage`: create/update student profiles, courses and enrolments.
- `attendance.manage`: record and correct attendance.
- `assessments.manage`: manage quizzes and grading.
- `certificates.manage`: issue/revoke certificates with audit records.
- `student_payments.read`: view payment status only.
- Super Admin retains full access through the existing Central Admin authorization check.
- All API routes must verify the bearer session and permissions server-side. Hiding UI controls is not authorization.

## Proposed API surface

The project currently routes its server operations through the existing `api/revenue.js` Vercel function and helper modules under `api/_lib/`. The Vercel Hobby build check enforces a maximum of 12 top-level API function files. Do not add a new top-level Student API function unless the hosting limit and deployment plan have first been reviewed.

When implementation is approved, expose the student operations through the existing function using dedicated route identifiers and a separate student-management helper module. The exact public rewrite paths must be defined in `vercel.json` and asserted in `scripts/build-check.js` in the same code change.

Proposed operations:
- Student profiles: list/create/read/update.
- Courses: list/create/update/archive.
- Enrolments: list/create/update status.
- Attendance: list and record attendance.
- Assessments: list/create/update and record results.
- Certificates: list only in the first API release; issuance/revocation requires a separate reviewed workflow.
- Student payments: read-only verified payment references only.
- Student audit: read-only audit history.

Every route must validate the existing Central Admin bearer session server-side and require Super Admin for Phase 1. Do not accept role claims from the browser. Do not silently fall back to the Revenue database if the dedicated student database is not configured. See `STUDENT-MANAGEMENT-API-CONTRACT.md` for the detailed contract.


## Data and privacy design
- Use a dedicated database, separate from Template Store and Revenue databases.
- Use UUID primary keys, foreign keys, created/updated timestamps and explicit status constraints.
- Minimise personal data; do not store passwords or payment-card data.
- Keep sensitive student data out of client-side storage and logs.
- Apply least-privilege database credentials and row-level/server-side access controls.
- Record admin mutations in an append-only audit log.
- Define retention, export and deletion procedures before production launch.

## Delivery sequence
1. Confirm database provisioning approach and obtain approval.
2. Design and review schema/migrations without applying them.
3. Implement server-side authorization and read-only list endpoints.
4. Add the Admin Portal navigation and responsive Student Management UI.
5. Add controlled create/update workflows and audit logging.
6. Add attendance, assessments and certificate workflows.
7. Connect verified payment records read-only.
8. Test permissions, validation, mobile layout, data isolation and failure cases.
9. Request review before merge or production deployment.

## Acceptance checks
- No Student Admin Dashboard appears in the public homepage navigation.
- The existing Admin Portal link and other admin modules continue to work.
- Users without the relevant permission receive server-side 403 responses.
- Super Admin can access the module only after normal session verification.
- No student records are exposed to unauthorised users.
- No payment can be manually changed to paid from this module.
- All mutations have audit entries and validation.
- No production deployment occurs before explicit approval.

## Progress update — 20 December 2026

The user approved provisioning the dedicated Neon student database and its initial tables. The following foundation is now in place on the feature branch's target development database:

- Neon project `YSCMT-Student-Management` (`plain-shadow-37430540`), region `aws-eu-central-1`, PostgreSQL 18.
- Database `yscmt_students` on default branch `development` (`br-withered-leaf-bgqns6x6`).
- Nine education-domain tables, indexes, status checks, foreign keys and enrolment/course integrity constraints.
- Database-scoped application role `yscmt_student_app`; DELETE is revoked on all tables and audit logs are append-only for this role.
- SQL migrations are stored under `database/student-management/` for source control and review.

### Remaining implementation gates

1. Confirm student-number format and whether repeat enrolments/retakes must be supported before student records are entered.
2. Implement the server-only Neon client and Super-Admin-only student API routes using the existing Central Admin authentication.
3. Configure `STUDENT_DATABASE_URL` as a sensitive Production-only Vercel variable after the dedicated Neon production branch is created and verified.
4. Add automated API authorization, validation, audit and database-isolation tests.
5. Review and approve merge/deployment separately.

No production environment variable, live deployment, student data, course records, payment records or student login has been created.

## Progress update — 25 December 2026

The first Student Admin Dashboard implementation slice has been added to `feature/student-management-admin`:

- Added a server-only Neon client that requires `STUDENT_DATABASE_URL` and has no Revenue database fallback.
- Added Super-Admin-only student profile endpoints for paginated search, registration, reading a profile, and updating profile/status fields.
- Student numbers are generated server-side; profile create/update operations append an audit event in the same SQL statement.
- Added a single rewrite through the existing `api/revenue.js` function; the top-level Vercel API function count is unchanged.
- Connected the Admin Portal Student Admin Dashboard to the profile API with registration, search, refresh and activate/deactivate controls.
- Added build-check assertions for route wiring, server-side Super Admin enforcement, separate DB client, no-store responses and audit writes.

**Not yet complete:** course and enrolment management, attendance, assessments, certificate workflows, verified-payment read-only integration, and full automated API tests. The Vercel preview build is pending at the time of this update. The dedicated Neon production branch and Production-only Vercel `STUDENT_DATABASE_URL` are now provisioned. The feature branch has not been merged to `main` and no production deployment has been triggered.

The user confirmed that a student may repeat a course. Migration `004_course_retake_support.sql` has been applied and verified on the Neon development branch. It assigns each enrolment a distinct attempt number and preserves enrolment-specific attendance/results/certificates. The final student-number format remains to be confirmed before real onboarding. The current API generates an internal `YSCMT-YYYY-XXXXXXXX` identifier server-side; this can be revised before production use.


## Progress update — retake policy confirmed

The user confirmed that students may repeat the same course. A development migration has been prepared at `database/student-management/004_course_retake_support.sql` on `feature/student-management-admin`. It backfills attempt numbers for any existing rows, removes the previous one-enrolment-per-course restriction, adds uniqueness for each attempt, and uses a transaction-scoped advisory lock to allocate sequential attempts safely under concurrent inserts. The migration has not been run against Neon; explicit approval is required before applying this constraint-changing migration.


## Progress update — retake migration applied

Migration `004_course_retake_support.sql` was successfully applied transactionally to the dedicated Neon development database. The old one-course-per-student uniqueness rule is replaced by a unique attempt number per student/course, with a database trigger allocating sequential attempts safely. Schema and application-role privileges were verified; the enrolment table remains empty. Production has not been touched.


## Production preparation — 25 December 2026

- Created Neon branch `production` (`br-dark-mouse-bg6x7ew2`) from the verified development branch. It contains the reviewed schema and uses the dedicated `yscmt_student_app` role.
- Added Vercel environment variable `STUDENT_DATABASE_URL` as a sensitive secret, scoped to the `production` target only. The connection string is never committed or shown in logs.
- Added Super-Admin-only course and enrolment APIs on this feature branch, with server-side validation, audit events, status transition rules and sequential retake support.
- Connected Course Management and Enrolment Management forms/lists to the Admin Portal Student Admin Dashboard. Courses are created manually by Super Admin; no unverified catalogue or Template Store products are imported.
- Added Vercel rewrites and build-check assertions for the new API routes.

**Release gate:** The current feature branch is still separate from `main`. The latest feature preview builds must be checked, the full source/courses policy reviewed, and the merged production deployment verified before describing the Student Management module as live. No production data has been entered.
