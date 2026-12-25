# M.M. Carpio Construction Services - Operations Platform

A public marketing site, staff operations dashboard, and API for **M.M. Carpio Construction Services (MMCCS)**. The landing page captures quote requests and includes a consent-first cookie banner; internal staff use the `/admin` dashboard to manage leads, clients, projects, tasks, files, reporting, and consented website traffic analytics.

- **Single React app (`frontend/`):** React 19, Vite, Tailwind CSS v4 and React Router. The public landing page is at `/`; the staff dashboard is integrated as a lazy-loaded React Router branch at `/admin/*`. Landing components are JSX; admin components are TypeScript (TSX) under `frontend/src/admin`.
- **Dashboard libraries:** TanStack Query, Recharts, Lucide icons, shared Zod contracts.
- **Backend:** Node.js 22+, TypeScript, Express 5, MongoDB with Mongoose, Zod, bcrypt, MongoDB-backed job queue, Nodemailer.
- **Shared contracts:** `packages/shared` contains roles, permissions, service IDs, status enums, labels, currency helpers, and Zod request schemas.

## Quick start

Prerequisites: Node.js **22+** (tested on Node 24.9) and npm. Development uses the MongoDB Atlas connection in `backend/.env` (a replica set is required for transactions).

```powershell
# From D:\MMC
npm install
npm run dev
```

| Process | Local URL / purpose |
|---|---|
| Landing page | http://localhost:5180 |
| Staff dashboard | http://localhost:5180/admin/login |
| API | http://localhost:5050/api/health |
| Worker | Background process for quote emails, invites, password resets, and the daily digest |

The root `npm run dev` starts three processes with `concurrently`: the API, the worker, and the single Vite app on 5180. Vite proxies `/api` to the API on port 5050. Both the landing page (`/`) and the admin dashboard (`/admin`, `/admin/login`, `/admin/leads`, and so on) are React Router routes in the same React app, so no separate dashboard server or port is needed. The admin branch is lazy-loaded with `React.lazy`, keeping its code out of the initial landing bundle.

### Create the first Admin

There are no default credentials and no public sign-up. Create an Admin from the command line, then invite staff from **Settings > Team**.

```powershell
# Prompts for a password (12 to 72 characters) without echoing it
npm run create-admin -w backend -- --email you@example.com --name "Your Name"

# Non-interactive alternative: set ADMIN_PASSWORD in backend/.env or the shell, then run
$env:ADMIN_PASSWORD = 'use-a-secret-from-your-password-manager'
npm run create-admin -w backend -- --email you@example.com --name "Your Name"

# Reset an existing Admin password and reactivate the Admin role
npm run create-admin -w backend -- --email you@example.com --reset
```

Use the dashboard invitation flow to add Managers, Staff, Viewers, or additional Admins.

## Environment

Defaults work for local development once `backend/.env` has a valid `MONGODB_URI` and `MONGODB_DB_NAME`. Never commit `.env` files or credentials; `.env` and `.env.*` are gitignored except `.env.example`.

