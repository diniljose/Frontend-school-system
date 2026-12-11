# EduCore Frontend-to-Backend Test Cases

Use this checklist against a local or dedicated test environment only. Do not run destructive cases against production or real student records. Use synthetic data with a unique run marker (for example, `E2E-<date>-<random>`), record created IDs, and remove only those fixtures after verification. Never store credentials in this file or test logs.

## Test setup and evidence

1. Start the frontend and backend against the same disposable tenant/database.
2. Use a separate test account for each role. Record the role code and permission list, not the password.
3. Capture the UI result, request method/path/status, response entity ID, and the corresponding server-side record. Prefer the app's read endpoint; use a tenant-database query only when authorized and available.
4. After create/update/delete, reload the relevant list or detail view and verify server-backed state. A success toast alone is not proof of persistence.
5. Run destructive cases only on run-marked fixtures. Record cleanup results.

## Access and route coverage

For each role below, compare visible navigation and direct URL access with the permissions returned by the backend. A hidden menu item must not be the only authorization check: direct navigation and the API must also deny unauthorized actions.

Roles: `platform_admin`, `principal`, `vice_principal`, `class_teacher`, `teacher`, `accountant`, `librarian`, `parent`, `student`, `receptionist`.

| ID | Test | Expected result |
|---|---|---|
| AUTH-01 | Sign in with each role and reload the page | Correct identity, role, permissions, and menu persist; no stale permissions from a prior account |
| AUTH-02 | Open every permitted route directly, then open a denied route directly | Permitted route loads; denied route redirects/shows access denied; protected API returns 401/403 |
| AUTH-03 | Sign out, then open a protected route and call its API | UI returns to login; API rejects the unauthenticated request |
| AUTH-04 | Change a role's permissions, then sign in again | Updated permissions apply consistently to navigation, route guards, and API authorization |
| AUTH-05 | Receptionist access | Allow dashboard, student/parent/event/notification view, and enrollment view/create only; reject edit/delete and unrelated modules |
| ROLE-01 | Initialize defaults for a tenant with some defaults missing | Only missing system roles are added; existing/custom role data is unchanged |
| ROLE-02 | Run default initialization a second time | No duplicate roles are created and the endpoint returns the current role set |

Smoke-test these routes where the test account has permission:

`/dashboard`, `/schools`, `/schools/pending`, `/schools/new`, `/users`, `/users/new`, `/academic-years`, `/classes`, `/classes/new`, `/subjects`, `/students`, `/students/new`, `/students/:id`, `/students/:id/analytics`, `/teachers`, `/teachers/new`, `/teachers/:id/profile`, `/teachers/:id/assignments`, `/parents`, `/attendance`, `/attendance/report`, `/exams`, `/exams/new`, `/exams/:id/schedule`, `/results`, `/results/entry`, `/results/analytics`, `/fees`, `/fees/structures`, `/fees/analytics`, `/transport`, `/transport/new`, `/transport/tracking`, `/transport/:id/students`, `/enrollments`, `/promotions`, `/transfers`, `/timetable`, `/notifications`, `/events`, `/reports`, `/activity-logs`, `/subscriptions`, `/roles`, `/pending-students`, `/pending-teachers`, `/settings`.

## Forms, validation, and persistence

Run the applicable cases for every create/edit form in the route inventory. Include modules that expose create/edit actions inside a list or detail page.

| ID | Test | Expected result |
|---|---|---|
| FORM-01 | Submit with all fields blank | Inline validation; no write request and no record created |
| FORM-02 | Required text: empty, whitespace-only, minimum length minus one, minimum, maximum, maximum plus one | Invalid values blocked; valid boundaries accepted or a clear server validation message shown |
| FORM-03 | Optional fields left blank, then supplied | Blank optional fields are accepted; supplied values are validated and saved |
| FORM-04 | Malformed email, phone, date, number, enum, and relationship IDs | Invalid values are rejected before or by the server; no partial record remains |
| FORM-05 | Password/confirmation mismatch and minimum password length | Submit blocked with field-level feedback; no user is created |
| CRUD-01 | Create a run-marked record with minimum valid values | One successful write; response has an ID; record appears in the list |
| CRUD-02 | Open the created record and refresh/reopen it | Detail/form fields match the server response, including relationships and optional fields |
| CRUD-03 | Edit multiple fields, save, then refresh/reopen | Updated values persist; unrelated fields remain unchanged |
| CRUD-04 | Delete/archive the run-marked record where supported | Correct record is removed or marked inactive according to module semantics; reload confirms state |
| CRUD-05 | Attempt duplicate unique values (email, code, registration number, or module-specific key) | Clear validation/conflict response; no duplicate record is persisted |
| CRUD-06 | Cancel an edit or close a form without saving | No server write and no accidental mutation |

