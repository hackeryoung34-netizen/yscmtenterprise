# Student Portal Neon runtime role hardening

Updated: 2026-11-30

## Scope

Applied to the dedicated Student Portal Neon database `yscmt_student_portal`, branch `br-super-queen-bh0pn704`, role `yscmt_portal_auth_app`. This change does not alter or delete application data, legacy user IDs, or the separate Connect, AdForge AI, and Template Store databases.

## Changes applied

Removed the role's previous broad table privileges across the public schema, then granted only:

- `USAGE` on schema `public`.
- `SELECT, INSERT, UPDATE, DELETE` on Better Auth core tables: `user`, `session`, `account`, and `verification`.
- `SELECT` on the two currently implemented read-only public catalogue/verification tables: `courses` and `student_certificates`.

No privileges are granted to this runtime role on `student_account_claims`, `student_identity_links`, `student_portal_roles`, student records, payments, exams, classroom, or administrative tables. These features must be implemented behind separately reviewed server-side authorization and database access before they are enabled.

## Verification

A read-only query against `information_schema.role_table_grants` confirmed exactly six table grants groups remain:

| Table | Privileges |
|---|---|
| `user`, `session`, `account`, `verification` | SELECT, INSERT, UPDATE, DELETE |
| `courses`, `student_certificates` | SELECT |

All other public-schema tables have no table privileges for `yscmt_portal_auth_app`.

## Operational note

This role is suitable only for the Better Auth runtime and the two current public read endpoints. Do not use it as a general-purpose application role for future student/admin APIs. Add a separately scoped server-side role or reviewed grants only when those endpoints have ownership and role checks implemented and tested.
