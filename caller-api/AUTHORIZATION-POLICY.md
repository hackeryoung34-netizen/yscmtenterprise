# Authorization policy

This module contains fail-closed authorization helpers for the YSCMT CALLER API. It assumes the request identity has already been verified by `neon-token.mjs`.

- Account status and account identifier are checked against trusted server-loaded account data.
- Restricted and suspended accounts are denied by default.
- Role checks use server-loaded roles only; a role sent by a browser or mobile client must never be trusted.
- Resource ownership is denied unless the authenticated subject matches the record owner.
- Admin access must use a separate explicit role policy and must be audited.

These helpers do not replace database row-level protections or route-level authorization. Every API handler must load the account and resource from the dedicated CALLER database, apply the relevant policy, and use a transaction for sensitive writes. Never grant admin status from a registration request.
