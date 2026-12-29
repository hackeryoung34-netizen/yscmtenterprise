# YSCMT CALLER PostgreSQL test execution plan

**Status: planning document only. No test database has been provisioned, no SQL has been executed, and no credentials have been created.**

## 1. Purpose and boundaries

This plan describes how to validate a future, separately reviewed CALLER schema migration in an isolated PostgreSQL 18 environment.

Permitted scope for this document:
- Describe a disposable test workflow and evidence requirements.
- Identify safety checks and stop conditions.
- Link test execution to the existing schema v2 blueprint, review checklist, and test matrix.

Not authorized by this plan:
- Applying SQL to Neon or any persistent database.
- Creating or changing database roles, grants, RLS policies, extensions, or credentials.
- Configuring Neon Auth, Better Auth, provider secrets, webhooks, or production services.
- Running live payment, calling, wallet, settlement, or payout operations.
- Merging PR #58 or deploying any code.

## 2. Environment selection

The first integration run must use a disposable PostgreSQL 18 database that can be destroyed after evidence is collected. Prefer a local ephemeral container or an isolated temporary database created specifically for the test run.

Before connecting, record and independently verify:
- Host and database identity (redacted in shared logs).
- PostgreSQL server version (must be 18.x for this plan).
- Database name and a non-sensitive environment label.
- Whether the endpoint is disposable and who owns its lifecycle.
- Installed extensions, locale, encoding, timezone, and relevant server settings.

Do not use a connection string copied from a production, Student Portal, or Revenue environment. Do not use the persistent Neon CALLER development branch as a scratch database. If the only available target is persistent Neon, stop and request explicit approval for a specific test operation before proceeding.

## 3. Pre-flight safety gate

The operator must confirm every item before the test runner starts:

1. The checked-out repository is `hackeryoung34-netizen/yscmtenterprise`.
2. The work branch is `security/caller-backend-hardening` or a separately approved test branch.
3. The migration artifact has received code review and a recorded checksum.
4. The target is disposable PostgreSQL 18, not a shared or production database.
5. Environment variables contain no Student Portal, Revenue, or production connection URL.
6. Credentials are supplied through the execution environment's secret mechanism, never committed to Git.
7. Logs are configured to redact connection strings, tokens, personal data, provider signatures, and payment details.
8. A teardown procedure exists and has been reviewed before provisioning.

If any item is unknown or false, do not run the migration or tests.

## 4. Execution sequence

### Phase A — Static review

- Compare the proposed migration with `PROPOSED-SCHEMA-V2-BLUEPRINT.md`.
- Complete `SCHEMA-V2-REVIEW-CHECKLIST.md`.
- Review every function, trigger, constraint, index, grant, and RLS policy.
- Confirm the migration has an explicit version and immutable checksum.
- Confirm rollback limitations are documented; financial history must not be silently deleted to simulate rollback.

### Phase B — Disposable database bootstrap

- Provision a new disposable PostgreSQL 18 database using an approved mechanism.
- Capture version and configuration metadata without exposing secrets.
- Apply only the reviewed migration artifact to this disposable database.
- Record migration start/end status and checksum.
- If migration fails, preserve sanitized failure evidence and stop; do not improvise edits against a persistent database.

### Phase C — Structural and privilege checks

- Inspect expected tables, constraints, indexes, triggers, functions, and ownership.
- Verify migration-owner and runtime-role separation.
- Verify PUBLIC and default privileges are restricted as designed.
- Verify runtime roles cannot own objects, execute unsafe privileged functions, alter schema, disable triggers, or bypass RLS.
- Confirm default-deny behavior where trusted identity context is absent.

### Phase D — Functional integration tests

Run the approved cases in `POSTGRES-TEST-MATRIX.md`, including:
- Balanced and unbalanced journal posting.
- Posted journal immutability and reversal linkage.
- Currency and account-state constraints.
- Cross-user wallet attribution denial.
- Provider event deduplication and lifecycle ordering.
- Idempotency collision, retry, and transaction atomicity.
- Refund and reservation concurrency.
- Audit metadata filtering and reconciliation.

Each test must state its setup, action, expected outcome, actual outcome, and pass/fail result. A test that was skipped or could not be run must remain marked as not tested, not passed.

### Phase E — Isolation and abuse tests

- Run RLS checks as the actual restricted runtime role, not as the migration owner.
- Test absent, malformed, and forged identity context.
- Test pooled-connection reuse across distinct identities.
- Test direct object access and attempts to bypass authorization.
- Test concurrent requests using independent database sessions.
- Confirm failed transactions leave no partial event, journal, balance projection, or idempotency success record.

### Phase F — Teardown and evidence

- Export only sanitized test evidence.
- Record the exact migration checksum and PostgreSQL version.
- Record failures, skipped tests, and known limitations.
- Destroy the disposable database using its documented teardown procedure.
- Verify that the disposable resource is gone.
- Do not retain credentials or raw payment/customer data in test artifacts.

## 5. Required evidence bundle

The test report should contain:
- Repository, branch, migration version, and migration checksum.
- PostgreSQL 18 patch version and relevant configuration.
- Disposable environment identifier (no secrets).
- Test runner version and command summary.
- Per-test expected and actual outcomes.
- Sanitized logs for failed tests.
- Role/grant and RLS test evidence.
- Concurrency and rollback/atomicity results.
- Teardown confirmation.
- Reviewer sign-off and unresolved issues.

Never include passwords, connection strings, API keys, authentication tokens, raw webhook signatures, or unnecessary customer information.

## 6. Stop conditions

Stop immediately and do not retry against another database if:
- The target identity does not match the approved disposable environment.
- A production, Student Portal, or Revenue URL appears in the environment.
- The migration checksum differs from the reviewed artifact.
- The migration attempts destructive data changes not covered by an approved plan.
- Tests require real provider credentials, real payments, or real user accounts.
- Logs expose secrets or personal data.
- The database owner/runtime role boundary cannot be verified.
- A failure requires changing the persistent Neon project or production code to proceed.

Report the issue and request a narrowly scoped approval before any out-of-scope action.

## 7. Approval required after test completion

A successful disposable test run does not authorize applying the migration to the persistent Neon CALLER development project. That requires a separate explicit approval identifying the exact migration and target project.

A successful development migration does not authorize production migration, authentication launch, provider webhook activation, live calling, wallet funding, settlement, or payouts. Each requires its own reviewed implementation and explicit authorization.
