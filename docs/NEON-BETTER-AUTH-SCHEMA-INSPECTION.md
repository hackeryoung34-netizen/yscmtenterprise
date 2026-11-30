# YSCMT Student Portal Better Auth schema inspection

Checked: 2026-11-30
Target: Neon project `rough-paper-00162484`, branch `br-super-queen-bh0pn704`, database `yscmt_student_portal`.

## Read-only inspection result

Queried `information_schema.columns` for the seven authentication and account-link tables. All seven tables exist and expose 49 columns in total.

### Better Auth core tables

- `public."user"`: `id`, `name`, `email`, `emailVerified`, `image`, `createdAt`, `updatedAt`.
- `public.session`: `id`, `expiresAt`, `token`, `createdAt`, `updatedAt`, `ipAddress`, `userAgent`, `userId`.
- `public.account`: `id`, `accountId`, `providerId`, `userId`, token fields, `password`, `createdAt`, `updatedAt`.
- `public.verification`: `id`, `identifier`, `value`, `expiresAt`, `createdAt`, `updatedAt`.

These names and core fields align with the Better Auth PostgreSQL adapter schema configured in `api/_lib/student-auth.js`. This was a database metadata inspection, not a live Better Auth sign-in test or a generated-schema CLI comparison.

### YSCMT extension tables

- `student_identity_links`: maps one Better Auth user to one legacy `public.users` identity.
- `student_account_claims`: stores hashed, expiring, single-use claim tokens.
- `student_portal_roles`: stores server-side `student`, `teacher`, or `admin` role and active status.

## Safety observations

- This inspection was read-only; no schema or data was changed.
- The Better Auth runtime role remains limited to CRUD on the four auth tables and SELECT on `courses` and `student_certificates`.
- The runtime role has no grants on the three YSCMT extension tables. Therefore claim issuance/consumption and role administration must not be implemented through that role.
- Do not enable sign-up or account claims until a separately scoped privileged server-side path, verified legacy identity proof, atomic one-time token consumption, and role checks are implemented.
- Do not treat this inspection as proof that authentication works end-to-end. Live Preview login/session tests and a Better Auth generated-schema parity check remain required.
