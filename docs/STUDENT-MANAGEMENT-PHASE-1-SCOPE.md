# YSCMT Student Management — Phase 1 Scope

Status: proposal for review; no production implementation or database migration has been applied.

## Phase 1 operating model
Start with an administrator-managed student registry. Student self-service login is deliberately deferred until the student identity and authentication model is agreed. This avoids creating duplicate or orphaned student accounts while the admin workflows and data model are being established.

## Included in Phase 1
- Super Admin-only access to the Student Management area in Central Admin.
- Read-only overview shell and clear setup status.
- Student profile, course and enrolment management design.
- Attendance, assessment and certificate data structures.
- Server-side permission checks for every future API operation.
- Audit logging for every future mutation.
- Payment information is read-only and must come from a verified source.

## Not included yet
- Student login or public Student Dashboard.
- Password creation, password resets or student authentication.
- Live database writes or student record import.
- Payment initiation, manual payment marking, refunds or payout actions.
- Certificate PDF generation or public certificate verification.
- Production deployment.

## Future student accounts
When approved, student accounts should be linked by an immutable authentication user UUID, not email alone. Account invitations and password resets must use the identity provider's supported secure flow. Do not store passwords in the Student Management database.

## Admin navigation requirements
- Add a clearly named “Student Management” item only inside `/admin/`.
- Show it only to Super Admin until dedicated permissions are implemented and reviewed.
- Never add “Student Admin Dashboard” to the public homepage navigation.
- Keep the existing general “Admin Portal” public navigation entry intact.
- Preserve existing Admin Portal modules and their permission filtering.

## Release gate
Before live student records can be created, approve the dedicated database provisioning, schema, access policy, backup/retention plan and production environment configuration. Review the pull request and test on preview before merging or deploying.