For each entity, compare the response/read-back by ID and verify normalized values, status, timestamps, and linked IDs. Test valid and invalid relationships (student/class, teacher/assignment, fee/student, vehicle/student, exam/result, and academic year) where applicable. Verify list totals, filters, pagination, and search after writes.

## Duplicate submission and concurrency

| ID | Test | Expected result |
|---|---|---|
| CONC-01 | Double-click Save or press Enter repeatedly while a create is pending | UI prevents duplicate in-flight submissions; exactly one record is persisted |
| CONC-02 | Submit two concurrent creates with the same unique key | At most one succeeds; the other receives a clear conflict/validation result |
| CONC-03 | Two sessions edit the same record and save different values | No silent data corruption; documented conflict/version policy is applied |
| CONC-04 | Delete while another session edits the same record | Deleted/inactive state is authoritative; edit failure is surfaced, not shown as success |
| CONC-05 | Change filters/pages while a list request is pending | Stale responses do not overwrite the newest selection or show records from the wrong filter |
| CONC-06 | Repeat writes after a timeout/retry | Idempotency or duplicate handling prevents unintended duplicate records |

## Cross-module workflows

| ID | Workflow | Verify |
|---|---|---|
| FLOW-01 | Create a student, link a parent/class, then reopen each record | Relationships persist and appear consistently from both sides |
| FLOW-02 | Create an academic year/class/subject and assign a teacher | Valid IDs are stored; dependent lists and forms display the correct labels |
| FLOW-03 | Record attendance, exam/result, and fee activity for a test student | Saved values, dates, status, totals, and student links survive reload |
| FLOW-04 | Enroll/promote/transfer a test student | Source/destination year/class and status transitions are consistent; duplicate action is rejected |
| FLOW-05 | Assign a student to a vehicle and publish an event/notification | Intended recipients/links are retained; unauthorized roles cannot mutate them |
| FLOW-06 | Export or view reports after test writes | Report totals and filters agree with persisted records; export is permission-protected |
| FLOW-07 | Create/update a parent, link/unlink a run-marked student, and reopen both records | Parent fields and child links persist in both views; primary-contact changes are consistent |

## Cleanup and regression

1. Search for the unique run marker and compare it with the recorded fixture IDs.
2. Delete/archive only those test fixtures using supported UI workflows; verify after reload and, where available, by server-side read.
3. Check related records and user accounts for orphans. Do not delete pre-existing data.
4. Repeat focused unit tests and the production build after frontend or backend fixes.
5. Record each case as `PASS`, `FAIL`, or `BLOCKED`, with the route, role, request status, entity ID, and reproduction steps. Do not include credentials, tokens, or real student data.

## Current execution notes

