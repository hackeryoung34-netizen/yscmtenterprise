# Student Course Catalogue Source Review

**Status:** Read-only repository inspection; no application or database changes made.

## Finding

The `feature/student-management-admin` branch does not currently contain a dedicated Student Learning Portal route or course-catalogue source.

The repository tree contains:
- `api/catalog.js`, which reads published `store_products` from Supabase for the Template Store.
- `customer-portal/index.html`, which is a customer billing/support portal, not a student learning portal.
- `admin/index.html`, which contains the Super Admin-only Student Admin Dashboard preparation panel.
- No `portal/`, `student-portal/`, course/lesson/quiz catalogue files, or student-course API module were found in this branch tree.

## Important separation

`api/catalog.js` and `store_products` must not be treated as the source of student courses. They represent digital marketplace products and are backed by the Template Store database. Reusing them for academic courses could mix unrelated prices, publication states, purchases, and permissions.

The customer self-service portal is also unrelated to student enrolment and learning records.

## Recommended source-of-truth design

Until the actual Student Portal source is located and verified:
1. Do not import or copy course names, prices, or enrolments into the Student Management database.
2. Do not connect Student Management to the Template Store catalogue.
3. Keep the Student Admin Dashboard in its current protected, setup-pending state.
4. When the Student Portal source is identified, decide whether its course catalogue remains authoritative or whether a dedicated academic `courses` table becomes authoritative. Define a one-way, validated sync only if required.
5. Keep academic course fees separate from Template Store product prices and from verified payment records.

## Verification still required

The Student Portal may exist outside this repository/branch or under a different deployment source. Before implementing course integration, locate and inspect the actual production source for `https://www.yscmtenterprise.ng/portal`, including its course cards, API endpoints, and data store. Confirm the current course list and prices from that source rather than relying on older notes.

## Safety boundary

This review made no database queries or writes, migrations, environment-variable changes, production deployment, or changes to `main`. It only records the repository inspection findings on the feature branch.
