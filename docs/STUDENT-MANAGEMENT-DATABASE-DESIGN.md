# YSCMT Student Management — Database Design Draft

Status: design-only proposal. This file is not an applied migration.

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
- Unique constraint on `(student_id, course_id)` unless repeat enrolment is explicitly required.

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
- `student_id uuid not null references students(id)`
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
- `student_id uuid not null references students(id)`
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
2. Whether repeated course enrolments/certificates are permitted.
3. Official student-number and certificate-number formats.
4. Whether courses are scheduled cohorts or self-paced.
5. Approved student data retention and deletion policy.
6. Payment source of truth and matching key for student tuition payments.

## Approval gate
Do not provision the database, create credentials, apply this schema, add production environment variables, or deploy until the user has reviewed and explicitly approved the database plan and operational cost/hosting choice.
