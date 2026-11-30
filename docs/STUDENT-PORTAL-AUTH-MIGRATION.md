# Student Portal identity and authentication migration

Updated: 2026-11-30

## Audit findings

A read-only inspection of the migrated Neon database `yscmt_student_portal` confirmed:

- `public.users` contains 5 legacy user records.
- All 5 have an email address and a non-null `email_verified_at`.
- The legacy table has identity/profile fields (`id`, `email`, `name`, `image`, `hatchable_user_id`, `google_sub`, timestamps), but no portable password hashes or session credentials.
- `public.student_profiles` currently contains 0 rows and `public.enrollments` contains 0 rows in the migrated copy.
- Existing student-owned records refer to the legacy `users.id` string. That identifier must remain stable.

Hatchable passwords and browser sessions cannot safely be copied from the available export. Existing users must complete a secure account activation/reset process.

## Approved destination architecture

**Use Neon PostgreSQL for the Student Portal database and identity store. Do not use Supabase or Supabase Auth for the Hatchable migration.** The separate Supabase projects are outside this migration and must not be restored, upgraded, or made a dependency of the new portal.

- Student Portal application data and identity tables live in the dedicated Neon database `yscmt_student_portal`.
- Connect and AdForge AI continue to use their own dedicated Neon databases.
- Authentication must use a maintained Node.js authentication library compatible with Vercel serverless functions and PostgreSQL, configured to use the Student Portal Neon database only.
- Passwords must be stored only as strong salted password hashes using the library's supported secure password-hashing implementation; never store plaintext passwords.
- Sessions must use high-entropy opaque tokens, store only token hashes in Neon, and be delivered in Secure, HttpOnly, SameSite cookies. Enforce expiry, rotation/revocation and CSRF protections.
- Account activation/reset tokens must be single-use, expiring, random, and stored only as hashes in Neon.
- Keep database credentials server-side in encrypted Vercel environment variables; use a least-privilege Neon application role, not the database owner.

## Existing-account migration

1. Preserve every legacy `public.users.id` as the student ownership key for enrolments, certificates, payments, progress and audit relationships.
2. Create an explicit identity mapping table in Neon between the authentication-library user ID and the legacy user ID. Both sides must have unique constraints.
3. Existing users must complete a verified account-claim/activation flow before the mapping is created. Do not link accounts based on an email address supplied by the browser.
4. No password can be carried over from Hatchable because no portable password hash exists in the export.
5. Do not fabricate credentials or send password resets without a configured delivery mechanism. Until a verified delivery method is configured, an authorized admin may issue a single-use activation link for manual delivery.
6. New accounts must create their auth identity, legacy user row and mapping safely, with transactional consistency where possible.

## Authorization requirements

- Enforce student, teacher and admin roles on the server for every protected API route.
- A valid student session must never grant teacher or admin access.
- Derive the user and legacy user ID from the validated server session, never from client-supplied IDs.
- Enforce ownership in SQL queries for profiles, enrolments, lessons, progress, exams, submissions, certificates and payments.
- Rate-limit sign-in, activation, password-reset and sensitive account actions; write security audit events.
- Never expose password hashes, session tokens, activation tokens, database URLs or provider secrets in responses or logs.

## Authentication schema foundation added to the migration branch

A reviewed SQL foundation is now present at `migrations/024_student_portal_auth_foundation.sql`. It defines the Better Auth-compatible PostgreSQL user/session/account/verification tables, a unique auth-user ↔ legacy-user mapping, hashed single-use account-claim tokens, and server-side Student/Teacher/Admin role assignments. It preserves `public.users.id` and does not pre-seed or grant an administrator role.

**Important:** this SQL file is committed to the migration branch but has **not** been applied to Neon. No authentication credentials, sessions, account links, activation tokens or roles have been created. Apply it only after the Better Auth configuration and adapter version are pinned and the generated schema is checked against the installed library version.

## Implementation gates

Before enabling authenticated student routes:

- Add Neon migrations for auth users, identity mappings, sessions, activation/reset tokens, role assignments and relevant indexes/constraints.
- Integrate the selected maintained Node.js auth library with the Student Portal Neon database.
- Implement account activation, sign-in, sign-out, session expiry/revocation and password recovery.
- Configure a verified email delivery provider or retain the controlled admin-issued, manually delivered activation-link fallback.
- Verify all five legacy accounts can be claimed without changing their legacy IDs.
- Verify unauthenticated requests receive 401; student sessions cannot call teacher/admin routes; expired, revoked and reused tokens are rejected.
- Verify all authorization and payment workflows against the migrated Neon data before production cutover.

## Current status

The Neon data copy and table-level row-count comparison are complete. The Vercel-native public course and certificate-read routes use Neon. The authentication system and protected runtime routes are not yet implemented or production-verified. No existing account has been linked, no password reset has been sent, and no user credentials have been changed.

Keep Hatchable online as the rollback source until the Neon-backed replacement has passed the complete acceptance process and the user approves the cutover.
