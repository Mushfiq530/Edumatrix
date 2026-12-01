# EduMatrix — Android Rebuild: Project Context & Agent Instructions

> **Read this entire file before writing, editing, or planning any code.**
> This single document replaces the separate PRD / ARCHITECTURE / DESIGN / RULES / SECURITY / TASKS / DECISIONS / MEMORY files described in standard structured-AI-coding workflows — everything is consolidated here so you (the agent) have full context in one read.

---

## 0. How To Use This Document

1. Read Sections 1–8 fully before touching code. Do not skip to the task list.
2. Work through Section 9 (Task Backlog) one phase at a time, one task at a time. Never attempt more than one task per implementation cycle.
3. For every task: **Understand → Plan → Implement → Test → Review → Fix → Commit → Update this file's "Current Status" note at the bottom of Section 9** before moving to the next task.
4. Section 7 ("Engineering Rules") governs *how* you write code and make decisions. It is not optional guidance — treat it as binding constraints.
5. If a requirement is ambiguous but can be reasonably inferred from this document or the existing repository, proceed using that inference. Only ask a clarifying question when a critical decision genuinely cannot be made safely without one — and ask only one concise question at a time.

---

## 1. Product Requirements

**Product:** EduMatrix — an online learning platform for Bangladesh (a "Coursera, but local" positioning): course videos, a book library, student progress tracking, and teacher-run courses.

**Problem:** Students need a single mobile app to browse and enroll in courses, watch lessons, and buy supplementary books. Teachers need a way to publish courses and get paid for them. The existing implementation is a web prototype with serious security and data-integrity gaps (see Section 2) and is being rebuilt as a native Android app with a hardened backend.

**Target users:** Bangladeshi students (school/college/university level) as learners; teachers as course creators; a small admin team moderating the platform.

**Goal:** Ship a Google Play Store Android app backed by a secure, correctly-functioning API, covering the full loop of browse → enroll/purchase → watch/read → track progress, with course creation and moderation tools for teachers and admins.

**Roles (fixed — matches the existing database schema, do not add a fourth role):** `student`, `teacher`, `admin`.

**MVP scope for this rebuild:**
- Registration/login (existing, needs hardening — see Section 2)
- Browse/search courses and books
- Enroll in a course (currently missing entirely — must be built)
- Purchase a book (currently fake/localStorage-only — must be rebuilt against the real API)
- Watch course videos, track watch progress
- Teacher: create a course, add video lessons
- Admin: view dashboard stats, manage users, review reports
- Push notifications for the events in Section 9, Phase 5

**Explicitly out of scope for this rebuild** (do not build these unless a later task in Section 9 says otherwise):
- Hosting our own video conferencing (live classes ship as scheduled sessions with an external meeting link - see docs/BACKEND_V2.md)
- iOS app
- Full analytics dashboards beyond what Section 9 specifies
- A public web frontend (the existing vanilla-JS frontend is being retired, not migrated)

**Success criteria:** A student can register, browse courses, enroll, watch a video, have their progress recorded, and see it reflected in their dashboard — all through real API calls, with no client-side data store standing in for the database.

---

## 2. Current State — Existing Repository Audit

The existing codebase (`xipi-siam/edumatrix`) is **kept**, not discarded: Node.js + Express + MySQL backend, to be hardened; the vanilla-JS frontend is retired in favor of the new Android app. This section is the authoritative bug list. Every item here must be resolved by the corresponding task in Section 9 — do not re-discover these from scratch.

### 2.1 Security (critical — fix first)
1. `jwt.verify()` is never called anywhere in the codebase. There is no auth middleware. Every route, including all of `/api/admin/*`, is fully open to unauthenticated requests.
2. `POST /api/auth/register` accepts `role` directly from the request body with no restriction — anyone can register as `admin`.
3. Course create/update trusts a client-supplied `instructor_id` instead of deriving it from the authenticated user.
4. `GET /api/users/:id` and `/api/users/:id/analytics` expose any user's enrollments, purchases, and spend to any caller who guesses their numeric ID (IDOR).
5. `JWT_SECRET` falls back to the hardcoded string `'edumatrix_secret'` if `.env` is missing.
6. No rate limiting on `/api/auth/login`. Tokens live 7 days with no refresh/revocation mechanism.

