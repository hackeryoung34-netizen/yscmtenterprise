# YSCMT Student Management — Database Design and Applied Schema

Status: the dedicated Neon development database is provisioned. Migrations 001–004 are applied to its `development` branch. This document combines the original design rationale with the verified current schema; it is not a production deployment.

## Database boundary
Use a dedicated PostgreSQL database for student records. Do not place student records in the Template Store database or the Revenue database. The existing Central Admin authorization remains the authority for identifying administrators and checking permissions; the student database stores education-domain data only.

## Identity and authorization
- Administrator identity is the Supabase Auth UUID obtained by verifying the bearer token server-side.
- Reuse the existing Central Admin role lookup in the Revenue database; never trust a role or permission sent by the browser.
- Proposed permissions: `students.read`, `students.manage`, `courses.read`, `courses.manage`, `enrolments.manage`, `attendance.manage`, `assessments.manage`, `certificates.manage`, `student_payments.read`.
- Super Admin access is granted by the existing Central Admin `*` permission, after session verification.
- Student-facing access is out of scope for this first admin release.

## Proposed tables

### `students`
- `id uuid primary key`
- `auth_user_id uuid unique null` — optional link to an authenticated student account; never assume email alone is identity.
- `student_number text unique not null`
- `full_name text not null`
- `email text null`
- `phone text null`
- `status text not null` — `active | inactive | suspended`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

### `courses`
- `id uuid primary key`
- `course_code text unique not null`
- `title text not null`
- `description text not null default ''`
- `status text not null` — `draft | active | archived`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

### `enrolments`
- `id uuid primary key`
- `student_id uuid not null references students(id)`
- `course_id uuid not null references courses(id)`
- `status text not null` — `pending | active | completed | withdrawn`
- `enrolled_at timestamptz not null default now()`
- `completed_at timestamptz null`
- `attempt_number integer not null default 1`, allocated by a database trigger for each new enrolment.
- Unique constraint on `(student_id, course_id, attempt_number)`; students may repeat a course and each attempt remains a distinct enrolment.

### `class_sessions`
- `id uuid primary key`
- `course_id uuid not null references courses(id)`
- `title text not null`
- `starts_at timestamptz not null`
- `ends_at timestamptz not null`
- `created_at timestamptz not null default now()`
- Check that `ends_at > starts_at`.

### `attendance_records`
- `id uuid primary key`
- `session_id uuid not null references class_sessions(id)`
- `enrolment_id uuid not null` — attendance is linked to the exact course attempt.
- `course_id uuid not null`; composite foreign keys enforce that the session and enrolment belong to the same course.
- `status text not null` — `present | absent | late | excused`
- `recorded_by uuid not null` — verified administrator UUID
- `notes text not null default ''`
- `created_at timestamptz not null default now()`
- Unique constraint on `(session_id, student_id)`.

### `assessments`
- `id uuid primary key`
- `course_id uuid not null references courses(id)`
- `title text not null`
- `assessment_type text not null` — `quiz | assignment | exam`
- `max_score numeric(8,2) not null check (max_score > 0)`
- `status text not null` — `draft | published | closed`
- `created_at timestamptz not null default now()`

### `assessment_results`
- `id uuid primary key`
- `assessment_id uuid not null references assessments(id)`
- `enrolment_id uuid not null`; composite foreign keys enforce that the assessment and enrolment belong to the same course.
- `course_id uuid not null`.
- `score numeric(8,2) not null check (score >= 0)`
- `graded_by uuid not null`
- `feedback text not null default ''`
- `graded_at timestamptz not null default now()`
- Unique constraint on `(assessment_id, student_id)`; enforce score not exceeding assessment max in the server transaction.

### `certificates`
- `id uuid primary key`
- `student_id uuid not null references students(id)`
- `course_id uuid not null references courses(id)`
- `certificate_number text unique not null`
- `verification_code text unique not null`
- `status text not null` — `issued | revoked`
- `issued_by uuid not null`
- `issued_at timestamptz not null default now()`
- `revoked_at timestamptz null`
- Unique constraint on `(student_id, course_id)` unless repeat certificates are required.

### `student_admin_audit_logs`
- `id bigserial primary key`
- `actor_user_id uuid not null`
- `action text not null`
- `entity_type text not null`
- `entity_id uuid null`
- `details jsonb not null default '{}'`
- `created_at timestamptz not null default now()`
- Append-only from the application; do not store passwords, tokens, full payment details, or unnecessary personal data.

## Payments
Do not duplicate card or bank details. Initially, expose a read-only view/API over verified payment records only after the source of truth is identified. The admin UI must not offer a manual `paid` toggle. A payment reconciliation design is pending inspection of the existing student-payment source and Paystack integration.

## Security and operational requirements
- Server-only database credential; never expose it to browser code.
- Parameterized SQL for all queries.
- Validate UUIDs, enums, lengths, numeric ranges, pagination and sort keys.
- Use transactions for enrolment, grading and certificate issuance.
- Apply least-privilege database role grants; no public database access.
- Do not add public RLS policies as a substitute for server authorization.
- Return only necessary fields; set `Cache-Control: no-store` on student APIs.
- Audit all create/update/suspend/grade/issue/revoke actions.
- Add rate limits to sensitive write endpoints.
- Backups and retention policy must be agreed before production launch.

## Open decisions before migration
1. Whether students need login accounts in this phase or only administrator-managed profiles.
2. ~~Whether repeated course enrolments/certificates are permitted.~~ Course retakes are permitted; each attempt has a separate enrolment and may have its own certificate.
3. Official student-number and certificate-number formats.
4. Whether courses are scheduled cohorts or self-paced.
5. Approved student data retention and deletion policy.
6. Payment source of truth and matching key for student tuition payments.

