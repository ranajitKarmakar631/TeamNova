# Project Architecture

This document describes TaskNova as implemented: a React single-page application backed by a modular Express/TypeScript API, MongoDB, Redis, BullMQ background workers, and Socket.IO realtime channels.

## 1. System overview

```mermaid
flowchart LR
  Browser[Browser]
  UI["React 18 + Vite Client\nLazy routes, React Query, Redux"]
  API["Express + TypeScript API\n/api/v1 & legacy /api"]
  Socket["Socket.IO Server\nWorkspace presence & live notifications"]
  Redis[(Redis\nCache, Rate Limits, BullMQ, Token Blacklist)]
  Workers["Background Workers\nbackend/src/workers.ts"]
  Mongo[(MongoDB via Mongoose\nACID Replica-Set / Standalone Fallback)]
  Browser --> UI
  UI -->|"Axios JSON + HttpOnly cookies\n15s timeout"| API
  UI -->|"Authenticated WebSocket\nWorkspace rooms"| Socket
  API --> Redis
  API --> Mongo
  API -->|"Enqueue jobs"| Workers
  Workers --> Redis
  Workers --> Mongo
```

The frontend and backend are separate Node/TypeScript applications (`TaskNova/client` and `TaskNova/backend`) orchestrated together for containers in [backend/docker-compose.yml](TaskNova/backend/docker-compose.yml) and verified in CI via [ci.yml](TaskNova/.github/workflows/ci.yml).

## 2. Repository layout

```text
TaskNova/
├── .github/workflows/ci.yml        # Backend tsc/node:test + Client tsc/lint/build pipeline
├── backend/
│   ├── src/
│   │   ├── @types/                 # Express/session TypeScript extensions
│   │   ├── __tests__/              # Node built-in test runner suite (node:test)
│   │   ├── common/
│   │   │   ├── enums/              # Role names, association scopes, error codes, task enums
│   │   │   ├── middlewares/        # Auth guard, security headers, correlation IDs, rate limiters, error handler
│   │   │   └── utils/              # Structured logger, regex escaping, transaction runner, JWT/bcrypt helpers
│   │   ├── config/                 # Zod-validated env config, MongoDB pooling, Redis/SMTP mail transport
│   │   ├── modules/                # Feature modules (auth, user, workspace, member, invite, project, task,
│   │   │                           # teams, association, comment, notification, meeting, chats/socket)
│   │   ├── redis/                  # Redis singleton, typed keys/TTLs, SCAN pipeline invalidation
│   │   ├── seeders/                # Role/permission seed script
│   │   ├── index.ts                # Express + Socket.IO composition root (`require.main` guarded)
│   │   └── workers.ts              # Standalone BullMQ worker entrypoint (`npm run start:workers`)
│   ├── .env.example
│   ├── Dockerfile
│   └── docker-compose.yml
└── client/
    ├── public/images/              # Optimized static media assets
    ├── src/
    │   ├── components/             # UI primitives, ErrorBoundary, workspace/project/task/meeting components
    │   ├── constant/               # Shared frontend role/permission/task constants
    │   ├── context/                # QueryProvider, AuthProvider, SocketProvider
    │   ├── features/               # Modular API functions, query keys, and TanStack Query hooks
    │   ├── hooks/                  # Permissions, workspace ID resolution, debounce, toast/dialogs
    │   ├── layout/                 # BaseLayout and AppLayout
    │   ├── lib/                    # Axios client with 401 refresh & cache clear, WebCrypto comment encryption,
    │   │                           # Lexical markdown parser with URL protocol sanitization, queryClient
    │   ├── page/                   # Route screens (lazy-loaded)
    │   ├── redux/                  # Redux store & auth slice
    │   └── routes/                 # Protected/Auth/Base route guards and lazy-pages split
    ├── Dockerfile
    ├── nginx.conf
    └── vite.config.ts              # Vendor chunk splitting & build configuration
```

## 3. Backend architecture

### Startup, health probes, and worker separation

- `backend/src/index.ts` mounts security headers (`securityHeadersMiddleware`), correlation IDs (`requestCorrelationMiddleware` via `X-Request-Id`), `cookie-parser`, credentialed CORS (`FRONTEND_ORIGIN`), JSON/URL-encoded body size limits (`2mb`), and Redis-backed fixed-window rate limiters (`createRateLimiter`).
- **Health endpoints**:
  - `GET /health/live` (and legacy `GET /api/health/live`): process liveness probe returning HTTP 200 without blocking on external I/O.
  - `GET /health/ready` (and legacy `GET /api/health/ready`): verifies both Mongoose `readyState === 1` (`db.admin().ping()`) and `redis.ping() === "PONG"`, returning HTTP 503 if either dependency is degraded.
- **Standalone worker process**: Setting `RUN_IN_PROCESS_WORKERS=false` disables in-process BullMQ execution on API replicas so notifications and meeting reminder queues can scale independently via `npm run start:workers` (`src/workers.ts`).
- **Graceful shutdown**: Closes Socket.IO, drains the HTTP server, shuts down BullMQ workers/queues, quits Redis, and disconnects Mongoose before exiting.

### API versioning & mounted routers

Routers are mounted identically under both **`/api/v1`** (preferred) and legacy **`/api`** (backward compatible):

- Public / rate-limited auth routes:
  - `/api/v1/auth` (`/api/auth`): register, login, multi-device refresh rotation (`RefreshSessionModel`), logout (revokes access `jti`/token in Redis blacklist + revokes refresh session family + clears user caches).
  - `/api/v1/invites/details` (public summary without recipient PII), with authenticated endpoints under `/api/v1/invites`.
