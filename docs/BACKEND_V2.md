# Backend v2 - what changed and how to deploy it

Same architecture as before (ADR-002/003): Express is a thin layer, every decision is made in MySQL
stored procedures, one MySQL account per role. Everything below follows that rule.

## New features

### Live classes
Edumatrix does not host video. A teacher schedules a class with an external meeting link
(Google Meet, Zoom, Teams, Jitsi, Whereby - configurable with `LIVE_ALLOWED_HOSTS`). If no link is
given, a private Jitsi room is created. The link is returned only to the course owner/admin, and to an
enrolled student through `POST /:id/join` while the join window is open (10 minutes before the start).
All times are UTC ISO-8601; `starts_at` in requests MUST carry a zone, e.g. `2026-10-12T20:00:00+06:00`.

| Method and path | Who | Notes |
|---|---|---|
| `GET /api/live-classes?range=upcoming\|past` | signed in | classes of my enrolled courses + the ones I teach (admin: all) |
| `GET /api/live-classes/course/:courseId` | signed in | schedule of one course; `join_url` only for owner/admin |
| `POST /api/live-classes` | teacher, admin | `{course_id,title,description?,starts_at,duration_min,join_url?}` |
| `PUT /api/live-classes/:id` | owner, admin | only while scheduled; a time change notifies students |
| `POST /api/live-classes/:id/cancel` | owner, admin | `{reason?}`; students notified |
| `POST /api/live-classes/:id/start` | owner, admin | from 15 min before the start; students get "Live now" |
| `POST /api/live-classes/:id/end` | owner, admin | returns the attendee count |
| `POST /api/live-classes/:id/join` | enrolled student, owner, admin | returns `join_url`, records attendance |
| `GET /api/live-classes/:id/attendance` | owner, admin | who joined, how many times |

Rules enforced in SQL: no double-booking a teacher, max 50 upcoming classes per teacher, 5-480 minutes,
at most one year ahead, students only see classes of PUBLISHED courses they are enrolled in.
A background job (`PushLiveTick`, every minute) marks never-started classes "missed", closes classes the
teacher forgot to end, and sends ONE reminder 15 minutes before each class. Status is also derived from
the clock, so listings are right even if the job is off.
Notification types added: `live_scheduled`, `live_updated`, `live_cancelled`, `live_started`,
`live_reminder`, `course_withdrawn`, `security`.

### Account lifecycle (Google Play requirements)
| Method and path | Notes |
|---|---|
| `DELETE /api/users/me` `{password}` (alias `POST /api/users/me/delete`) | anonymizes the account, see below |
| `POST /api/users/me/password` `{current_password,new_password}` | returns a fresh token pair; older refresh tokens die |
| `POST /api/auth/forgot-password` `{email}` | always 200, same text (no account enumeration) |
| `POST /api/auth/reset-password` `{token,password}` | single use, 30 minutes; only a SHA-256 of the token is stored |

Account deletion erases enrolments, progress, certificates, reviews, reports, notifications, devices,
login history and attendance; overwrites name/e-mail/phone; blocks and stamps the row `deleted_at` (an admin
cannot revive it). Purchases and wallet transactions stay, unlinked from any identity. A teacher's courses
are archived (students keep their records), upcoming classes are cancelled, students are told, and a
non-empty wallet must be settled first. Admins must be demoted by another admin before they can delete themselves.
Public pages: `/privacy`, `/delete-account` (use these URLs in the Play Console), `/reset-password`.
**Edit the privacy text for your organisation and set `SUPPORT_EMAIL`.**

### Hardening
helmet headers, CORS restricted by `CORS_ORIGINS` (the Android app needs none), 100 kB body limit, global
rate limit (`API_RATE_LIMIT`), production start-up checks (secrets >= 32 chars, https `PUBLIC_URL`),
graceful shutdown, `closeAll()` for DB pools. Bug fixed: certificate code check used `BINARY ... REGEXP`,
which MySQL 8 rejects (every certificate request would have failed).

## Install / upgrade
Fresh database: `cd database && mysql -u root -p --default-character-set=utf8mb4 --init-command="SET @edumatrix_student_pw='...', @edumatrix_teacher_pw='...', @edumatrix_admin_pw='...', @edumatrix_push_pw='...'" < run_all.sql`
Existing database (keeps data): `cd database/migrations` and run `002_live_classes_and_accounts.sql` the same way,
with the SAME passwords as your `.env`. `run_all.sql` itself is for fresh installs only (it re-inserts seed data).
Then `cd backend && npm install && cp .env.example .env` (fill it in) and `npm start`.
`DB_PUSH_USER/DB_PUSH_PASSWORD` are needed for live-class reminders even if you never use Firebase.

## Production checklist
1. Linux VPS, Node 20+, MySQL 8, Caddy or nginx for HTTPS; `NODE_ENV=production`, `TRUST_PROXY=1`, `PUBLIC_URL=https://...`.
2. Two different secrets from `openssl rand -hex 32`. Strong, different passwords for the 4 DB accounts.
3. SMTP settings so password-reset e-mails are delivered; test one end to end.
4. Automatic MySQL backups; run the app with PM2 or Docker (restart on failure).
5. Keep paid courses off until a payment provider is chosen (still answers 402).

## Tests
`cd backend && npm test` - 167 unit tests, no database needed.
`npm run test:integration` - 95 tests against a real MySQL (set `ITEST_ROOT_USER/ITEST_ROOT_PASSWORD` too, to
include the tests that move the clock and create a throwaway teacher; never on a production database).

## Also included (added after the first delivery)
- **Mobile screens** (type-checked with `tsc`): Live tab (list, join, and for teachers start/end/cancel), schedule-a-class form,
  Forgot password (login screen), Change password and Delete my account (Profile).
- **Deployment kit** in `deploy/` and `docs/DEPLOY.md`; **Play Store checklist** in `docs/PLAY_STORE_CHECKLIST.md`.
- `deploy/finish-production.sh` removes the demo data and creates the real admin.

## Not done (needs you)
- Create the Android project and build the signed bundle (`docs/PLAY_STORE_CHECKLIST.md`); the mobile app has never run on a device or emulator.
- Domain, VPS, SMTP account, Play developer account, app icon, screenshots, store texts.
- Legal review of the privacy text. Decision on payments (bKash/Nagad vs Google Play Billing).
- Web app (`web/`) has no live-class or account screens yet; it can use the same endpoints.
- `deploy/install-ubuntu.sh` was tested in pieces (env generation, DB load, production-prep, the server in production mode over HTTP) but not as one run on a fresh Ubuntu server; read its output on first use.
