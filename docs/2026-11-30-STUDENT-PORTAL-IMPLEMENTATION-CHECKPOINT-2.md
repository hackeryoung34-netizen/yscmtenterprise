# Student Portal implementation checkpoint — 2026-11-30

## New live and database checks

Read-only checks were run against the live domain and Neon project `rough-paper-00162484`, branch `br-super-queen-bh0pn704`, database `yscmt_student_portal`.

### Current database inventory

| Table | Rows |
|---|---:|
| `users` (legacy identities) | 5 |
| `student_profiles` | 0 |
| `enrollments` | 0 |
| `student_identity_links` | 0 |
| `student_account_claims` | 0 |
| `student_portal_roles` | 0 |

The identity bridge, claim table and role table exist but are empty. There are no linked Better Auth identities, issued claims, or Student Portal roles at this checkpoint.

### Runtime database privileges

The `yscmt_portal_auth_app` role has CRUD only on Better Auth's `user`, `session`, `account`, and `verification` tables, plus SELECT on `courses` and `student_certificates`. It has no direct table grants on legacy users, profiles, identity links, claims, roles, enrolments, lessons, progress, exams, payments, or teacher tables. No `portal_api` SQL functions currently exist.

This is a useful least-privilege boundary. Do not widen this role to make feature development easier.

## Implementation decision

The next backend layer must be a dedicated, server-only Student Portal data-access role and narrowly scoped PostgreSQL functions. The existing Better Auth role remains responsible only for authentication storage and public catalogue reads.

Before applying any database migration:
1. Create and test on a disposable Neon branch.
2. Review the function-owner role, function-login role, table-level grants, function signatures and fixed search paths.
3. Ensure functions resolve the legacy user ID from the validated Better Auth session identity mapping, never from a browser-supplied ID.
4. Add read-only functions first: current profile, own enrolments, own progress and own certificates.
5. Test unauthenticated, unlinked, cross-student and role-denied cases.
6. Only then add profile updates, lesson completion, exams, payments, claim redemption and privileged role administration in separate reviewed stages.

## Release blockers remain

- No verified account activation/claim flow.
- No linked student identity.
- No active student, teacher or admin roles.
- No protected student APIs.
- No successful credential sign-in/session lifecycle test.
- No operational admin workspace.
- No authenticated enrolment, lessons, progress, exams or payments flow.

Do not create an account or grant an admin role based only on an email address or a legacy email-verification timestamp. Do not create passwords, sessions, claim tokens, or role rows by hand. The first admin must prove control of the selected mailbox through a secure activation method before role provisioning.

## Live service status

The live custom domain previously returned HTTP 200 for `/portal`, `/portal/signin`, and `/portal/admin`; the Better Auth health route returned 200; anonymous session lookup returned `null`; and the public catalogue returned four active courses. These checks prove routing and public reads only, not authenticated feature completion.

No production credentials, DNS, database grants, student records, or Hatchable services were changed during this checkpoint.