- Authenticated routers (`apiRateLimiter` + `isAuthenticated`):
  - `/api/v1/users` (`/api/user`)
  - `/api/v1/workspaces` (`/api/workspace`)
  - `/api/v1/members` (`/api/member`)
  - `/api/v1/projects` (`/api/project`)
  - `/api/v1/tasks` (`/api/task`)
  - `/api/v1/comments` (`/api/comment`)
  - `/api/v1/associations` (`/api/association`)
  - `/api/v1/teams` (`/api/team`)
  - `/api/v1/notifications` (`/api/notification`)
  - `/api/v1/meetings` (`/api/meeting`)

### Authentication, authorization & tenant isolation

1. **Multi-device JWT + Refresh Session Rotation**: Access tokens (default `15m`) and refresh tokens (default `7d`) embed unique `jti` claims. Refresh tokens are stored in `RefreshSessionModel` as SHA-256 hashes tied to a `tokenFamily`; token reuse revokes the entire family.
2. **Account Status Enforcement**: `isAuthenticated`, login, refresh, and Socket.IO handshake middleware reject deactivated accounts (`isActive === false`) and revoked access tokens.
3. **Production Secret Validation**: `buildAppConfig()` fails fast at startup in `NODE_ENV=production` if `MONGO_URI` is missing or if `SESSION_SECRET`, `JWT_ACCESS_SECRET`, or `JWT_REFRESH_SECRET` are shorter than 32 characters.
4. **Scoped RBAC & Project/Meeting Privacy**:
   - Project overview, analytics, members, teams, and tasks enforce workspace membership and `EMPLOYEE` project access before reading cached Redis entries (`project:overview:{workspaceId}:{projectId}` / `project:analytics:{workspaceId}:{projectId}`).
   - Workspace task codes use an atomic workspace-scoped `TaskCounter` (`TSK-0001`+) backed by compound uniqueness `{ workspace: 1, taskCode: 1 }`.
   - Cascade workspace/project deletions run inside `runInTransaction()` (ACID MongoDB sessions on replica sets / `mongos` with automatic fallback on standalone nodes).
   - Meetings validate `http:`/`https:` meeting URLs, enforce private (`CUSTOM`/`INDIVIDUAL`) viewer and organizer management bounds, and atomically claim action items (`linkedTaskId: null`) during task conversion.
   - Notification manual dispatch endpoints (`/send`, `/send/bulk`) are restricted to workspace `OWNER`/`ADMIN` with verified recipient workspace membership and HTML-escaped email templates.

### Realtime Socket.IO & caching

- `SocketService` authenticates handshakes against JWT + Redis blacklist + `User.isActive`, scopes presence tracking (`ws:online:{workspaceId}` with 24h TTL) and broadcasts to `workspace:{workspaceId}` rooms, verifies `Chat` participant membership before joining/messaging/typing/reading, and scopes notification unread events by `workspaceId`.
- `redis.service.ts` uses non-blocking `scanStream` pipeline batches for prefix cache invalidation instead of blocking `KEYS` commands.

## 4. Frontend architecture

### Performance & reliability

- **Route-level & Dialog Code Splitting**: `routes/common/lazy-pages.tsx` dynamically imports all route pages inside `Suspense`, and `vite.config.ts` splits third-party vendors (`vendor-react`, `vendor-query`, `vendor-radix`, `vendor-lexical`, `vendor-charts`, `vendor-forms`, `vendor-socket`, `vendor-ui-utils`, `vendor-misc`).
- **Feature Flags**: Experimental or unconfigured integrations cleanly gate behind environment variables (`VITE_ENABLE_CHAT === "true"`, `VITE_ENABLE_GOOGLE_OAUTH === "true"`).
- **Error Handling & Session Hygiene**: `ErrorBoundary` wraps the router tree; `axios-client.ts` (15s timeout) and Redux `logoutUser` invoke `clearAppQueryCache()` on auth failure or logout so React Query state never leaks across sessions.
- **Task, Calendar & Meeting UX**:
  - `TaskView` provides Board (with column `+` quick-add wired via controlled `CreateTaskDialog`), List (`DataTable`), and due-date monthly `TaskCalendarView`.
  - `TaskDetailSheet` supports multi-assignee toggles, preserves `EMPLOYEE` team RBAC, uses `ConfirmDialog` for deletion, and passes `projectId` to cache invalidators.
  - `MeetingCalendarView` renders calendar month cells using true weekday offsets and supports early/late week slots; `ScheduleMeetingDrawer` converts date/time wall-clock values in the selected IANA timezone using `Intl.DateTimeFormat`; `MeetingDetailsDrawer` validates `http:`/`https:` links and aligns management controls with backend roles.
  - `markdownParser.ts` restricts inline/Lexical links to `http:`, `https:`, `mailto:`, `#`, and safe relative `/` URLs.

## 5. Local commands & verification

| Working directory | Command | Purpose |
| --- | --- | --- |
| `TaskNova/backend` | `npm run dev` | Run TypeScript API in development |
| `TaskNova/backend` | `npx tsc --noEmit` | Type-check backend without emitting |
| `TaskNova/backend` | `npm run build` | Compile backend to `dist/` |
| `TaskNova/backend` | `npm test` | Build and execute `node --test dist/__tests__/*.test.js` |
| `TaskNova/backend` | `npm start` / `npm run start:workers` | Start API server / dedicated BullMQ worker process |
| `TaskNova/client` | `npm run dev` | Start Vite development server |
| `TaskNova/client` | `npm run lint` | Run ESLint across frontend sources |
| `TaskNova/client` | `npm run build` | Type-check (`tsc -b`) and build optimized production assets |