### `backend/.env`

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Set to `production` in deployed environments. |
| `PORT` | `5050` | API port. |
| `CLIENT_ORIGINS` | `http://localhost:5180` | Comma-separated origins allowed by CORS and admin origin checks. In non-production, localhost and private-LAN dev origins (such as Expo web on `http://localhost:8081`) are also allowed automatically. |
| `MONGODB_URI` | required | MongoDB Atlas or self-hosted replica-set URI. URL-encode special characters in the password. |
| `MONGODB_DB_NAME` | required | Explicit database name. An SRV URI without a database path otherwise defaults to `test`. |
| `APP_BASE_URL` | `http://localhost:5180/admin` | Public dashboard base used in invite and password-reset links. Production example: `https://your-domain.com/admin`. |
| `TRUST_PROXY` | `false` | Set `true` behind a trusted reverse proxy so secure cookies and client IP handling work correctly. |
| `QUOTE_RATE_LIMIT_MAX` | `5` | Public quote submissions allowed per IP per 15-minute window. |
| `SESSION_IDLE_MINUTES` | `30` | Sliding idle expiry for staff sessions. |
| `SESSION_ABSOLUTE_HOURS` | `12` | Hard session limit regardless of activity. |
| `UPLOAD_DIR` | `./data/uploads` | Local private upload directory used by the current storage driver. |
| `UPLOAD_MAX_BYTES` | `10485760` | Maximum upload size (10 MB). |
| `SMTP_HOST` | empty | SMTP server. Email delivery is enabled only when host and from address are set. |
| `SMTP_PORT` | `587` | SMTP port. |
| `SMTP_SECURE` | `false` | `true` for implicit TLS (for example port 465). |
| `SMTP_USER` / `SMTP_PASS` | empty | SMTP credentials when required by the provider. |
| `SMTP_FROM` | empty | Verified sender address. |
| `QUOTE_NOTIFY_TO` | empty | Office inbox for new quote request notifications. |
| `EXPO_ACCESS_TOKEN` | empty | Optional Expo access token for authenticated Expo Push API requests from mobile notifications. |
| `ADMIN_PASSWORD` | empty | Optional, used only by the `create-admin` CLI when creating or resetting an Admin non-interactively. Not read by the running API. |

Use dedicated database names per environment: `mmc_ops_dev`, `mmc_ops_test`, `mmc_ops_staging`, and `mmc_ops` in production. Keep `MONGODB_URI`, SMTP credentials, and admin passwords in a password manager or deployment secret store. Rotate any database password that has been shared in chat, screenshots, or logs, and use a dedicated Atlas user with `readWrite` on only the application database.

### `frontend/.env`

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `/api` | Quote API base. Keep `/api` for local proxy and same-origin production; set a full URL when the API is hosted separately. |

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Starts API, worker, and the single Vite app (landing plus `/admin` routes) in watch mode. |
| `npm run build` | Builds the React app (landing and lazy-loaded admin branch) into `frontend/dist`. |
| `npm run mobile` | Starts the Expo dev server for the native Android/iOS app in `mobile/`. |
| `npm run start` | Starts the API server from TypeScript via `tsx`. |
| `npm run worker:start -w backend` | Starts the background job worker for production. |
| `npm run typecheck` | Typechecks the backend and the TypeScript admin code (`frontend/src/admin`). |
| `npm run lint` | Lints all workspaces. |
| `npm test` | Runs frontend validator tests and backend integration tests. |
| `npm run create-admin -w backend -- --email ... --name ...` | Creates or resets an Admin account. |
| `npm run db:sync-indexes -w backend` | Creates or updates MongoDB indexes without auto-indexing at boot. Run before production start. |
| `npm run import-leads -w backend -- --input data/leads.json` | One-time, idempotent import of legacy JSON leads. |
| `npm run assets:prepare -w frontend` | Rebuilds optimized landing images, favicon, and OG image from staged originals. |

Backend tests use `mongodb-memory-server` in replica-set mode and take about a minute because each test resets the database and resynchronizes indexes.

## Project structure

