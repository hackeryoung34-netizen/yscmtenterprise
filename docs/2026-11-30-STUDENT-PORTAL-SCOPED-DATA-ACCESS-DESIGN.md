# Student Portal scoped database access design

Updated: 2026-11-30

## Decision

Do not widen the Better Auth runtime role. Keep `yscmt_portal_auth_app` limited to the four Better Auth core tables plus read-only access to the public course catalogue and certificate verification data.

Protected Student Portal data must be accessed through a second, server-only data-access boundary. The preferred design is a small set of PostgreSQL functions owned by a non-login migration/owner role, with narrowly scoped `EXECUTE` grants to a dedicated application role. Do not grant the runtime role table-level access to legacy student, payment, exam, teacher, or administrator tables.

This document is a design specification only. It does not create roles, functions, grants, credentials, or production environment variables.

## Verified schema facts

Read-only Neon schema inspection of project `rough-paper-00162484`, branch `br-super-queen-bh0pn704`, database `yscmt_student_portal` confirmed:

- `users.id` is the stable legacy student identifier and has type `text`.
- `student_identity_links` maps one Better Auth `auth_user_id` to one legacy `legacy_user_id`; both columns are unique and foreign-key constrained.
- `student_profiles.user_id`, `enrollments.user_id`, `lesson_progress.user_id`, `student_certificates.user_id`, `payment_submissions.user_id`, and `paystack_payments.user_id` use the legacy text ID.
- Enrolments are unique per legacy user/course and have statuses `pending`, `approved`, `completed`, or `rejected`.
- Lesson progress is unique per legacy user/lesson.
- Claims store a 64-character lowercase SHA-256 token hash, expiry, optional consumption time, and optional issuing legacy user ID.
- Portal roles are constrained to `student`, `teacher`, and `admin`.
- Teacher/course assignments bind a legacy teacher ID to a course UUID.
- The Better Auth runtime role currently has no table grants on the identity bridge, claims, roles, profiles, enrolments, lessons, progress, exams, payment, or teacher tables.

## Trust boundary

1. The Vercel API validates the Better Auth cookie/session server-side.
2. The API obtains the authenticated Better Auth user ID from the validated session object. Never accept an auth user ID or legacy user ID from a request body, query string, or route parameter as proof of identity.
3. The API calls only the narrowly granted SQL functions using a separate server-only connection role.
4. The SQL functions resolve the auth-user-to-legacy-user mapping internally. They do not accept a legacy user ID from the browser.
5. Each function enforces its own ownership and role rules and returns only the minimum columns needed by that endpoint.
6. The database owner connection is never used by a Vercel request handler. No secrets are returned to clients or written to logs.

A database function that accepts an auth user ID still relies on the server to supply the ID from a validated session. This is an explicit trust boundary: anyone holding the server-only function credential could invoke functions for arbitrary auth IDs. Mitigate this with a separate secret role, restricted function surface, secret rotation, rate limits, audit logging, and no exposure of the credential to browser bundles. If a stronger per-session database proof is later required, design it separately rather than pretending a caller-supplied session identity is independently authenticated by PostgreSQL.

## Function design and minimum privileges

Use a dedicated non-login function-owner role and a separate login role for the Vercel data API. The function owner receives only the underlying table privileges required by reviewed functions. The login role receives `USAGE` on the function schema and `EXECUTE` only on the explicitly approved functions. Revoke default `PUBLIC` execute privileges on these functions.

Every `SECURITY DEFINER` function must:
- Set a fixed safe `search_path` (prefer `pg_catalog, public` with all referenced objects schema-qualified).
- Avoid dynamic SQL.
- Validate nulls, IDs, limits, and allowed status transitions.
- Derive the legacy ID from `student_identity_links` inside the function.
- Apply ownership predicates in every query and mutation.
- Return a narrow, explicit table/record shape; never return password hashes, auth account data, claim token hashes, gateway payloads, or admin-only notes.
- Record privileged or security-sensitive actions in an audit table.
- Be reviewed for execution grants after creation.

