# Student Portal API implementation map

Updated: 2026-11-30

## Database inventory verified

Read-only inspection of Neon project `rough-paper-00162484`, branch `br-super-queen-bh0pn704`, database `yscmt_student_portal` found 30 public tables. The runtime role `yscmt_portal_auth_app` can currently see only six tables: Better Auth core (`user`, `session`, `account`, `verification`) and the two public read-only resources (`courses`, `student_certificates`). This is intentional least privilege, not a missing-data condition.

The database owner catalog inspection confirmed the following application tables and key ownership fields:

| Feature | Tables | Ownership / key |
|---|---|---|
| Identity bridge | `users`, `student_identity_links`, `student_account_claims`, `student_portal_roles` | Legacy `users.id` is text; auth identity is separately mapped |
| Student profile | `student_profiles` | `user_id` text |
| Courses and enrolment | `courses`, `enrollments` | Course UUID; enrolment `user_id` text |
| Lessons and progress | `course_lessons`, `lesson_progress` | Lesson UUID; progress `user_id` text |
| Exams | `course_exams`, `exam_questions`, `exam_sessions`, `exam_attempts` | Exam UUID; attempt/session `user_id` text |
| Payments | `payment_submissions`, `paystack_payments` | Enrolment UUID; payment `user_id` text |
| Certificates | `student_certificates` | Certificate UUID/code; `user_id` text |
| Teaching | `teacher_roles`, `teacher_course_assignments` | Teacher `user_id` text and course UUID |
| Administration / classroom | `admin_audit_logs`, `classroom_announcements`, `classroom_attendance`, `classroom_messages`, `classroom_sessions`, `classroom_teacher_replies`, `site_settings` | Must be enforced by server-side role and ownership checks |

The Better Auth core and student identity foundation tables are additive and do not replace the legacy `users` table or its stable IDs.

## API implementation order

### A. Authentication and account claiming — blocked until secure DB access is designed

- Keep public self-signup disabled.
- Implement sign-in/session/sign-out using Better Auth and test actual credential flows.
- Implement an admin-authorized, single-use, expiring account-claim flow.
- Do not link by browser-supplied email. Preserve the legacy user ID.
- Do not create claim tokens until a reviewed server-side access path can write to `student_account_claims` and `student_identity_links` without giving the general auth runtime unrestricted database access.
- Provision roles only through an audited, separately authorized admin operation.
- Configure verified email delivery or a controlled admin-issued manual activation link.

### B. Student read APIs

After identity mapping and ownership enforcement:
- `GET /api/student-portal/me`: current profile, derived from the validated session.
- `GET /api/student-portal/my-courses`: only the current user's active enrolments.
- `GET /api/student-portal/courses/:courseId/lessons`: only for an entitled student or assigned teacher.
- `GET /api/student-portal/progress`: only the current user's progress.
- `GET /api/student-portal/certificates`: only certificates belonging to the current user.

### C. Student write APIs

- `PATCH /api/student-portal/me`: allowlisted profile fields only.
- `POST /api/student-portal/lessons/:lessonId/complete`: verify enrolment and lesson/course relationship; make completion idempotent.
- `POST /api/student-portal/exams/:examId/start` and `POST /api/student-portal/exams/:examId/submit`: verify course entitlement, active exam, attempt limits, timing and server-side scoring. Never return correct answers before submission.
- Payment initialization and webhook verification must be idempotent and tied to the authenticated enrolment. Never trust a client-reported payment success.

### D. Teacher and administrator APIs

- Teacher routes must require an active teacher role and an explicit assignment to the relevant course.
- Admin routes must require an active admin role verified on the server; UI route hiding is not authorization.
- Audit privileged changes in `admin_audit_logs`.
- No default admin or teacher account is to be invented or seeded.

## Security gates for every protected endpoint

1. Resolve the Better Auth session server-side from the request cookie.
2. Resolve the auth-user-to-legacy-user mapping server-side; never accept a legacy user ID from the request as authority.
3. Check active role and course assignment in the database.
4. Scope every query and mutation by the resolved legacy user ID or authorized course.
5. Validate request shape and method; reject unknown fields.
6. Apply rate limits to sign-in, claims, exams and payment actions.
7. Return generic errors and no secrets, answer keys, tokens, or other users' records.
8. Test both allowed and denied cases, including expired sessions and cross-user ID substitution.

## Release gate

Do not expose these protected routes to the public domain until schema parity, the scoped database access design, account claim, session lifecycle, role checks, ownership checks, payment verification and end-to-end tests pass on Preview. Production environment variables and `/portal` routing remain unchanged until explicit user approval.