```text
D:\MMC\
├─ package.json                    # npm workspaces (frontend, backend, packages/shared) and root scripts
├─ packages\shared\src\index.ts    # roles/permissions, enums, labels, Zod schemas, helpers
├─ mobile\                         # Expo React Native app (Android/iOS, EAS Build)
│  ├─ app\                         # Expo Router: login, tabs (home, quotes, analytics, notifications, account), lead detail
│  ├─ src\{api,auth,notifications,components,lib,theme}\...
│  ├─ app.json, eas.json, metro.config.js, babel.config.js
│  └─ README.md                    # mobile setup, EAS preview builds, push credentials
├─ frontend\                       # single React app: landing at /, admin at /admin/*
│  ├─ index.html
│  ├─ tsconfig.json                # typecheck for frontend/src/admin
│  ├─ vite.config.js               # single dev server on 5180, /api proxy to 5050
│  ├─ public\{favicon.png,og-image.jpg,robots.txt}
│  ├─ scripts\prepare-assets.mjs
│  └─ src\
│     ├─ App.jsx                   # BrowserRouter: "/admin/*" lazy AdminApp, "/" and "*" public layout
│     ├─ main.jsx
│     ├─ components\{layout,forms,sections,ui}\...  # includes CookieConsent and AnalyticsTracker in layout
│     ├─ data\, pages\, hooks\, services\, styles\, utils\analytics.js\, assets\images\...
│     └─ admin\                    # lazy-loaded dashboard branch (TypeScript)
│        ├─ AdminApp.tsx           # /admin routes, auth guard, providers
│        ├─ components\{AdminLayout.tsx,NotificationCenter.tsx,ReportPanels.tsx,ReportCharts.tsx,ui.tsx}
│        ├─ lib\{api.ts,auth.tsx,format.ts,notifications.tsx,reportDates.ts}
│        └─ pages\
│           ├─ AuthPages.tsx       # login, forgot/reset password, accept invite
│           ├─ OverviewPage.tsx
│           ├─ LeadsPage.tsx, LeadDetailPage.tsx
│           ├─ ClientsPages.tsx
│           ├─ ProjectsPages.tsx
│           ├─ TasksPage.tsx
│           ├─ NotificationsPage.tsx
│           ├─ ReportsPage.tsx
│           └─ SettingsPage.tsx
└─ backend\
   ├─ .env.example
   ├─ tests\{api.test.ts,helpers.ts}
   └─ src\
      ├─ app.ts, server.ts, worker.ts
      ├─ config\env.ts
      ├─ db\{connect.ts,models.ts,seed.ts,transaction.ts}
      ├─ middleware\{auth.ts,errorHandler.ts,notFound.ts,rateLimiters.ts}
      ├─ jobs\processor.ts
      ├─ routes\index.ts
      ├─ realtime\{hub.ts,wsServer.ts}
      ├─ scripts\{createAdmin.ts,importLegacyLeads.ts,syncIndexes.ts}
      ├─ services\{audit.service.ts,job.service.ts,mail.service.ts,notification.service.ts}
      ├─ types\{auth.ts,express.d.ts}
      ├─ utils\{access.ts,AppError.ts,asyncHandler.ts,crypto.ts,dates.ts,ids.ts}
      └─ modules\
         ├─ admin\{admin.routes.ts,admin.service.ts}
         ├─ analytics\analytics.routes.ts
         ├─ auth\{auth.routes.ts,auth.service.ts}
         ├─ clients\{client.routes.ts,client.service.ts}
         ├─ files\file.routes.ts
         ├─ leads\{lead.routes.ts,lead.service.ts,publicQuote.routes.ts,quote.validation.ts}
         ├─ notifications\notification.routes.ts
         ├─ projects\{project.routes.ts,project.service.ts}
         ├─ reports\{report.routes.ts,report.service.ts}
         └─ tasks\{task.routes.ts,task.service.ts}
```

## Backend architecture

The backend is a single-tenant modular monolith using routes, controllers/handlers, services, and repositories/models. Cross-cutting concerns live in middleware and shared utilities.

### MongoDB collections

- `users`, `sessions`, `invitations`, `password_reset_tokens`: staff identity and auth. Sessions and tokens have TTL indexes and are also checked against expiry in code.
- `leads`: public and manual leads with normalized email/phone, attribution, status, assignee, follow-up date, estimate, loss reason, conversion links, and first-contact/activity timestamps. A `publicId` UUID keeps the public quote API reference format stable.
- `lead_status_history`, `lead_activities`: funnel history and timeline entries for leads; project progress updates are stored in the same activities collection with `projectId`.
- `clients`, `projects`, `project_members`, `milestones`, `tasks`, `files`: delivery records. Project codes come from an atomic `counters` sequence (`PRJ-YYYY-###`).
- `loss_reasons`, `services`, `settings`: defaults seeded by `ensureDefaults`; targets are configurable in Settings.
- `jobs`: MongoDB job queue with atomic claim, retry/backoff, stale lock recovery, and max-attempt dead-letter state.
- `audit_logs`: append-only records for high-risk actions such as stage changes, assignments, value edits, conversions, uploads, exports, invites, and settings updates. Passwords, tokens, and raw lead PII are not written to logs.
- `analytics_events`: consent-gated first-party website events (`page_view`, `cta_click`, `quote_submit`, `outbound_click`) with anonymous visitor and session IDs, pathname, optional CTA label, UTM values, and external referrer host. No raw IP address or user agent is stored. Events expire after 24 months through a TTL index.
- `notifications`: per-user dashboard notifications with type, title, body, deep link, related entity, actor, and read timestamp. Notifications expire after 90 days through a TTL index.
- `mobile_sessions`: hashed rotating access/refresh tokens for the Expo mobile app, with device metadata and TTL expiry on refresh tokens.
- `push_tokens`: Expo push tokens per user/device for background mobile notifications.