Proposed student-safe function surface (names are placeholders until SQL review):
- `portal_api.current_student_profile(auth_user_id)`
- `portal_api.update_student_profile(auth_user_id, allowed_profile_fields)`
- `portal_api.list_my_enrolments(auth_user_id)`
- `portal_api.list_entitled_course_lessons(auth_user_id, course_id)`
- `portal_api.mark_lesson_complete(auth_user_id, lesson_id)`
- `portal_api.list_my_progress(auth_user_id)`
- `portal_api.list_my_certificates(auth_user_id)`
- `portal_api.list_my_payment_status(auth_user_id)`

Do not expose payment submission file storage keys, raw payment gateway payloads, or another student's payment records. Payment initialization and webhook verification require a separate reviewed flow.

## Teacher and administrator separation

Student functions must never return teacher/admin data or accept a requested role. Teacher functions must independently verify an active teacher role and the relevant `teacher_course_assignments` row for every course-scoped operation. Admin functions must independently verify an active `student_portal_roles.role = 'admin'` row and must write an audit event for privileged changes.

Do not create or seed any teacher/admin role during this stage. Role assignment and account claims remain blocked until a separately reviewed privileged workflow is implemented.

## Account claim requirements

A claim acceptance function must atomically:
- Hash/compare the supplied high-entropy token without storing or logging the raw token.
- Require an unexpired, unconsumed claim.
- Lock the claim row to prevent concurrent replay.
- Verify that the authenticated Better Auth identity is not already linked.
- Verify that the legacy identity is not already linked.
- Create exactly one identity link and consume the claim in the same transaction.
- Record an audit event without storing the raw token.

Claim issuance must be a separate admin-authorized operation. Never link by email address alone. Do not issue claims until a verified email delivery provider or a controlled manual delivery procedure is explicitly ready.

## Endpoint implementation order

1. Implement a shared Better Auth session resolver and reject absent/expired sessions with 401.
2. Implement the scoped database client using a dedicated server-only environment variable, not the Better Auth role and never the database owner.
3. Implement read-only `/api/student-portal/me`, `/my-courses`, `/progress`, and `/certificates` using the scoped function surface.
4. Implement course lesson access only after checking an approved/completed enrolment or an explicitly assigned teacher role.
5. Implement profile updates and idempotent lesson completion.
6. Implement exams with server-side attempt/time/answer validation; do not return answer keys before submission.
7. Implement payment initialization and webhook verification as a separate idempotent flow.
8. Implement account claims and role administration only after the privileged workflow and audit path are reviewed.

## Required security tests

For every protected endpoint, test:
- No cookie, invalid cookie, expired session, revoked session: 401.
- Authenticated user without an identity link: no legacy data disclosure.
- Student A requesting Student B's legacy ID, enrolment, lesson, progress, certificate, or payment: denied or empty; request-supplied IDs never override session identity.
- Student calling teacher/admin endpoints: 403.
- Teacher accessing an unassigned course: 403.
- Inactive teacher/admin role: 403.
- Replayed, expired, consumed, or concurrently redeemed claim token: rejected.
- Repeated lesson completion: idempotent.
- Payment webhook replay and client-forged payment success: no duplicate credit or enrolment approval.
- SQL role cannot directly SELECT/INSERT/UPDATE/DELETE protected application tables.
- SQL role can execute only the approved functions; `PUBLIC` cannot execute privileged functions.

## Release gate

This design does not authorize database mutations, production credentials, or domain cutover. Before implementation, review the exact SQL function definitions and grant matrix. Apply them first to a disposable Neon branch, verify positive and negative role tests, then promote the reviewed migration to the Student Portal branch. Production environment variables and `/portal` routing remain unchanged until all Preview end-to-end tests pass and the user explicitly approves cutover.