- Browser smoke coverage previously reached all 40 routed platform-admin screens/forms with no captured API error responses; role access was sampled across ten roles on six routes.
- User create/edit persistence was verified through the frontend and a reload. Blank user submission is now blocked by client validation and has a regression spec.
- Duplicate navigation entries were removed and have a route-uniqueness spec.
- Receptionist was missing from the backend default role catalog. The approved front-desk default is now included. The roles initializer backfills only missing system roles (without overwriting existing roles), and the Roles page exposes **Add Missing Defaults** to users with `role:create`. After deploying/restarting the backend, run this once for an existing tenant and sign in again to verify Receptionist permissions.
- Browser verification on the authenticated Principal session:
  - Parent create and edit succeeded; edited fields reloaded from the server. An invalid formatted phone number was initially accepted by the form and rejected by the backend with HTTP 400; the form now applies matching client validation and blocks submit. The Principal session has no visible `parent:delete` action, so delete remains unverified under a role authorized for it. Parent-child linking and primary-contact flows also remain unverified.
  - Attendance for `E2E QA Student 01` in `E2E Grade 3 / QA` was saved as absent with a note, then changed to half-day. Status and note both survived a full page reload and roster reload.
  - `E2E Teacher QA` qualification was edited from `B.Ed` to `M.Ed`; reopening the edit form after saving returned `M.Ed`.
  - Event create/edit/reload passed for `E2E QA Assembly Revised`: title, dates/times, venue, audience visibility, target class, academic-year selection, notes, cancelled status, and zero budget populated after reload. The Principal had `event:delete`; confirmation triggered HTTP 200 and the event stayed absent after list reload. Delete is now permission-gated in the UI and its API call/success feedback has a focused component regression test.
  - Enrollment form rejected a blank submission without a POST. Created `E2E-NEXT-YEAR-01` for the synthetic student in `E2E 2027/28 / E2E Grade 3 / QA` (POST 201, ID `6b18740986b1793509192198`); reload showed its persisted links and roll number. An edit returned PATCH 200, and reopening after reload retained percentage `87.5`, rank `2`, and edited remarks.
  - Enrollment validation exposed a defect: percentage `101` passed the UI despite `min`/`max` attributes and was accepted by the then-current API validation. The edit form now blocks out-of-range percentages and non-positive/fractional ranks before writing; browser check confirmed no PATCH and a clear message for `101`. The backend DTO now validates percentage `0–100` and positive integer rank; focused DTO tests cover boundaries and invalid values. The test enrollment was restored to percentage `87.5` and retained for promotion/transfer follow-up.
  - Fee structure create returned HTTP 201 (`6b1876bf28998b22a13c9d1f`); editing and reloading retained the revised description. Editing originally sent immutable `academicYear` and `class` fields rejected by strict backend validation; the update payload now omits them and the edit form marks those fields read-only. Single-quarter fee generation returned HTTP 201 for the sole active synthetic enrollment (fee `6b1877ae28998b22a13c9d9e`).
  - Fee readback exposes `balanceAmount`; the list, pending summary, payment modal/default, and export had been reading `dueAmount`, causing a false ₹0 due. They now use `balanceAmount` with legacy/fallback handling. The UI blocked an over-balance submission without a POST.
  - The payment form exposed UPI, but the backend DTO did not accept it. Added UPI to the supported backend payment methods and covered every allowed enum value plus invalid input in DTO tests. A browser-submitted UPI partial payment returned HTTP 201: ₹1,000.25, reference `E2E-UPI-REF-001`, receipt `FEE-20261208-0001`; server readback and reload showed paid ₹1,000.25, balance ₹1,850.50, and `partial` status. The fee-detail payment history originally expected `paidAt`/`paymentMethod` while the API returns `date`/`method`; the view now handles both shapes, with a regression test. After frontend refresh, browser detail view showed the persisted date, `upi` method, amount, and reference.
  - Exam create returned HTTP 201 for `E2E Exam 2027 QA` (`6b1879a130bad5472d15a799`), with E2E year/class, one `E2E Science Revised` schedule item (Jan 15, 09:00–11:00, 100/40 marks, room E2E Room 3), and description. Edit originally loaded academic year as blank because the GET populated a cross-database reference to `null`; saving also returned populated `classes: []`. The GET/update responses now preserve the stored IDs. After reload, the browser showed E2E 2027/28, E2E Grade 3, subject, schedule, and edited description; description edit returned HTTP 200. This scheduled future exam is intentionally not eligible for mark entry; the completed/current-year results flow was verified using a separate synthetic exam below.
  - Created completed synthetic exam `E2E Completed Exam 2026 QA` (`6b187aa46911f0d8aeaa5c94`) for E2E Grade 3 and the current academic year. Result entry exposed the enrolled synthetic student and 100-mark component. Entering `101` was rejected client-side with a clear 0–100 message, left the input blank, and kept Save disabled. `87.5` saved via POST 201 (`/results/entry/bulk`, result `6b187acc6911f0d8aeaa5cff`, grade A); reloading and reopening the exam returned the saved `87.5/100`, 87.5%, A, and Results Entered: 1.
  - Timetable create/edit/clear reload passed. A period was created for `E2E 2027/28 / E2E Grade 3 / Section QA`, saved under timetable ID `6b1961fc6911f0d8aeaa5d4b`, edited from `E2E Room QA-01` to `E2E Room QA-01 Revised`, then cleared and saved. Reopening the same year/class/section after reload showed `+ Add` with no old subject/teacher/room entry. The hover-only clear X initially became blocked by the open edit modal; closing the modal before hovering/clicking X resolved the interaction.
    - Transport exposed two backend/form defects: transport writes initially used an unset `req.schoolId` and could create an orphan under a random ObjectId, and the controller lacked the JWT guard while some method guards required permissions. The controller now uses `@CurrentUser('school')` for tenant scoping and `JwtAuthGuard` for authentication. The form now requires vehicle number/type/capacity/route and submits nested/valid driver data with integer capacity validation. Browser create passed with POST 201, reload/readback passed, edit passed with PUT 200, and Platform Admin delete passed with DELETE 200 and empty reload. Principal correctly lacks `transport:delete` and does not expose Delete.
    - Promotion UI and service were tenant-scoped and validated. The modal now collects source/target class, source/target section, source/target academic year, and remarks. Strict DTO validation previously rejected frontend `fromClass`/`toClass` aliases before the controller could normalize them; canonical fields are now optional so alias normalization is valid. Browser verification promoted `E2E QA Student 01` from `E2E Grade 3` to `class 1` with POST 201 (`promoted: 1`, `failed: []`) and reload showed `promoted / Dec 9, 2026`. The promotion is retained as a synthetic fixture for client/server readback.
    - Transfer UI now reads the synthetic student from the tenant database and list/create/cancel use tenant `Transfer` models. Browser create returned POST 201 for `E2E QA Student 01` to `E2E Destination School QA` (transfer `6b19aaf950519d2886645201`). Reload showed `out / pending / Cancel`; cancel POST 200 updated the record to `cancelled` and removed the Cancel action after reload. A population response originally exposed the principal password before it was fixed to exclude password/reset fields.
    - Result analytics for the completed synthetic exam/`E2E Grade 3` reload showed 1 student, 100% pass rate, 87.5% average, 87.5% highest, grade A, and subject/student tables derived from the saved 87.5/100 result.
    - Notification create/reload passed for `E2E Notification QA` (POST 201, ID `6b19ac1bd44eab9a78a4d70f`), including title, message, `general` type, `medium` priority, and all-recipient setting. The synthetic notification was cleaned afterward.
    - A full synthetic scenario dataset was created to address longitudinal and volume coverage: 5 scenario academic years, 5 Grade 1–5 scenario classes with A/B/C sections, 10 scenario subjects, 12 scenario teachers, 10 parent households, 60 scenario students, 120 scenario enrollments, 10 transfer-in records, 15 scenario exams, 900 scenario results, and 25 scenario timetables. Browser list/detail readback showed all scenario classes/subjects/teachers and 60 students across three pages; a longitudinal student detail showed Grade 1 through Grade 5 and the same student's 5 enrollments.
    - Parent create/list was tenant-scoped and the scenario parent households now show 6 linked children each. Student detail, enrollment history, parent-child links, exams, results, timetable, and class analytics were verified through the browser/API; scenario timetable `2025-26 / Grade 5 / Section A` showed populated subjects and teachers across weekdays.
    - Scenario exam API exposed 15 tenant exams with 20 schedule items each. `/results?limit=500` exposed 500 of 900 tenant scenario results. `SCENARIO Exam 5-3 / SCENARIO Grade 5` analytics returned 12 students, 67.63 average, 76 highest, 58 lowest, 12 pass, 0 fail, and correct subject pass-rate/subject-ID values.
- Current focused verification: Angular production build passed (existing unrelated compiler/Sass/budget warnings remain); fee-list and fee-structure component tests passed (6 total). Backend enrollment/payment DTO tests passed (13 tests), exam service tests passed (5 tests), and backend build passed. The earlier full backend suite passed (17 suites, 53 tests).
- Synthetic fixtures currently retained for follow-up: parent `e2e.parent.qa@example.com`, attendance for `E2E QA Student 01` on 2026-12-08, enrollment `6b18740986b1793509192198`, fee structure `6b1876bf28998b22a13c9d1f`, fee `6b1877ae28998b22a13c9d9e` (partial payment receipt `FEE-20261208-0001`), future exam `6b1879a130bad5472d15a799`, completed exam `6b187aa46911f0d8aeaa5c94`, result `6b187acc6911f0d8aeaa5cff`, and the previously recorded E2E year/class/subject/student/teacher. The event fixture was deleted and verified absent. Delete retained fixtures only through an authorized UI workflow after dependent tests are complete.
- Full per-module CRUD, authorized parent deletion/linking, enrollment withdrawal/delete semantics, concurrency, high-volume behavior, cleanup, and current-tenant Receptionist verification remain to be run. Do not treat route smoke coverage as completion of those cases.
