# Student Portal database privilege audit

Date: 2026-11-30
Neon project: `rough-paper-00162484`
Branch: `br-super-queen-bh0pn704`
Database: `yscmt_student_portal`

## Read-only verification

A fresh query against `information_schema.role_table_grants` confirmed that the application role `yscmt_portal_auth_app` has exactly these table-level privileges in the public schema:

- `user`, `session`, `account`, `verification`: SELECT, INSERT, UPDATE, DELETE.
- `courses`, `student_certificates`: SELECT only.
- No table-level grants were returned for `student_identity_links`, `student_account_claims`, `student_portal_roles`, `users`, `student_profiles`, `enrollments`, `course_lessons`, `lesson_progress`, exam tables, payment tables, or teacher/admin tables.
- No PUBLIC table-level grants were returned for the inspected public schema.

This confirms the least-privilege boundary is real in the database, not merely described in documentation.

## Engineering decision

Do not attach identity-claim, profile, enrolment, lesson, exam, payment, teacher or admin APIs to the existing `yscmt_portal_auth_app` connection. It cannot safely execute those operations, and granting it broad database-owner access would defeat the security boundary.

The next implementation needs a separate server-side data-access design with:
1. A narrowly scoped database role or carefully controlled privileged server function.
2. SQL operations constrained to the session-derived legacy identity.
3. No browser access to privileged credentials.
4. Explicit role and course-assignment checks for teacher/admin operations.
5. Negative tests proving one student cannot query or mutate another student's records.

Any future grants must be reviewed against exact SQL operations and tested with both permitted and denied requests before deployment. No grants were changed during this audit.
