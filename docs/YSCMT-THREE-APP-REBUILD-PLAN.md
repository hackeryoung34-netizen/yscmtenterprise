# YSCMT Three-Application Rebuild Plan

Updated: 2026-11-30

## Objective

Rebuild the three legacy applications as independent YSCMT products, using the archived source and verified Neon data as reference material:

1. YSCMT Student Portal
2. YSCMT Connect
3. AdForge AI

The rebuilt applications must not depend on Hatchable SDKs, Hatchable hosting, or Hatchable runtime services. The user has now confirmed that all Hatchable projects have been deleted; they are not available as rollback or runtime dependencies.

## Hosting and platform

- Web application hosting: Vercel.
- Database: the existing dedicated Neon databases for each application.
- Authentication: Better Auth, implemented server-side.
- Main public website: https://yscmtenterprise.ng.
- Student portal public path: https://yscmtenterprise.ng/portal.
- Student portal administration path: https://yscmtenterprise.ng/portal/admin.

No VPS is required for this architecture. Use existing free-tier resources where their limits are sufficient; do not enable paid services without approval.

## Scope boundary

This rebuild covers the three applications above. It does not authorize deleting or replacing the main YSCMT website's existing business features, including its services page, templates, marketplace, business directory, jobs, news, invoices, events, or revenue APIs.

Any legacy application links, navigation entries, or routes should be retired only after their replacement routes exist and have passed review. Keep the main website and its unrelated revenue services intact.

## Existing migration foundation

The migration branch contains an archived source import and dedicated Neon destinations:

| Application | Neon project | Branch | Database |
|---|---|---|---|
| Student Portal | rough-paper-00162484 | br-super-queen-bh0pn704 | yscmt_student_portal |
| YSCMT Connect | odd-flower-59014209 | br-noisy-hat-bhbccsa0 | yscmt_connect |
| AdForge AI | round-term-16397339 | br-blue-cherry-bhhyo0vp | adforge_ai |

The migration reports record 110 archived source files, 43 tables, and row-count verification for copied data. This is a data/source foundation only; it does not establish that the replacement applications are production-ready.

## Rebuild sequence

### Phase 1 — Isolate each application

- Create a clean application boundary for each product.
- Identify and remove Hatchable SDK imports from the new runtime, not from the archived source.
- Keep legacy source snapshots read-only for reference.
- Document the route map and data ownership for each application.

### Phase 2 — Backend and database

- Port business logic into server-side Vercel API functions.
- Use a dedicated Neon database and restricted database role per application.
- Keep credentials server-side; never expose database URLs or service credentials to browser code.
- Add migrations with reversible, additive changes wherever possible.
- Validate data access and row-level ownership in server-side code.

### Phase 3 — Authentication and authorization

- Configure Better Auth per application with separate trusted origins/cookie scopes as appropriate.
- Disable public self-signup until account claiming and identity verification are implemented.
- Enforce Student, Teacher, and Admin permissions server-side.
- Never allow users to assign themselves privileged roles.
- Do not assume Hatchable passwords or sessions can be migrated.

### Phase 4 — User-facing application rebuild

- Student Portal: login/activation, courses, enrolments, learning resources, progress, certificates and secure administration.
- YSCMT Connect: accounts, profiles, connections, messaging and moderation, according to the archived feature inventory.
- AdForge AI: campaign workspace, generation workflow, saved outputs and usage controls, according to the archived feature inventory.

### Phase 5 — Verification

For each application, verify:
- production build succeeds;
- all required routes load under the intended domain path;
- authentication, logout and session expiry work;
- unauthorized users cannot access protected data or admin actions;
- database access uses the intended least-privilege role;
- existing migrated records are visible only to their rightful owners;
- forms, uploads, downloads and external integrations work;
- errors and empty states are handled safely.

### Phase 6 — Controlled release

- Deploy to Vercel Preview for verification.
- Complete the verification checklist and record the results.
- Promote only after the user explicitly approves the production release.
- Hatchable is deleted and cannot be used for rollback; preserve the independent source archive and Neon data as the migration reference.
- Do not change production DNS, delete Neon data, or remove existing website features as part of routine rebuild work.

## Current release status

- Source archive and Neon data foundation: reported complete on the migration branch.
- Student Portal: Neon schema foundation and Better Auth runtime are implemented on the migration branch. The Preview build and anonymous health/session checks, plus public course and certificate-lookup endpoints, were reported passing on the latest migration report. Four active courses were returned by the public course endpoint.
- Student Portal remaining work: compare the pinned Better Auth CLI schema, implement and test account claiming/activation and password flows, complete protected student/teacher/admin APIs, and test all student learning workflows.
- YSCMT Connect runtime rebuild: not yet verified.
- AdForge AI runtime rebuild: not yet verified.
- Complete end-to-end verification across all three apps: not complete.
- Production environment configuration, domain cutover, and production release: not performed or authorized.
- Hatchable projects: user confirmed all projects deleted; no Hatchable runtime or rollback remains.

## Definition of done

An application is considered migrated only when its production replacement passes the verification checklist, its intended domain routes work, data ownership and permissions are verified, an independent rollback/recovery path is available, and the user explicitly approves cutover. Source import, database creation, or a successful build alone is not sufficient.
