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
- `GET/POST/PATCH /api/admin/students`
- `GET/POST/PATCH /api/admin/courses`
- `GET/POST/PATCH /api/admin/enrolments`
- `GET/POST/PATCH /api/admin/attendance`
- `GET/POST/PATCH /api/admin/assessments`
- `GET/POST/PATCH /api/admin/certificates`
- `GET /api/admin/student-payments`
- `GET /api/admin/student-audit`

These are proposed routes only; they are not yet implemented.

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
