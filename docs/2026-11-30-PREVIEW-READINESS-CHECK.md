# YSCMT Preview readiness check

Date: 2026-11-30
Branch: `migration/hatchable-source-import`
Commit inspected: `f0157bc49f7d0b024668e89370f68c1f039e9edd`

## Verified

- Vercel deployment `dpl_9Mjaj4pvukE7pq3nP87HpSTr3faa` reached `READY`.
- Deployment target is **Preview**, not Production.
- Preview URL: https://yscmtenterprise-mq142zh0p-yscmtonlines-projects.vercel.app
- Build commit matches the latest API implementation map commit.
- The migration branch contains the Better Auth runtime module at `api/_lib/student-auth.js`.
- Vercel rewrites route Student Portal auth and public course/certificate requests through the shared `api/revenue.js` function.
- The auth handler requires `YSCMT_STUDENT_PORTAL_DATABASE_URL`, a 32+ character `BETTER_AUTH_SECRET`, and an HTTPS `BETTER_AUTH_URL`; public sign-up is disabled and secure cookies are enabled.
- The `/portal` and `/portal/:path*` rewrites currently forward to the separate Vercel app `yscmt-react.vercel.app`. This is an existing configured dependency and must be confirmed against the intended React deployment before any production cutover.

## Not verified by this check

- The Preview API endpoints could not be independently fetched by the available page retrieval channel in this check. A READY build does not prove that runtime environment variables, database connectivity, or HTTP routes work.
- Better Auth schema parity against the pinned 1.7.29 CLI remains outstanding.
- No successful password sign-in, sign-out, password lifecycle, or account-claim flow has been demonstrated.
- Protected student, teacher, and admin endpoints are not complete or security-tested.
- Connect and AdForge AI migrations are not complete.
- The custom domain `yscmtenterprise.ng` has not been cut over to this branch. No Production environment variables or domain routing were changed.

## Next engineering sequence

1. Run a deterministic Preview HTTP smoke test for auth health, anonymous session, public courses, and certificate verification.
2. Compare the applied Better Auth PostgreSQL schema with the exact 1.7.29 generated schema; review any differences before migration.
3. Design and implement a separately scoped server-side identity/claim access path. Do not broaden the normal auth runtime role to database-owner permissions.
4. Implement session-derived `/me`, enrolled-course, lesson, progress, and certificate APIs with ownership checks.
5. Implement teacher/admin APIs only after server-side role provisioning and audit logging are ready.
6. Complete payment idempotency and student payment-to-enrolment checks.
7. Rebuild and test Connect and AdForge AI on their dedicated Neon databases.
8. Run end-to-end and negative authorization tests before requesting production cutover approval.

## Safety decision

Keep the branch as Preview. Do not merge to the production branch, change the main domain, enable public sign-up, issue activation tokens, or grant broad database privileges as part of this readiness check.
