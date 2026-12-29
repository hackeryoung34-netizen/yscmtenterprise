# YSCMT CALLER PostgreSQL 18 test matrix

**Status: test plan only. No database migration or test has been run.**

Run this matrix only against the dedicated CALLER development database after a reviewed schema migration is separately approved. Never point test configuration at Student Portal, Revenue or production.

| Area | Test | Expected result |
|---|---|---|
| Journal | Post a draft with two balanced NGN lines | Commit succeeds |
| Journal | Post an unbalanced journal | Commit fails |
| Journal | Post a journal with fewer than two lines | Commit fails |
| Journal | Insert a line into a posted journal | Fails |
| Journal | Update or delete a posted line | Fails |
| Journal | Update or delete a posted header | Fails |
| Journal | Move a draft line into a posted journal | Fails |
| Journal | Post a compensating reversal journal | Succeeds; original remains unchanged |
| Journal | Reuse source type/reference | Unique constraint rejects duplicate |
| Currency | Add a line with currency different from its journal | Fails |
| Accounts | Post to disabled or incompatible account | Fails |
| Wallet | Attribute an entry to another user's wallet | Fails under database-enforced tenant policy |
| RLS | Read another user's account, wallet, events and ledger rows | No rows / permission denied |
| RLS | Use missing identity context | Denied by default |
| RLS | Reuse a pooled connection for another user | No identity leakage |
| Roles | Runtime role attempts DDL or ownership changes | Denied |
| Roles | Runtime role attempts to bypass RLS | Denied |
| Payment | Duplicate provider event ID | No duplicate financial effect |
| Payment | Same reference with conflicting amount/currency | Rejected and audited |
| Payment | Refund exceeds settled amount | Rejected |
| Payment | Two concurrent refunds exceed balance together | At most the available amount is refunded |
| Audit | Attempt to store token/signature/raw PII | Rejected or redacted before persistence |
| Recovery | Restore from backup into isolated environment | Documented recovery objective met |

## Required evidence

- PostgreSQL 18 version and migration checksum.
- Exact test database/project identifier.
- Test runner output and failure logs with secrets/PII removed.
- Role/grant catalog snapshots.
- RLS positive and negative test output.
- Concurrency test results.
- Backup restore evidence.
- Reviewed migration and rollback artifacts.

A green unit-test suite is not a substitute for database integration, role, RLS and concurrency tests.
