# YSCMT CALLER domain checks

This is a local-only, dependency-free rules package. It is **not** an API server and it does not initiate calls, store wallet balances, connect to a database, or process payments.

## Run the tests

Requires Node.js 20 or newer:

```sh
cd caller-api
npm test
```

## What is covered

- Calling is denied by default (fail-closed).
- Account, KYC, route and balance gates must all pass before a call can be considered eligible.
- International phone numbers are checked in E.164 form.
- Money is represented as integer kobo, never floating-point naira.
- Invalid amounts and unsafe integer overflow are rejected.
- Affordability checks are read-only and do not mutate a balance.

## Important limitation

Passing these local tests does not make live calling safe or available. Production still requires an approved voice operator, regulatory review, a dedicated backend and database, authentication, KYC, an immutable ledger, atomic reservations, signed callbacks, fraud controls, monitoring and explicit deployment approval.
