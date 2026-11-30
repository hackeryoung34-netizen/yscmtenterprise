# YSCMT Student Portal live-domain smoke test

Date: 2026-11-30
Environment: live custom domain
Domain: https://www.yscmtenterprise.ng

## Verified HTTP checks

| Request | HTTP | Result |
|---|---:|---|
| `GET /portal` | 200 | React application HTML shell returned |
| `GET /portal/signin` | 200 | React application HTML shell returned |
| `GET /portal/admin` | 200 | React application HTML shell returned |
| `GET /api/student-portal/auth/ok` | 200 | `{"ok":true}` |
| `GET /api/student-portal/auth/get-session` without a cookie | 200 | `null`, as expected for an anonymous visitor |
| `GET /api/student-portal/courses` | 200 | Four active course records returned from Neon |

The four public course records are Computer Fundamentals (NGN 15,000), Cybersecurity Fundamentals (NGN 25,000), Python Programming (NGN 25,000), and Web Development (NGN 30,000).

## Frontend source inspection

The deployed React source uses the `/portal` router basename and defines routes for sign-in, student pages, and `/admin`. The current administrator page is an intentional locked-access notice. It is not yet an operational admin dashboard.

The sign-in form submits to Better Auth's email sign-in endpoint and then checks that a session exists before navigating. A successful POST sign-in was not tested in this smoke test because no provisioned account is available for a safe end-to-end test.

## What this verifies

- The custom-domain portal routes serve the React application shell.
- Better Auth initializes on the live domain.
- Anonymous session lookup correctly returns no session.
- The public course catalogue is reachable and reads the four active Neon courses.

## What remains unverified or incomplete

- Successful sign-in, sign-out, cookie lifecycle and password recovery.
- Secure activation/claim of the selected first administrator identity.
- Server-side identity mapping and Student/Teacher/Admin role enforcement.
- Protected student, teacher and admin APIs and ownership checks.
- Payments, enrolments, lessons, progress, exams and certificates as authenticated student workflows.
- Operational administrator dashboard and management actions.

## Safety decision

Do not interpret HTTP 200 for an SPA route as proof that its underlying feature is complete. Keep public self-registration disabled and the admin workspace locked until secure account activation, scoped database access, server-side authorization and negative authorization tests pass. Do not fabricate accounts, sessions, passwords, claim tokens or admin roles.