### Key rules

- Money is stored as integer PHP centavos (`*Centavos` fields); formatting happens in the clients. Lead estimate, signed contract value, and collected cash are separate concepts.
- Timestamps are stored in UTC and reported in Asia/Manila.
- Multi-document writes use MongoDB transactions; this requires a replica set (Atlas provides one). Lead conversion is idempotent through a unique `conversionKey` and returns the existing project if repeated.
- Sparse unique indexes are used for optional keys such as `legacyId`, `conversionKey`, and `idempotencyKey` so documents without those fields do not collide.
- Filters are constructed field by field from validated values. Request bodies and query objects are never passed directly into Mongoose filters.
- Uploads are stored on a private local path with generated storage keys; allowed extensions are images, PDF, Office documents, CSV, TXT, and ZIP. Downloads require authentication, record access, and are served with `X-Content-Type-Options: nosniff`. Local storage suits a single API instance; replace it with private S3-compatible storage before horizontal scaling.

### Background jobs

The worker drains `jobs` in a loop:

- `quote.notification`: emails the office inbox (`QUOTE_NOTIFY_TO`) with the lead details and reply-to.
- `auth.invite` and `auth.password_reset`: sends one-time links based on `APP_BASE_URL`.
- `reports.daily_digest_build` and `reports.daily_digest`: at 08:00 Asia/Manila, builds each active user's workload snapshot and emails it.

If SMTP is not configured, jobs complete as skipped no-ops. Lead saving never depends on email delivery.

## Authentication and roles

- Staff login at `/admin/login` uses email and password. Passwords are hashed with bcrypt (cost 12, 12 to 72 characters). Legacy Argon2id hashes still verify if any exist. Session cookies are `HttpOnly`, `SameSite=Lax`, `Secure` in production, scoped to `/api/admin`, and backed by TTL-limited records in `sessions`.
- Idle expiry defaults to 30 minutes and absolute expiry to 12 hours. Sessions expire server-side and are checked on every request.
- State-changing admin requests require the `X-CSRF-Token` header issued with `/api/admin/auth/me` and login. Origin checks and the CORS allowlist add a second layer.
- Invites and password resets use random single-use tokens stored as SHA-256 hashes. Password reset revokes all existing sessions.
- Route guards and hidden navigation are UX only; every API endpoint enforces roles and record scope.

| Capability | Admin | Manager | Staff | Viewer |
|---|---|---|---|---|
| Users, roles, company settings, loss reasons | Yes | Invite Staff only | No | No |
| View all records | Yes | Yes | Assigned / member records only | Yes, read-only |
| Leads: create, edit, log activity, follow-ups | Yes | Yes | Assigned records | No |
| Reassign leads, mark Won/Lost/Archived, convert | Yes | Yes | No | No |
| Project details, milestones, progress updates, tasks | Yes | Yes | Member/assigned access | No edits |
| Add or remove project members | Yes | Yes | No | No |
| View financial values | Yes | Yes | Hidden unless granted per user | Yes |
| Reports | Yes | Yes | Scoped to own records, values hidden | Yes |
| CSV export | Yes | Yes | No | Yes |
| Audit log | Yes | Yes | No | No |