## Approval gate
Historical approval gate: the user approved the dedicated Neon development database and schema. Production environment variables, production data, merge and deployment remain separate approval gates.


## Additional relational integrity and implementation notes

The following constraints must be included in the reviewed migration or enforced transactionally before any live use:

- Add `unique (id, course_id)` to `enrolments` so dependent records can reference the exact student/course enrolment.
- Add `enrolment_id uuid not null` to `attendance_records` and reference `enrolments(id)`. The server must verify that the session's `course_id` matches the enrolment's `course_id`; do not allow attendance for a student who is not enrolled in that session's course.
- Add `enrolment_id uuid not null` to `assessment_results` and reference `enrolments(id)`. The server must verify that the assessment's `course_id` matches the enrolment's `course_id`.
- For attendance, enforce one record per `(session_id, enrolment_id)`, rather than only `(session_id, student_id)`.
- For assessment results, enforce one result per `(assessment_id, enrolment_id)`, rather than only `(assessment_id, student_id)`.
- Validate `score <= assessments.max_score` in a transaction that locks or safely reads the assessment row. A simple CHECK constraint cannot safely compare values in another table.
- Add a check that `completed_at` is null unless the enrolment status is `completed`, and require a completion timestamp when the status is completed (unless the business explicitly chooses a different workflow).
- Add checks for certificate revocation consistency: `revoked_at` is present when status is `revoked` and null when status is `issued`.
- Store timestamps as UTC `timestamptz`; format them for the admin's locale only in the UI.
- Add indexes for common admin filters: student status/name/email/student number, enrolment student/course/status, session course/start time, attendance session/status, assessment course/status, result assessment/enrolment, and audit created_at/entity.
- Use case-insensitive uniqueness for student email only if the business confirms email is unique per student. Do not assume a shared family email is invalid.
- Student number and certificate number generation must be server-side, collision-safe, and documented before implementation. Do not derive identifiers from names, phone numbers, or email addresses.

## Required domain validation

A successful foreign-key check alone is not enough for education workflows. The service layer must also validate that:
1. An attendance record belongs to an enrolment for the same course as the class session.
2. An assessment result belongs to an enrolment for the same course as the assessment.
3. A certificate is issued only for a completed and eligible enrolment, with all required assessments satisfied if the course requires them.
4. A revoked certificate cannot be re-issued using the same certificate number or verification code.
5. All state transitions are explicitly allowed; for example, a withdrawn enrolment must not silently become completed.

These notes refine the draft only. They do not create or alter a database, migration, or production record.

## Provisioning record — 20 December 2026

**Status: Dedicated Neon project and initial schema provisioned on the development branch. Not connected to the application or production.**

- Neon organization: `Yusufa` (Free plan).
- Project: `YSCMT-Student-Management`.
- Project ID: `plain-shadow-37430540`.
- Region: `aws-eu-central-1` (Frankfurt).
- PostgreSQL: 18.
- Default branch: `development` (`br-withered-leaf-bgqns6x6`).
- Database: `yscmt_students`, owned by `yscmt_student_owner`.
- Application role: `yscmt_student_app`, scoped to this database with read/write privileges; DELETE was revoked from all tables and UPDATE/DELETE were revoked from the audit log table.
- Verified application-role privileges: SELECT/INSERT/UPDATE allowed on student records; DELETE denied; audit INSERT allowed; audit UPDATE/DELETE denied.
- Nine tables and supporting indexes were created and verified. No student records, courses, payments, or certificates were inserted.
- A composite foreign-key refinement ensures a certificate's student and course must match its enrolment.
- Migration preparation was tested on temporary branches before applying to the development branch; temporary migration branches were deleted after application.

### Applied schema choices and remaining service rules

- Migration 004 removes the one-enrolment-per-student/course restriction and adds sequential `attempt_number` allocation with a transaction-scoped advisory lock. Each attempt has its own enrolment UUID.
- Attendance and assessment results use composite foreign keys so records cannot associate an enrolment with a different course.
- Certificate records are structurally linked to the matching student/course enrolment. The service must still verify completion and eligibility before any issuance; issuance is not implemented.
- Assessment score upper-bound validation (score must not exceed the assessment maximum) remains a transactional service-layer responsibility.
- Student number, certificate number, and verification-code generation remain server-side implementation responsibilities.
- Payment tables and payment integration were intentionally not created because the trusted payment source has not yet been identified.

### Not yet completed

- No application connection string has been added to Vercel or any other host.
- Student profile API endpoints and the first Student Admin Dashboard data actions are implemented on the feature branch only. Course/enrolment endpoints remain to be built.
- No production branch, production deployment, student login, bulk import, or payment writes exist.
- Database access remains through the Neon project only; the application role password is not published in this repository or browser code.


## Retake migration verification — 25 December 2026

Migration `004_course_retake_support.sql` was applied transactionally to the Neon development branch. Verified state:

- `enrolments.attempt_number` is an integer, NOT NULL, default 1, with a positive-value check.
- The old unique constraint on `(student_id, course_id)` is absent.
- `(student_id, course_id, attempt_number)` is unique.
- A BEFORE INSERT trigger assigns the next attempt number while holding a transaction-scoped advisory lock for that student/course pair.
- `yscmt_student_app` retains SELECT and INSERT and has no DELETE privilege on enrolments.
- The enrolment table remains empty; no student or course records were added.

This migration affects development only. The production database, Vercel environment, `main` branch and live site were not changed.
