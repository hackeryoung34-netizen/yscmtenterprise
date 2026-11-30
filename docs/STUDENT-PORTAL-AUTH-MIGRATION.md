# Student Portal identity and authentication migration

Updated: 2026-11-30

## Audit findings

A read-only inspection of the migrated Neon database `yscmt_student_portal` confirmed:

- `public.users` contains 5 legacy user records.
- All 5 have an email address and a non-null `email_verified_at`.
- The legacy table has identity/profile fields (`id`, `email`, `name`, `image`, `hatchable_user_id`, `google_sub`, timestamps), but no portable password hashes or session credentials.
- `public.student_profiles` currently contains 0 rows and `public.enrollments` contains 0 rows in the migrated copy.
- Existing student-owned records refer to the legacy `users.id` string. That identifier must remain stable.

Legacy passwords and browser sessions cannot safely be copied from the available export. Existing users must complete a secure account activation/reset process.

## Approved destination architecture

**Use Neon PostgreSQL for the Student Portal database and identity store. Do not use Supabase or Supabase Auth for this migration.** The separate Supabase projects are outside this migration and must not be restored, upgraded, or made a dependency of the new portal.

- Student Portal application data and identity tables live in the dedicated Neon database `yscmt_student_portal`.
- Connect and AdForge AI continue to use their own dedicated Neon databases.
- Authentication uses Better Auth in Vercel serverless functions, configured to use the Student Portal Neon database only.
- Passwords must be stored only as strong salted password hashes using the library's supported secure password-hashing implementation; never store plaintext passwords.
- Sessions must use high-entropy opaque tokens, delivered in Secure, HttpOnly cookies. Enforce expiry, rotation/revocation and CSRF protections.
- Account activation/reset tokens must be single-use, expiring, random, and stored only as hashes in Neon.
- Keep database credentials server-side in encrypted Vercel environment variables; use a least-privilege Neon application role, not the database owner.

## Existing-account migration

1. Preserve every legacy `public.users.id` as the student ownership key for enrolments, certificates, payments, progress and audit relationships.
2. Create an explicit identity mapping table in Neon between the authentication-library user ID and the legacy user ID. Both sides must have unique constraints.
3. Existing users must complete a verified account-claim/activation flow before the mapping is created. Do not link accounts based on an email address supplied by the browser.
4. No password can be carried over because no portable legacy password hash exists in the export.
5. Do not fabricate credentials or send password resets without a configured delivery mechanism. Until a verified delivery method is configured, an authorized admin may issue a single-use activation link for manual delivery.
6. New accounts must create their auth identity, legacy user row and mapping safely, with transactional consistency where possible.

## Authorization requirements

- Enforce student, teacher and admin roles on the server for every protected API route.
- A valid student session must never grant teacher or admin access.
- Derive the user and legacy user ID from the validated server session, never from client-supplied IDs.
- Enforce ownership in SQL queries for profiles, enrolments, lessons, progress, exams, submissions, certificates and payments.
- Rate-limit sign-in, activation, password-reset and sensitive account actions; write security audit events.
- Never expose password hashes, session tokens, activation tokens, database URLs or provider secrets in responses or logs.

## Better Auth runtime added to the migration branch

The migration branch pins `better-auth` to `1.7.29` and adds the `pg` driver. `api/_lib/student-auth.js` configures Better Auth against `YSCMT_STUDENT_PORTAL_DATABASE_URL`, uses the canonical `BETTER_AUTH_URL`, requires a 32-character `BETTER_AUTH_SECRET`, enables secure cookies, and exposes the handler through the existing shared Vercel function at `/api/student-portal/auth/*`. The route is dispatched before request-body parsing so Better Auth can read its own request stream.

Public self-registration is deliberately disabled (`disableSignUp: true`). This prevents arbitrary visitors from creating student accounts before the verified legacy-account claim process and role assignment are ready. Preview health and anonymous session endpoints have been reported passing; that does not prove successful sign-in or account activation.

The SQL foundation is `migrations/024_student_portal_auth_foundation.sql`. It defines Better Auth-style PostgreSQL user/session/account/verification tables, a unique auth-user ↔ legacy-user mapping, hashed single-use account-claim tokens, and server-side Student/Teacher/Admin role assignments. It preserves `public.users.id` and does not pre-seed or grant an administrator role.