### 2.2 Database / schema mismatches (will crash features)
7. `database/run_all.sql` only sources `schema.sql`, `seed.sql`, `triggers.sql`, `procedures.sql`, `views.sql`, `queries.sql` — it never sources `schema_extended.sql` or `add_rating_column.sql`. Result: `videos`, `reports`, `teacher_applications`, `login_logs`, `wallet`, `transactions`, `watch_history` tables and the `courses.rating` column never get created by the documented setup path.
8. The `after_review_insert` trigger writes to `courses.rating`, a column that only exists via the orphaned `add_rating_column.sql`.
9. `/api/admin/users` (list + status toggle) depends on `users.status`, a column that no schema file ever creates.
10. `GET /api/books` filters on a `category` column; the actual column is `category_id` (integer FK). This throws a SQL error whenever a category filter is used.

### 2.3 Business logic gaps
11. `POST /api/books/purchase` checks stock, then inserts a purchase; a trigger decrements stock afterward. This is a check-then-act race condition — concurrent purchases on the last copy can both pass the check.
12. There is no `POST /api/enrollments` endpoint at all, despite the `enrollments` table, its `before_enrollment_check` trigger, and the frontend's "My Enrolled Courses" UI all assuming one exists.
13. The existing frontend's enroll/purchase flow writes straight to `localStorage` and never calls the backend. **This pattern must not be carried into the Android app.** The Android app is the sole reason this rebuild exists — it has no shared localStorage to fall back on, so every read and write must go through the real API.
14. Several dashboard numbers in the old frontend are hardcoded literals ("4 Enrolled Courses", "4,892 Total Enrollments") rather than real queries.
15. `createCourse` (old frontend) falls back to `instructor_id: user.id || 2` — a falsy user ID silently attributes a new course to whatever account has ID 2.
16. A `GetStudentDashboard` stored procedure and a `StudentProgressOverview` view already exist and compute real numbers correctly — neither is ever called by any route.

### 2.4 Designed but never wired up (existing schema, no logic)
17. `teacher_applications` table exists (for vetting who becomes a teacher) — no route uses it; anyone registers directly as `role: teacher`.
18. `wallet` / `transactions` tables exist (teacher payouts) — nothing ever credits a wallet from a sale.
19. `watch_history` table exists (per-video watch progress) — nothing reads or writes it, so `enrollments.progress` can never reflect real viewing behavior.

### 2.5 Hygiene
20. `express-validator` is installed but never imported anywhere — no server-side input validation beyond bare truthy checks.
21. Seed data passwords (`$2a$10$dummyhash1`, etc.) are not real bcrypt hashes — no seeded user, including the seeded admin, can actually log in for local testing.

---

## 3. Architecture Decisions

| ID | Decision | Reason |
|---|---|---|
| ADR-001 | Keep the existing Node.js + Express + MySQL backend rather than rewriting in another stack | It's the real, already-selected project; a rewrite would throw away working structure (routes, triggers, procedures) that only needs hardening, not replacing |
| ADR-002 | **Authorization lives in the database, not the backend.** Every mutating action is implemented as a MySQL stored procedure that takes the caller's `user_id` and makes its own allow/deny decision internally (via `SIGNAL SQLSTATE` on violation). The Express route layer becomes a thin translator: verify the JWT → `CALL procedure(...)` → return result. | Explicit project requirement: security should depend on the database, not on route code being written correctly every time |
| ADR-003 | Separate MySQL user accounts per role (`edumatrix_student`, `edumatrix_teacher`, `edumatrix_admin`), each with `GRANT`s limited to exactly what that role needs, executing only the stored procedures/views it's allowed to call | Defense in depth on top of ADR-002 — even a buggy route can't reach data or actions its role's DB connection has no grant for |
| ADR-004 | JWT verification (checking *who* is calling) still happens in Express — this is the one piece of auth that cannot move into MySQL, since the database has no concept of an HTTP bearer token | Named explicitly as the unavoidable exception when this DB-first security model was adopted |
| ADR-005 | Android client: **React Native (bare workflow, TypeScript)**, not Flutter, not Expo managed | Reuses the team's existing React knowledge from prior web projects; bare workflow needed for full native-module control (Keychain, Firebase) |
| ADR-006 | No client-side data store (localStorage/AsyncStorage) is ever used for business data (courses, enrollments, purchases, progress) — only for caching the JWT itself | Direct fix for bug #13; a mobile app has no shared browser storage, so the API must be the single source of truth |
| ADR-007 | Distribution build format: Android App Bundle (`.aab`), not a raw `.apk`, since Google Play requires AAB for new app submissions | Play Store policy |