## Dashboard routes

| URL | Page |
|---|---|
| `/admin/login`, `/admin/forgot-password`, `/admin/reset-password`, `/admin/accept-invite` | Public auth flows. Authenticated users are redirected away from login. |
| `/admin` | Overview: KPI cards, action queue, work queues, charts, website traffic, project health, data quality. |
| `/admin/leads`, `/admin/leads/:id` | Pipeline board/list with filters, manual lead entry, detail with timeline, follow-up, loss reason, tasks, files, and conversion. |
| `/admin/clients`, `/admin/clients/:id` | Client directory, contacts, linked projects. |
| `/admin/projects`, `/admin/projects/:id` | Project portfolio and workspace for details, milestones, tasks, progress updates, team, and files. |
| `/admin/tasks` | Cross-project task list with my-tasks, overdue, and status filters. |
| `/admin/notifications` | Per-user notification inbox with All/Unread filters, live connection status, and mark-all-read. Also available from the header bell and browser tab title. |
| `/admin/reports` | KPI, pipeline, conversion, demand, source, location, loss reasons, website traffic, project risk, data completeness, CSV export. |
| `/admin/settings` | Team invites and role controls, company profile and targets, loss reasons, audit log. |

### Metric definitions

- **New leads:** leads created inside the selected period.
- **Uncontacted leads:** open leads with no logged contact activity; the oldest age is shown in hours.
- **Median first response:** median minutes from lead creation to the first logged call, email, meeting, or site visit.
- **Open pipeline:** open leads by status, with estimated value and percentage of open leads that have an estimate.
- **Win rate:** won / (won + lost) decisions inside the period.
- **Won value:** converted project contract value where available, otherwise the lead estimate. Staff without financial permission never receive value fields.
- **Project at risk:** active project with an overdue milestone, overdue open task, or no progress update within the configured threshold.
- **Data completeness:** missing estimated values, missing follow-ups, and active projects missing contract value or target end date.
- **Website traffic (Admin, Manager, Viewer):** consented page views, unique anonymous visitors, sessions, CTA clicks, quote submissions, top button clicks, traffic sources (UTM source, external referrer host, or direct), and page views over time. Staff accounts do not receive website analytics.

## Cookie consent and website analytics

- The public site shows a bottom cookie banner with a single **Accept All** button. The choice is stored in browser `localStorage` under `mmc_cookie_consent_v1`; no analytics event is sent before acceptance.
- After acceptance, the landing page records first-party events for page views, CTA button clicks (hero CTAs, service cards, project cards, project modal CTA, header and mobile CTAs), quote form submissions, and footer contact/outbound links. Admin routes are never tracked.
- Anonymous IDs are random UUIDs in `localStorage` (`mmc_analytics_visitor_id`) and `sessionStorage` (`mmc_analytics_session_id`). Event payloads include pathname only (no query strings), optional CTA label, UTM source/medium/campaign, and external referrer host/path. IP addresses and user agents are not stored with analytics events.
- Events are accepted by `POST /api/analytics/events` (rate limited, schema validated) and stored for up to 24 months. Overview and Reports show a **Visitors and button clicks** panel for Admin, Manager, and Viewer roles.
- To reset consent while testing, clear site data for `localhost` in the browser. If a visitor does not accept the banner, no analytics requests are made.

## Live notifications

- Authenticated dashboard clients connect to `WS /api/admin/ws` using the same session cookie (scoped to `/api/admin`) and CSRF-free read channel; the server validates the session, idle/absolute expiry, active user status, and allowed `Origin` during the upgrade. Sessions are revoked on logout, disable, password reset, idle expiry, or absolute expiry.
- Each notification is persisted in `notifications` for the recipient before being pushed, so anything missed while offline appears in the inbox later. Multiple tabs or devices for the same user receive the same event, and read state stays in sync across them.
- Triggered events: new public quote request (Admin, Manager, Viewer), lead assignment/reassignment, lead conversion, project assignment, project member added, project stage change, task assignment/reassignment, and a new team member accepting an invite (Admins).
- The dashboard shows a header bell with an unread badge and recent-notifications dropdown, a Notifications tab in the sidebar with its own unread badge, live toast cards, a full notifications page, and an unread counter in the browser tab title (`(3) MMC Operations Dashboard`). Related React Query caches (leads, projects, tasks, reports) refresh automatically when a live notification arrives.
- If the WebSocket disconnects, the client reconnects with exponential backoff and marks the session anonymous on `4401` closures.

