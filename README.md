# Edumatrix (merged)

One repo, one server: the **React web app** (`web/`) is served by the **Express + MySQL backend** (`backend/`) on the same origin, so there is no CORS or API-URL setup.

```
backend/          Express API (MySQL, JWT, stored procedures) - also serves web/dist
database/         schema, procedures, triggers, views, seed, roles/grants
web/              React + Vite web app (students, teachers, admins; English/Bangla)
mobile/           React Native Android app (native design, same API) - build: BUILD_APK.md
legacy-frontend/  the original vanilla-JS frontend, no longer served (safe to delete)
```

## Run it

1. Create the database: run `database/run_all.sql` (see the order inside; `roles_and_grants.sql` creates the per-role DB accounts).
2. `cp backend/.env.example backend/.env` and fill in DB passwords plus two *different* long random `JWT_SECRET` / `JWT_REFRESH_SECRET` values.
3. Start everything:
   - Windows: `start.bat`
   - macOS/Linux: `./start.sh`

   The scripts install dependencies, build the web app if needed, and start the server at **http://localhost:5000**.

Demo logins for DEVELOPMENT ONLY (from `database/seed.sql`; `deploy/finish-production.sh` deletes them before launch): student `rahul.verma@email.com` / `Password@123`, teacher `aarav.sharma@email.com` / `Password@123`, admin `admin@edumatrix.com` / `Admin@12345`.

## Web development (hot reload)

```sh
cd backend && npm start        # API on :5000
cd web && npm run dev          # app on http://localhost:5173, /api proxied to :5000
```

- `BACKEND_URL=http://host:port npm run dev` points the dev proxy elsewhere.
- Hosting the web app separately from the API? Set `VITE_API_BASE_URL` (must end in `/api`) in `web/.env.production` before `npm run build`.
- `WEB_DIST=/path` makes the backend serve a build from another folder.

## Checks

```sh
cd backend && npm test             # 153 unit tests
cd web && npm run typecheck && npm run build
```

API reference for every screen: `web/docs/screens-to-endpoints.md`.

## What changed in the merge

- The React app from *Frontend-Learning-Platform* was extracted from its Replit/pnpm monorepo into a standalone npm project (`web/`). Unused scaffolding (shadcn/Tailwind components, mock-up sandbox, placeholder API server, generated API libs, Replit plugins) was dropped; app code is untouched.
- `backend/server.js` now serves `web/dist` (instead of `frontend/`) with a fallback to `index.html` so client-side routes like `/app/home` survive a refresh. API routes, auth guards, and the JSON 404 for unknown `/api/*` paths are unchanged.

## Backend v2
Live classes, password reset, in-app account deletion and production hardening: see [docs/BACKEND_V2.md](docs/BACKEND_V2.md).