---

## 4. Target Architecture

```
Student / Teacher / Admin (Android device)
        │
        ▼
React Native app (TypeScript)
  - React Navigation: Auth stack + 3 role-based tab navigators
  - Axios client with JWT interceptor
  - react-native-keychain (JWT only — no business data cached)
        │  HTTPS + Bearer JWT
        ▼
Express API (Node.js)
  - Middleware: verifyToken (checks JWT signature/expiry, attaches req.user)
  - Route handlers are thin: verify role eligibility for the connection pool, then `CALL <procedure>(req.user.id, ...args)`
  - Picks a MySQL connection pool based on req.user.role (edumatrix_student / edumatrix_teacher / edumatrix_admin)
        │  role-scoped DB connection (GRANTs enforce role limits)
        ▼
MySQL 8+
  - Stored procedures make every authorization decision (ADR-002)
  - Views hide sensitive columns (e.g. public_user_profile excludes password)
  - Triggers keep derived data correct (stock decrement, rating average, enrollment guard)
```

### 4.1 Repository layout (target)

```
edumatrix/
├── backend/
│   ├── config/
│   │   └── db.js              # exports one pool per role: student/teacher/admin
│   ├── middleware/
│   │   └── auth.js            # verifyToken, requireRole(...)
│   ├── routes/
│   │   ├── auth.js            # register, login, refresh
│   │   ├── courses.js         # thin — calls procedures
│   │   ├── enrollments.js     # NEW — was missing entirely
│   │   ├── books.js
│   │   ├── videos.js
│   │   ├── users.js
│   │   ├── admin.js
│   │   ├── reports.js
│   │   └── teacher-applications.js   # NEW — wires up existing table
│   └── server.js
├── database/
│   ├── schema.sql
│   ├── schema_extended.sql
│   ├── add_rating_column.sql
│   ├── procedures.sql         # EXPANDED — one procedure per mutation, see Section 5
│   ├── roles_and_grants.sql   # NEW — CREATE USER + GRANT per role
│   ├── views.sql
│   ├── triggers.sql
│   ├── seed.sql               # FIXED — real bcrypt hashes
│   └── run_all.sql            # FIXED — sources every file above, in dependency order
├── mobile/                    # React Native app (Android target)
│   ├── android/
│   ├── src/
│   │   ├── screens/
│   │   │   ├── auth/
│   │   │   ├── student/
│   │   │   ├── teacher/
│   │   │   └── admin/
│   │   ├── navigation/
│   │   ├── components/
│   │   ├── api/client.ts      # Axios + JWT interceptor
│   │   └── App.tsx
│   └── package.json
└── docs/
    └── EDUMATRIX_AGENT_CONTEXT.md   # this file
```

### 4.2 API contract (target — extends/replaces the current routes)