**Schema status (2026-11-30):** the additive SQL foundation has been applied successfully in one Neon transaction to the dedicated `yscmt_student_portal` database. A read-only verification confirmed all seven expected tables exist: `user`, `session`, `account`, `verification`, `student_identity_links`, `student_account_claims` and `student_portal_roles`. A Better Auth CLI schema generation/parity comparison remains outstanding; if the CLI reports differences, create a reviewed follow-up migration rather than blindly re-running generated SQL. The legacy `users.id` type was verified as text before adding identity foreign keys. No authentication credentials, sessions, account links, activation tokens or roles have been created.

The currently documented runtime database role has CRUD access to the four Better Auth tables and SELECT access to `courses` and `student_certificates`; it does **not** have grants on `student_identity_links`, `student_account_claims` or `student_portal_roles`. Do not implement account claims or role administration using that restricted role. A separately scoped privileged server-side path and reviewed grant policy are required first.

## Implementation gates

Before enabling authenticated student routes:

- Keep Better Auth configuration in Preview until protected routes and account-claim acceptance tests pass; no Production auth environment variables or domain cutover have been approved.
- Generate and review the exact Better Auth 1.7.29 PostgreSQL schema and compare it with the applied core tables; use a reviewed follow-up migration if differences are found.
- Replace any Neon owner connection with the intended least-privilege application role before production use.
- Test sign-in, session retrieval, sign-out, cookie flags and expiry using a properly provisioned account.
- Implement account activation, sign-in, sign-out, session expiry/revocation and password recovery.
- Configure a verified email delivery provider or retain a controlled admin-issued, manually delivered activation-link process.
- Verify all five legacy accounts can be claimed without changing their legacy IDs.
- Verify unauthenticated requests receive 401; student sessions cannot call teacher/admin routes; expired, revoked and reused tokens are rejected.
- Verify all authorization and payment workflows against the migrated Neon data before production cutover.

## Current status

The Neon data copy and table-level row-count comparison are complete. The additive Better Auth and identity foundation is applied and verified in the dedicated Student Portal Neon database. The Vercel Preview build for commit `a490352` was reported READY; branch-scoped Better Auth environment variables are configured, and live anonymous auth health/session plus public course/certificate route checks passed. The course endpoint returned HTTP 200 with 4 active courses; an invalid certificate code returned the expected HTTP 404; auth health returned HTTP 200; anonymous session lookup returned HTTP 200 with null. A later documentation-only commit also produced a READY Vercel Preview deployment.

Still incomplete and not production-verified: exact CLI schema comparison, successful sign-in/sign-out/password tests, account provisioning and claim links, protected student/teacher/admin API authorization, remaining Student Portal APIs, and the Connect and AdForge AI application migrations. Production environment variables and domain routing have not been changed. No existing account has been linked, no password reset has been sent, and no user credentials have been changed.

**Hatchable status:** the user confirmed all Hatchable projects are deleted. They are unavailable as runtime services or rollback. Continue using the independent archived source and Neon databases as migration references. Do not attempt to recreate Hatchable as a dependency.

## First administrator bootstrap decision (2026-11-30)

The owner selected `yscmtenterprise@gmail.com` as the intended first administrator email.

A read-only check of the dedicated Neon database found:
- Exactly one legacy `public.users` record with this email.
- That legacy record has `email_verified_at` populated.
- No Better Auth `public.user` record currently exists for this email.
- No active `admin` role currently exists.

This is an identity match, not proof of current mailbox control. Do not create an authentication account, attach the legacy identity, or grant an administrator role solely from this email selection or the legacy verification flag. The owner must complete a secure activation step proving control of the selected mailbox (or another explicitly approved identity-verification process). The activation token must be random, single-use, short-lived, stored only as a hash, and issued through a server-side privileged path that is separate from the restricted Better Auth runtime role. Do not ask the owner to send a password in chat.

After successful activation, create the Better Auth account with a password set by the owner through the secure activation page, link it to the matching legacy user ID, and grant the initial `admin` role in a single audited transaction. Then test sign-in, session retrieval, sign-out, and a server-protected admin endpoint before declaring admin access operational. Email delivery is not yet confirmed as configured, so no activation message has been sent and no account or role has been created.