## Native mobile app (Phase 1)

The `mobile/` workspace is an Expo React Native app for Android/iOS, built and distributed with EAS Build. See `mobile/README.md` for local development, EAS preview builds (Android APK and iOS internal/TestFlight), and push credential setup.

Phase 1 scope:

- **Home** — quote request KPIs (new, open, uncontacted with age, overdue follow-ups), website traffic snapshot, latest 5 quote requests, work-queue shortcuts, live connection status.
- **Quotes** — quote request list with search, quick filters (uncontacted, overdue follow-up, mine, open, website), status filter, infinite scroll; detail with contact call/email actions, client message, source/UTM attribution, pipeline info, activity/status timeline, log activity, update status (with loss reasons), follow-up scheduling, and assign/reassign (Admin/Manager).
- **Analytics** — Admin/Manager/Viewer only: unique visitors, page views, sessions, CTA clicks, quote form submits, daily page-view trend, traffic sources, top pages, top CTA buttons; 7-day default with 30-day toggle.
- **Alerts** — live notification inbox with unread badge, mark read/all, delete, WebSocket + Expo push delivery, deep links to quote detail.
- **Account** — profile/role, live connection state, website-analytics availability, app version, push registration status/retry, sign out.

Mobile auth uses bearer access tokens (30 minutes) with rotating refresh tokens (30 days) stored in `expo-secure-store`; web cookie sessions are unchanged. The mobile realtime channel uses single-use 60-second tickets to connect to `WS /api/mobile/ws?ticket=...`, and Expo push tokens are sent alongside WebSocket events when a notification is created. Out of Phase 1: projects/clients/tasks workspaces, manual lead creation, convert-to-project, settings/user management, CSV export, and offline write sync.

## Public and admin API summary

Base URL: `/api`.

**Public**

- `GET /api/health`
- `POST /api/quotes`: unchanged public field contract plus optional attribution (`source`, `utmSource`, `utmMedium`, `utmCampaign`, `utmTerm`, `utmContent`, `referrer`, `landingPath`). Honeypot field `website` is silently accepted without storing. Returns `201` with a UUID reference `id` and `createdAt`, or `400 VALIDATION_ERROR` with `fields`.
- `POST /api/analytics/events`: consent-gated first-party analytics event (`page_view`, `cta_click`, `quote_submit`, or `outbound_click`) with anonymous IDs, pathname, optional label, UTM fields, and referrer host. Rate limited per IP and capped at 200 characters per text field. Returns `202` with `{ accepted: true }`.

**Mobile app (bearer token auth)**

- `POST /api/mobile/auth/login` → user, `canViewWebsiteAnalytics`, access token (30 minutes), rotating refresh token (30 days)
- `POST /api/mobile/auth/refresh`, `POST /api/mobile/auth/logout` (revokes the mobile session, closes live sockets, optionally removes a push token)
- `GET /api/mobile/me` (also `GET /api/mobile/auth/me` with bearer token)
- `GET /api/mobile/home?range=7d|30d` → compact quote-request KPIs, website snapshot, latest 5 quotes, unread notifications
- `GET /api/mobile/leads`, `GET /api/mobile/leads/:id`, `PATCH /api/mobile/leads/:id`, `POST /api/mobile/leads/:id/activities` → same scoping, permissions, and financial masking as web leads
- `GET /api/mobile/loss-reasons`, `GET /api/mobile/users/options`
- `GET /api/mobile/analytics/website?range=7d|30d` → website visitor metrics with daily Asia/Manila buckets (Admin, Manager, Viewer only; Staff gets 403)
- `GET/PATCH/POST/DELETE /api/mobile/notifications...` → per-user notification inbox (reuses web notification service)
- `POST /api/mobile/devices`, `DELETE /api/mobile/devices` → register/unregister an Expo push token
- `POST /api/mobile/realtime/ticket` → single-use, 60-second WebSocket ticket; connects to `WS /api/mobile/ws?ticket=...`

