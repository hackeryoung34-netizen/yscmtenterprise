# Student Portal Production-Source Investigation

**Date:** 2026-12-20  
**Status:** Read-only source investigation; production was not changed.

## Verified repository findings

The GitHub `main` branch and `feature/student-management-admin` branch were both inspected through their recursive repository trees.

Neither branch contains a dedicated `portal/`, `student-portal/`, or academic course catalogue route/module. The main branch contains:
- `index.html`, with public Learning & Training and Tutorial sections embedded in the homepage.
- `customer-portal/index.html`, a customer self-service area.
- `api/catalog.js`, a published Template Store product catalogue backed by Supabase `store_products`.
- `admin/index.html`, the Central Admin workspace.

The main homepage navigation retains the general `/admin/` Admin Portal link. It does not contain a Student Admin Dashboard navigation entry.

## What this means

The checked GitHub main source does not currently explain a dedicated production route at `/portal`. A public URL may be served by a separate Vercel project, a different Git repository/branch, an external redirect, or another deployment source. Repository inspection alone cannot identify which one.

The public portal URL could not be independently fetched by the web retrieval service during this investigation. This is not proof that the site is down; it is an access limitation.

An attempt to read the Vercel project metadata for `yscmtenterprise` was rejected with HTTP 403 (not authorised). No alternate account or project was queried, and no deployment settings were changed.

## Safety decisions

1. Do not create a new `/portal` route in the main site until its current production owner/source is identified.
2. Do not connect Student Management to `api/catalog.js` or the Template Store's `store_products` table.
3. Do not treat the homepage's static learning tutorials as enrolled academic courses or student records.
4. Keep the Student Admin Dashboard protected and setup-pending.
5. Do not merge, deploy, modify environment variables, or provision a database based on this incomplete source map.

## Required next evidence

To continue safely, identify the exact Vercel deployment/project serving `https://www.yscmtenterprise.ng/portal`, then confirm its connected Git repository and production branch. If it is a separate project/repository, inspect that source before proposing a course sync or shared API. If the user has the portal source in a different repository, obtain that exact repository reference rather than guessing.

## Change record

This document records only source inspection findings. No production files, databases, DNS records, environment variables, deployments, or the `main` branch were changed.

## Additional routing and navigation verification (20 December 2026)

The current `main` branch was checked directly:

- `index.html` contains the general `/admin/` navigation link (line 931 in the inspected revision).
- The same homepage source contains no `/portal`, `Student Admin Dashboard`, or `Student Management` navigation reference.
- `vercel.json` contains API rewrites for existing admin/business/revenue modules, but no `/portal` rewrite, destination, or dedicated portal routing rule.
- The existing general Admin Portal navigation link must remain unchanged.

These findings strengthen the conclusion that the public `/portal` route is not represented by the inspected `main` source and its Vercel routing configuration. They do not prove the live route is unavailable; it may be served by another project, repository, deployment configuration, or origin.

No source files on `main` were changed. No deployment, database, environment, DNS, or production setting was changed.

## Additional repository and deployment-account investigation (20 December 2026)

A read-only inventory of repositories visible to the connected GitHub account returned seven repositories owned by `hackeryoung34-netizen`. The inspected repository trees for `yusufasanisalehkadage.com`, `all-data`, `yscmt-os`, `yscmtgame`, and `airspace` contained no paths matching student, portal, course, lesson, quiz, or Hatchable. A GitHub code search for the known legacy portal hostname and the course-catalogue terms returned no matches.

This inventory is limited to repositories visible to the current GitHub connection and indexed/default-branch search. It cannot rule out a repository that is not connected, inaccessible, or hosted outside GitHub.

A read-only Vercel project-list request for the known team was also denied with HTTP 403. No Vercel CLI executable or local Vercel credentials were available in the working environment for the documented CLI fallback. Therefore the project/domain mapping could not be verified.

No repository was deleted, no project or deployment was changed, and no production configuration was modified.
