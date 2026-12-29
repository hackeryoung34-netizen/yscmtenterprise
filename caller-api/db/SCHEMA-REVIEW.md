# CALLER database schema review notes

Status: proposed SQL only. The SQL file is not executed, no database is created, and no existing YSCMT database is changed.

## Isolation

The proposed schema is for a new, dedicated YSCMT CALLER PostgreSQL database. It must not be run against:
- YSCMT Student Portal;
- YSCMT Revenue Development or production;
- any existing website/social database.

## Core protections represented

- NGN-only integer kobo accounting.
- Unique provider event IDs and payment references per provider.
- Unique idempotency key per operation scope.
- Journal source uniqueness to help prevent duplicate postings.
- Foreign keys use RESTRICT to avoid deleting financial history through cascades.
- Posted journals must contain at least two entries with equal debit and credit totals at commit.
- Posted ledger records reject mutation; corrections require compensating journals.
- Audit events have correlation IDs for traceability.

## Important review requirements before execution

This is a starting schema proposal, not a production-ready migration. Before any execution, a database engineer must:
1. Review and test the deferred constraint trigger and append-only triggers against the selected PostgreSQL version, including insert/update/delete edge cases and transaction rollback.
2. Add proper database roles and least-privilege grants. The application role must not own the tables or have trigger-disabling privileges.
3. Design and verify Row-Level Security policies and tenant/account isolation. Do not rely on API checks alone.
4. Decide how wallet ownership and ledger account types are represented; this draft is deliberately minimal.
5. Add a safe account-balance projection strategy derived from the ledger, with concurrency and reconciliation guarantees.
6. Review PII boundaries, encryption, retention, backups, restore drills, monitoring and incident response.
7. Create an independently reviewed forward migration and rollback/restore plan.
8. Run automated migration tests against a disposable isolated database before production approval.

## Known limitations to resolve

- This draft's ledger line table models wallet accounts only; clearing, provider fee and platform revenue accounts need a separately reviewed general-ledger account model before real payment posting.
- Payment-event status transitions and refund records need strict transition rules and a dedicated refund workflow.
- Audit metadata must be scrubbed of secrets, full payment credentials and unnecessary personal data.
- Database-level permissions must prevent application code from bypassing immutable-ledger triggers.

No production activation, credentials, provider setup or database provisioning is authorized by this design artifact.