**Admin auth**

- `POST /api/admin/auth/login`, `POST /api/admin/auth/forgot-password`, `POST /api/admin/auth/reset-password`
- `GET /api/admin/auth/invite?token=...`, `POST /api/admin/auth/accept-invite`
- `GET /api/admin/auth/me`, `POST /api/admin/auth/logout`

**Admin resources (session + CSRF required for writes)**

- `/api/admin/leads` and `/api/admin/leads/:id` (list, create, detail, update, `/activities`, `/convert`)
- `/api/admin/clients` and `/api/admin/clients/:id`
- `/api/admin/projects` and `/api/admin/projects/:id` (plus `/activities`, `/milestones`, `/members`)
- `/api/admin/tasks` and `/api/admin/tasks/:id`
- `/api/admin/files` (`POST` multipart upload, `GET /:id/content`, `DELETE /:id`)
- `/api/admin/reports/overview?from=YYYY-MM-DD&to=YYYY-MM-DD`, `GET /api/admin/reports/leads.csv`, `GET /api/admin/reports/projects.csv`
- `/api/admin/users`, `/api/admin/users/options`, `/api/admin/users/invite`, `PATCH /api/admin/users/:id`
- `GET/PATCH /api/admin/settings`, `GET/POST/PATCH /api/admin/loss-reasons`, `GET /api/admin/audit-logs`
- `GET /api/admin/notifications`, `PATCH /api/admin/notifications/:id/read`, `POST /api/admin/notifications/read-all`, `DELETE /api/admin/notifications/:id`
- `WS /api/admin/ws`: authenticated WebSocket for live dashboard notifications (session cookie + allowed `Origin` required). Receives `connected`, `notification`, `notification_read`, `notifications_read_all`, and `notification_deleted` events.

## Assets and provenance

Landing imagery is bundled locally from the company Drive folder (`https://drive.google.com/drive/folders/1UI-E_IOqo8RcvSWn4HosnSYJpCmfPqOs`). The site does not hotlink Drive at runtime. The dashboard reuses the company favicon and its own UI icon set.

| Output asset | Source | Notes |
|---|---|---|
| `brand/mmc-logo.png`, favicons | Profile PPTX `1Q2XEKe4yy-btw3OKF0a8PsODEXW8O0QB`, `ppt/media/image69.jpg` | Official circular MMC mark. |
| `hero/retail-excellence.webp` | `1htm3WdXwNTjutyfri6CMAuj-Prc5o5Sg` | Raw project storefront photo; also composited into `public/og-image.jpg`. |
| `about/team-fitout.webp` | `1NFOmyf9ozmUcvitvWjXu1ffiUUZ8RaOp` | Retail fit-out team photo. |
| `about/interior-progress.webp` | `1u-oVdsgDkzUYyqwrzrwu1Mg7cl48fotA` | Fit-out works in progress. |
| `projects/bvlgari-store.webp` | `1jMVKsa7AEBWyZ0LwJLE34VUCeiINHZQ3` | Bvlgari Store, Greenbelt 3 / Solaire. |
| `projects/givenchy-glass.webp` | `1hRs-SsbP4HiCF-t1Zx1Wb06m3qfIoGgs` | Givenchy Store glass door and metal works. |
| `projects/high-park-airshaft.webp` | `1o_9XRSlDsfLV_vZhCLLH8C4oztMe_WtY` | Alveo High Park airshaft cover installation. |
| `projects/orean-balcony.webp` | `1Z4XzwtrO2ekG8LKpTzaCcy41IIe4P-gP` | Alveo Orean Place Tower 02 balcony railings. |
| `projects/one-ayala-chute.webp` | `1JkCbKGIgkzvbg3e4aiSpyA9sAV3mtrcv` | One Ayala Avenue Hotel linen chute. |
| `projects/orean-perimeter-fence.webp` | `1CFW-DcCJp0G9l5D56uF4RYNQvpN0OVu2` | Alveo Orean Place Tower 01 perimeter fence. |

