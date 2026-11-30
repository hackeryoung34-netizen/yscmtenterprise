# 2026-11-30 Student Portal Route and Frontend Deployment Blocker Audit

## Scope

Read-only verification of the latest Vercel Preview deployment for branch `migration/hatchable-source-import`. No Production configuration, domain routing, database grants, or credentials were changed.

## Preview deployment

- Deployment: `dpl_4h87GaMBbjHm4K9osiKLBtwNkN3X`
- State: `READY`
- Commit: `1f6e4e2067d67c062d535d77e8371a08828ea4d6`
- URL: https://yscmtenterprise-gcbllxg3w-yscmtonlines-projects.vercel.app

## Verified HTTP checks

| Request | Result | Meaning |
|---|---:|---|
| `GET /api/student-portal/auth/ok` | 200 | Better Auth handler responds |
| `GET /api/student-portal/auth/get-session` without a cookie | 200, `null` | No active session; expected for an unauthenticated request |
| `GET /api/student-portal/courses` | 200 | Four active courses are returned |
| `GET /portal` | 200 | HTML shell is returned |
| `GET /portal/admin` | 404 | Admin deep-link is not working on this Preview |

The four courses returned were Computer Fundamentals (NGN 15,000), Cybersecurity Fundamentals (NGN 25,000), Python Programming (NGN 25,000), and Web Development (NGN 30,000).

## Root cause evidence / deployment blocker

The main repository's `vercel.json` currently rewrites `/portal` and `/portal/:path*` to `https://yscmt-react.vercel.app/` and `https://yscmt-react.vercel.app/:path*`.

Direct requests to the configured target host returned HTTP 404 for:
- `https://yscmt-react.vercel.app/portal/`
- `https://yscmt-react.vercel.app/portal/admin`
- `https://yscmt-react.vercel.app/admin`

The Vercel deployment lookup for repository `hackeryoung34-netizen/yscmt-react` reported that no Vercel project is linked to that repository, so no Preview deployment could be confirmed for the React app. The source code has a React Router basename of `/portal` and an `/admin` route, but source code alone does not prove that the frontend is deployed or routed correctly.

## Required work before portal route sign-off

1. Link or create a Vercel project for `hackeryoung34-netizen/yscmt-react` and deploy the intended branch.
2. Confirm the built frontend is served at the exact path expected by the main site's rewrite. The rewrite must preserve the React app's `/portal` basename or use a correctly configured root deployment; do not guess the target path.
3. Verify `/portal`, `/portal/admin`, `/portal/signin`, and static assets on the same Preview deployment.
4. Verify the frontend API base URL points to the Student Portal endpoints on the main domain and remove localhost fallbacks from production builds.
5. Complete Better Auth sign-in/sign-out and protected API tests before enabling any production routing.

## Safety status

- Preview only; no Production deployment promoted.
- No domain DNS or production rewrite changed.
- No broad Neon grants added.
- No student identity or password fabricated.
- Hatchable is not part of the architecture.