| Method & Path | Calls procedure | Auth required | Notes |
|---|---|---|---|
| `POST /api/auth/register` | — (direct insert, role forced to `student`) | No | Ignores any `role` in the body |
| `POST /api/auth/login` | — | No | Issue access + refresh JWT |
| `POST /api/auth/refresh` | — | Refresh token | New access token |
| `GET /api/courses` | `ListPublishedCourses` | No | Public catalog |
| `POST /api/courses` | `CreateCourse(p_user_id, ...)` | Yes, teacher/admin | `instructor_id` never accepted from client |
| `PUT /api/courses/:id` | `UpdateCourse(p_user_id, p_course_id, ...)` | Yes, owner or admin | Ownership checked inside the procedure |
| `DELETE /api/courses/:id` | `DeleteCourse(p_user_id, p_course_id)` | Yes, owner or admin | |
| `POST /api/enrollments` | `EnrollInCourse(p_user_id, p_course_id)` | Yes | **New** — fixes bug #12 |
| `POST /api/books/purchase` | `PurchaseBook(p_user_id, p_book_id)` | Yes | Transactional, `FOR UPDATE` — fixes bug #11 |
| `GET /api/users/:id` | `public_user_profile` view + ownership check | Yes, self or admin | Fixes bug #4 |
| `GET /api/users/:id/analytics` | `GetStudentDashboard(p_user_id)` | Yes, self or admin | Wires up bug #16 |
| `PUT /api/admin/users/:id/status` | `AdminSetUserStatus(p_admin_id, p_target_id, p_status)` | Yes, admin | Admin identity re-checked inside the procedure, not just by route guard |
| `POST /api/teacher-applications` | `SubmitTeacherApplication(p_user_id, ...)` | Yes, student | **New** — fixes bug #17 |
| `PUT /api/teacher-applications/:id` | `ReviewTeacherApplication(p_admin_id, ...)` | Yes, admin | |
| `POST /api/watch-history` | `RecordWatchProgress(p_user_id, p_video_id, p_progress)` | Yes | **New** — fixes bug #19, feeds `enrollments.progress` |

---

## 5. Database Security Model (core requirement — read carefully)

**Principle:** every write, and every read of another user's data, is authorized inside a stored procedure or restricted by a view/GRANT — never solely by an `if` statement in Express.

### 5.1 Stored procedure pattern