The optimized assets are committed under `frontend/src/assets`; originals and processing previews stay in the ignored `frontend/.asset-staging/` folder. `npm run assets:prepare -w frontend` regenerates WebP crops, favicon, and OG image with `sharp` when staged originals are present.

Company facts come from the 2026 profile. No testimonials, ratings, or unverified claims were invented; the Facebook link remains a name search until an official URL is confirmed.

## Deployment

For the mobile Ads tab and social account connections (Render env, Meta/LinkedIn/TikTok apps, client guide), see [docs/ads-social-setup.md](docs/ads-social-setup.md).

### 1. Build and host the frontend

```powershell
npm run build
```

Deploy the contents of `frontend/dist` to a static host or CDN. This is one SPA: `/` serves the landing page and `/admin` is handled by the React Router branch inside the same app.

- Landing and `/admin` routes: all non-file paths must fall back to `/index.html` so direct visits and reloads such as `/admin/leads/<id>` work.
- API: proxy `/api/*` to the backend service on the same origin so session cookies stay first-party.
- `robots.txt` disallows `/admin`; the admin branch also sets `noindex, nofollow` metadata while mounted.

```nginx
location ^~ /api/ {
  proxy_pass http://api_upstream;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
}
location / { try_files $uri $uri/ /index.html; }
```

The `/api/admin/ws` WebSocket path rides on the same `/api` proxy rule and session cookie, so no extra origin or port is needed. In local development, the Vite `/api` proxy already enables WebSockets (`ws: true`).

Before launch, update Open Graph/canonical URLs in `frontend/index.html` to absolute production URLs.

### 2. Run the API and worker

Set `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_DB_NAME`, `CLIENT_ORIGINS` (the production origin), `APP_BASE_URL`, `TRUST_PROXY=true`, SMTP variables, and `UPLOAD_DIR` (persistent volume). Then:

```powershell
npm run db:sync-indexes -w backend
npm run start -w backend
npm run worker:start -w backend
```

Security checklist for production: HTTPS only, `Secure` cookies through `NODE_ENV=production`, trusted reverse proxy, Atlas IP access list restricted to API/worker egress and developer IPs where needed, least-privilege database user, encrypted Atlas backups with restore tests, SMTP SPF/DKIM/DMARC, upload volume backups, error monitoring, and uptime checks on `/api/health`.

## Verification

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

- Backend tests cover public quote validation, persistence, job processing, rate limits, CORS, login and CSRF, invites, role scoping, financial masking, activity and loss workflows, idempotent lead conversion, project workspaces, file upload/download permissions, reporting, settings, secret hygiene, notifications REST ownership, authenticated WebSocket delivery, and the mobile auth/leads/analytics/devices/WebSocket API.
- Browser checks cover landing quote submission with attribution, the cookie banner and consent-gated page view and CTA events, the website traffic report panel, `/admin` login and `next` redirect, overview and charts, manual lead creation, activity logging, qualification, conversion, project milestones/tasks/progress/files, clients, tasks, reports, settings, and mobile layout.

## Current scope and next steps

Implemented for Phase 1: MongoDB-backed lead-to-project operations, staff auth and roles, audit log, private file uploads, reporting and insights, CSV exports, email job queue, and daily digest.

Not yet built: proposal/estimate builder with PDF export, line-item pricing, site inspection/progress report forms with photo checklists, variation orders, client portal, accounting integration, and S3-compatible storage. The dashboard uses local private upload storage and has no TOTP enrollment UI yet. The admin branch is already lazy-loaded as a whole, but its chunk is still large because all admin pages and Recharts ship together; split individual admin pages with `React.lazy` if the first dashboard load needs to be smaller.
