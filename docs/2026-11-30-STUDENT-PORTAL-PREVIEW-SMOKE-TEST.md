# Student Portal Preview smoke-test report

Date: 2026-11-30
Environment: Vercel Preview only
Deployment: `dpl_5XcRyJnLz6SKaSX9DKUE7dkn9Prn`
Deployment commit: `f6336b83042152cb4c7c291023950b5a58af7deb`
Preview host: `yscmtenterprise-f5bv3rh1d-yscmtonlines-projects.vercel.app`

## Results

| Check | HTTP | Observed result | Status |
|---|---:|---|---|
| Better Auth health `/api/revenue?route=student-auth&authPath=/ok` | 200 | `{"ok":true}` | PASS |
| Anonymous Better Auth session `...authPath=/get-session` | 200 | `null` | PASS |
| Public active courses | 200 | Four active courses returned: Computer Fundamentals, Cybersecurity Fundamentals, Python Programming, Web Development | PASS |
| Certificate malformed code | 400 | Rejected with valid-format message | PASS |
| Certificate valid-format but unknown code | 404 | `{"valid":false,"message":"No certificate matches this code."}` | PASS |

The four public course records returned these displayed fees: NGN 15,000; NGN 25,000; NGN 25,000; NGN 30,000 respectively.

## What this proves

- The current Preview deployment is reachable.
- The Better Auth handler initializes and serves its health endpoint.
- Anonymous session lookup returns no session rather than an invented identity.
- The public course catalogue can read the four active courses from Neon.
- Certificate verification validates input format and returns the expected not-found response for a non-existent code.

## What this does not prove

- Successful sign-in, password hashing/verification, sign-out, session revocation, cookie flags or expiry with a provisioned student.
- Account claim/activation and linking of any of the five legacy identities.
- Authenticated profile, enrolment, lesson, progress, exam, payment, teacher or administrator APIs. Those routes are not implemented yet.
- Production environment variables, production routing, or live-domain cutover.

## Follow-up

Continue with Better Auth CLI schema parity and a reviewed least-privilege SQL access implementation. Do not enable public sign-up, create fake student credentials, grant the Better Auth role broad table access, or change Production routing as part of this smoke test.