Every mutating procedure follows this shape: take the caller's `user_id` as the first parameter, look up their role itself, and `SIGNAL SQLSTATE '45000'` to reject if the caller isn't allowed. Example (already agreed in this project's design discussion):

```sql
DELIMITER //
CREATE PROCEDURE CreateCourse(
  IN p_user_id INT, IN p_title VARCHAR(200), IN p_description TEXT,
  IN p_price DECIMAL(10,2), IN p_category_id INT, IN p_difficulty VARCHAR(20)
)
BEGIN
  DECLARE caller_role VARCHAR(20);
  SELECT role INTO caller_role FROM users WHERE id = p_user_id;

  IF caller_role IS NULL OR caller_role NOT IN ('teacher','admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can create courses';
  END IF;

  INSERT INTO courses (title, description, instructor_id, price, category_id, difficulty, status)
  VALUES (p_title, p_description, p_user_id, p_price, p_category_id, p_difficulty, 'draft');
END //
DELIMITER ;
```

Apply this same pattern to: `UpdateCourse`, `DeleteCourse` (ownership check: `instructor_id = p_user_id OR caller_role = 'admin'`), `EnrollInCourse` (translate the existing `before_enrollment_check` trigger's rejection into a clean signal), `PurchaseBook` (wrap stock check + insert in a transaction using `SELECT ... FOR UPDATE` to close the race condition in bug #11), `AdminSetUserStatus`, `SubmitTeacherApplication`, `ReviewTeacherApplication`, `RecordWatchProgress`.

### 5.2 Role-scoped MySQL accounts

```sql
CREATE USER 'edumatrix_student'@'%' IDENTIFIED BY '<generate-strong-password>';
GRANT SELECT ON edumatrix.courses TO 'edumatrix_student'@'%';
GRANT SELECT ON edumatrix.videos TO 'edumatrix_student'@'%';
GRANT SELECT ON edumatrix.public_user_profile TO 'edumatrix_student'@'%';
GRANT EXECUTE ON PROCEDURE edumatrix.EnrollInCourse TO 'edumatrix_student'@'%';
GRANT EXECUTE ON PROCEDURE edumatrix.PurchaseBook TO 'edumatrix_student'@'%';
GRANT EXECUTE ON PROCEDURE edumatrix.RecordWatchProgress TO 'edumatrix_student'@'%';
GRANT EXECUTE ON PROCEDURE edumatrix.SubmitTeacherApplication TO 'edumatrix_student'@'%';
-- explicitly NO INSERT/UPDATE/DELETE, no EXECUTE on CreateCourse/AdminSetUserStatus/etc.
```

Define equivalent, narrower-or-wider grant sets for `edumatrix_teacher` (adds `CreateCourse`/`UpdateCourse`/`DeleteCourse` execute, plus `SELECT` on its own `wallet`/`transactions` rows via a view) and `edumatrix_admin` (broadest — but still through procedures/views, never raw table `DELETE`/`UPDATE` grants on `users`).

Express selects which pool to use (`config/db.js`) based on `req.user.role` from the verified JWT — never based on anything the client claims outside the token.

### 5.3 Views for column-level hiding

```sql
CREATE VIEW public_user_profile AS
SELECT id, name, role, created_at FROM users;
```

No route or procedure should ever `SELECT *` from `users` directly when serving data back to a client — always go through this view or an equivalent narrower one.

---

## 6. Design System

**Style:** modern, mobile-native — closer to Netflix, Instagram, Facebook, LinkedIn, and Duolingo than to a browser dashboard shrunk onto a phone.

**Navigation:** bottom tab bar per role (not a sidebar):
- **Student:** Home / My Courses / Library / Profile
- **Teacher:** Dashboard / My Courses / Upload / Wallet / Profile
- **Admin:** Dashboard / Users / Reports / Profile

**Visual language:**
- Card-based feeds for course/book browsing (Instagram-style), not HTML tables
- One-focus-at-a-time screens for actions (Duolingo-style) — e.g. video player is full-screen with a single progress bar, not buried in a dashboard
- Bottom-sheet modals for secondary actions (e.g. teacher application review) rather than full-page forms
- Typography and color tokens should stay visually consistent with the team's prior web projects (Dot Bank, the original EduMatrix web frontend) — reuse the same palette rather than inventing a new one
- Bangla/English language toggle is a first-class setting, not an afterthought — this is a Bangladesh-focused product

**Required UX states on every data screen:** loading state, empty state, error state. No screen ships with only the "happy path" implemented.

---

## 7. Engineering Rules for the AI Agent

*(These rules govern how you work on this codebase. They apply to every task in Section 9.)*

### 7.1 Understand before you build
- Inspect only the parts of the project relevant to the current task — do not re-scan the whole repository for every change.
- Treat this document and the existing repository as the primary source of truth over any assumption you'd otherwise default to.
- Reuse existing patterns, naming conventions, and dependencies already in the project instead of introducing new ones.

### 7.2 Plan the smallest correct change
- Prefer extending existing functionality over duplicating it.
- Do not modify unrelated files, rewrite whole files when a targeted edit suffices, or remove existing functionality unless the task requires it.
- Do not change the architecture, the database schema, or a dependency unless the current task explicitly calls for it.
- Do not introduce abstractions for hypothetical future use.

### 7.3 Implementation
- Follow the existing naming/formatting/style already present in `backend/`.
- **Every new mutating capability must be implemented as a stored procedure first (Section 5), with the Express route as a thin caller — never put an authorization `if` in JavaScript as the only check.**
- Never write a raw `SELECT * FROM users` (or similar sensitive table) that returns to a client — use the scoped view.
- Never reintroduce a client-side data store for business data (courses, enrollments, purchases, progress) in the mobile app — see ADR-006.
- Keep `express-validator` actually wired up on every route that accepts a body (fixes bug #20) — this was previously installed but unused.
- Add or update tests when a change touches enrollment, purchase, or auth logic specifically, since these are the areas with known prior bugs.

### 7.4 Debugging
1. Identify the actual failure and its root cause — don't just patch the symptom.
2. Apply the smallest safe fix.
3. Verify the fix doesn't reopen any bug listed in Section 2.
4. Do not perform broad refactors while debugging unless the root cause requires it.

### 7.5 Verification
- Run whatever build/type-check/lint/test commands the project defines before considering a task done.
- If something can't be verified in this environment (e.g. no MySQL instance available), say so explicitly rather than assuming success.

### 7.6 Token and output efficiency
- Read the minimum amount of context needed to make a correct decision; don't re-read files already covered in this document.
- Prefer targeted diffs/patches over reprinting whole files.
- Keep explanations concise; don't repeat this document's content back — reference section numbers instead (e.g. "per Section 5.1").
- Never sacrifice correctness, security, or genuine understanding of a requirement merely to save output length.

### 7.7 Decision priority order (when rules conflict)

**Correctness > Requirement compliance > Consistency with this document's architecture > Security/reliability > Maintainability > Token efficiency > Minimal output.**

---

## 8. Security Requirements (summary — see Section 5 for the full model)

- Authentication (identity) is verified in Express middleware; authorization (permissions) lives in MySQL procedures/grants (ADR-002/ADR-004).
- Never expose secrets (`.env` values, the MySQL role passwords, the JWT signing secret) in client code, logs, or committed files.
- `JWT_SECRET` must be required at startup with no insecure fallback — fail loudly if unset (fixes bug #5).
- Add rate limiting to `/api/auth/login` (fixes bug #6).
- All user input is validated server-side via `express-validator` (fixes bug #20) in addition to the database-level `CHECK` constraints already present.
- Real payment integration (bKash/Nagad) is a Section 9 Phase 5 item — until then, do not ship a "fake" payment confirmation to production; keep it clearly marked as a test/sandbox flow.

---

## 9. Task Backlog

Work phase by phase, task by task. Do not start a phase before the previous one's tasks are checked off.

### Phase 0 — Fix the database setup path
- [ ] Merge `schema_extended.sql` and `add_rating_column.sql` into the sourced chain in `run_all.sql`, in correct dependency order (fixes bugs #7, #8)
- [ ] Add `status ENUM('active','blocked') DEFAULT 'active'` to the `users` table (fixes bug #9)
- [ ] Fix the `GET /api/books` category filter to use `category_id` (fixes bug #10)
- [ ] Regenerate `seed.sql` with real bcrypt hashes for all demo users (fixes bug #21)

### Phase 1 — Database security layer (Section 5)
- [ ] Write `roles_and_grants.sql`: three MySQL users with least-privilege GRANTs
- [ ] Write stored procedures: `CreateCourse`, `UpdateCourse`, `DeleteCourse`, `EnrollInCourse`, `PurchaseBook` (transactional), `AdminSetUserStatus`, `SubmitTeacherApplication`, `ReviewTeacherApplication`, `RecordWatchProgress`
- [ ] Create `public_user_profile` view (and any other column-hiding views needed)

### Phase 2 — Backend hardening
- [ ] Add `middleware/auth.js`: `verifyToken` + `requireRole(...)`, applied to every non-public route (fixes bug #1)
- [ ] Force `role: 'student'` on public registration regardless of request body (fixes bug #2)
- [ ] Update `config/db.js` to expose one pool per role, selected by `req.user.role`
- [ ] Replace raw queries in `courses.js`, `admin.js`, `users.js` with `CALL <procedure>` (fixes bugs #3, #4, #14, #15)
- [ ] Wire up `express-validator` on every POST/PUT route (fixes bug #20)
- [ ] Add rate limiting to `/api/auth/login`; remove the hardcoded `JWT_SECRET` fallback (fixes bugs #5, #6)

### Phase 3 — Close the business-logic gaps
- [ ] Build `POST /api/enrollments` (fixes bug #12)
- [ ] Rebuild `POST /api/books/purchase` as transactional via the `PurchaseBook` procedure (fixes bug #11)
- [ ] Wire `GET /api/users/:id/analytics` to call `GetStudentDashboard` instead of any hardcoded numbers (fixes bugs #14, #16)
- [ ] Build `teacher-applications.js` routes (fixes bug #17)
- [ ] Build `POST /api/watch-history` and connect it to updating `enrollments.progress` (fixes bug #19)
- [ ] Design (but defer implementation until Phase 5) the wallet-crediting logic for bug #18

### Phase 4 — React Native Android app
- [ ] Project scaffold: `npx react-native init` (TypeScript template), React Navigation, Axios, Keychain (per the stack agreed in this project's setup discussion)
- [ ] Auth screens (login/register) wired to the hardened `/api/auth` routes
- [ ] Student tab navigator + screens: Home (course browse), My Courses (enrolled + progress), Library (books), Profile
- [ ] Teacher tab navigator + screens: Dashboard, My Courses (create/edit), Upload (add video lesson), Wallet, Profile
- [ ] Admin tab navigator + screens: Dashboard, Users, Reports, Profile
- [ ] Video playback (YouTube-embedded or WebView, matching `videos.video_url`)
- [ ] Ensure zero business data is cached outside the API (ADR-006) — spot-check against bug #13 before calling this phase done

### Phase 5 — Feature roadmap (see Section 10 for prioritization)
- [ ] Tier 1 wire-ups: teacher application review UI, wallet dashboard, watch-history-driven progress bars
- [ ] Push notifications (Firebase Cloud Messaging) for: new lesson published, teacher application decision, report status change
- [ ] Certificates (PDF) on `enrollments.completed = true`
- [ ] bKash/Nagad payment integration replacing any placeholder payment flow

### Phase 6 — Testing
- [ ] Unit tests for every new stored procedure's allow/deny branches
- [ ] Integration tests for the enrollment and purchase flows specifically (these had the worst prior bugs)
- [ ] Manual E2E pass on a physical/emulated Android device covering: register → browse → enroll → watch → progress updates → teacher creates course → admin reviews report

### Phase 7 — Production readiness & Play Store
- [ ] Generate the upload keystore; configure `gradlew bundleRelease`
- [ ] Google Play Console: store listing, privacy policy, data safety form, content rating
- [ ] Internal testing track → closed testing → production rollout

### Current Status
*(Update this line as work progresses — this is the agent's persistent memory of where things stand.)*

> Backend phases 0-6 are implemented and verified: 167 unit tests + 95 integration tests pass against real MySQL 8.
> Phase 8 (backend) done: live classes, password reset/change, in-app account deletion, helmet/CORS/limits, public privacy + delete-account pages. See docs/BACKEND_V2.md.
> Next: mobile screens for live classes and account actions, hosting, payments decision, Play Console.

---

## 10. Feature Roadmap Prioritization (MoSCoW × Effort Tier)

Effort tiers reflect how much of the database plumbing already exists (Section 2.4):
- **Tier 1** — table exists, needs only a route + screen
- **Tier 2** — extends an existing table's shape
- **Tier 3** — needs a new subsystem/integration

| | Tier 1 | Tier 2 | Tier 3 |
|---|---|---|---|
| **Must have** | Real enrollment/purchase via API (Phase 3) | — | Push notifications for assignment/report updates |
| **Should have** | Wallet + watch-history-based progress | Certificates, quizzes | bKash/Nagad payment |
| **Could have** | Admin report triage UI | Coupons/referrals | Offline downloads |
| **Won't have this round** | — | — | Live classes, full analytics dashboards |

---

## 11. Environment Variables (`.env.example`)

```
# Backend
DB_HOST=localhost
DB_NAME=edumatrix
DB_STUDENT_USER=edumatrix_student
DB_STUDENT_PASSWORD=
DB_TEACHER_USER=edumatrix_teacher
DB_TEACHER_PASSWORD=
DB_ADMIN_USER=edumatrix_admin
DB_ADMIN_PASSWORD=
JWT_SECRET=
JWT_REFRESH_SECRET=
PORT=5000

# Mobile (mobile/.env)
API_BASE_URL=
```

Never commit `.env` or `.env.local` — only `.env.example` with empty values belongs in version control.
