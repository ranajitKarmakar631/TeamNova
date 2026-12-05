# TaskNova (`TeamNova`) — Complete Project Audit Report

**Audit Date:** 2026-12-05  
**Repository:** `c:\Users\ranaj\Downloads\TaskNova\TaskNova`  
**Audit Scope:** Full-stack static & dynamic audit (Backend Express/TypeScript/MongoDB/Redis/BullMQ/Socket.IO + Frontend React/Vite/Tailwind/Radix + Live E2E Browser Testing at `http://localhost:3000` against `http://localhost:4000/api`)

---

## 1. Executive Summary

TaskNova is an ambitious, feature-rich B2B multi-tenant team and project management platform supporting workspaces, role-based access control (RBAC), projects, teams, task boards/lists/calendars, threaded comments with reactions and optional WebCrypto E2EE, meetings with agenda/minutes/action items, invitations, and real-time notifications via Socket.IO and BullMQ.

### Overall Project Health: **Not Production-Ready (Critical Blockers Present)**

While the codebase demonstrates strong architectural intent in several areas (transactional outbox for comments, `runInTransaction` with standalone fallback, `scanStream` cache invalidation, route-level lazy loading, and solid cross-workspace isolation on core endpoints), **two severe security vulnerabilities** and **multiple reliability/operational gaps** block production deployment:

1. **Critical Authentication Bypass (`CRIT-01`)**: Password verification in `verifyUserService` (`backend/src/modules/auth/auth.service.ts:152-155`) is commented out, allowing anyone with an active user's email address to log in with any non-empty password.
2. **High-Severity Authorization Bypass (`HIGH-01`)**: `assignMemberToScopeService` (`backend/src/modules/association/association.service.ts:241-249`) allows any workspace member (including `EMPLOYEE`) to self-assign themselves as `MEMBER` to any Project or Team in the workspace, bypassing project/team visibility restrictions.
3. **Broken Cascade Deletions (`PERF-01` / `DATA-01`)**: Workspace member removal, task deletion, and project deletion query `CommentReactionModel` using non-existent fields (`comment` / `user` instead of `commentId` / `userId`), leaving orphaned reaction documents while loading unbounded comment ID arrays into memory.
4. **Silent Real-Time Failure in Separated Workers (`ARCH-01`)**: Running `npm run start:workers` (`RUN_IN_PROCESS_WORKERS=false`) silently drops all Socket.IO broadcasts from `outbox.service.ts` and `notification.socket.ts` because `workers.ts` does not initialize a Redis-backed Socket.IO emitter, and `socket.instance.ts` lacks `@socket.io/redis-adapter`.
5. **Hanging Backend Test Suite (`TEST-01`)**: `backend/npm test` hangs indefinitely on `production-readiness.test.ts` (`Express app mounts /health/live...`), preventing CI/CD completion without manual termination.
6. **Live UX & Accessibility Defects**: Dead `#` links on `/`, `/sign-in`, `/sign-up`; misleading Google OAuth copy; missing `DialogTitle` console errors across 6 dialogs/drawers; broken invalid-workspace route handling (`/workspace/000000000000000000000000`); and overlapping search icons on narrow/mobile viewports.

---

## 2. Project Architecture Overview

```mermaid
flowchart LR
  Browser["Browser (React 18 + Vite)"]
  API["Express 4 + TypeScript API\n/api/v1 & legacy /api"]
  Socket["Socket.IO 4.8 Server\nWorkspace & Chat Rooms"]
  Redis[("Redis\nCache, Rate Limit, Blacklist, BullMQ")]
  Workers["BullMQ Workers\nbackend/src/workers.ts"]
  Mongo[("MongoDB 8 (Mongoose)\nMulti-Tenant Collections")]

  Browser -->|"Axios JSON + HttpOnly Cookies (15s timeout)"| API
  Browser -->|"Authenticated WebSocket"| Socket
  API --> Redis
  API --> Mongo
  API -->|"Enqueue Jobs"| Workers
  Workers --> Redis
  Workers --> Mongo
```

### Technology Stack
- **Backend (`backend/`)**: Node.js, Express `4.21.2`, TypeScript `5.7.2`, Mongoose `8.9.2`, `ioredis` `6.0.0`, BullMQ `6.3.16`, Socket.IO `4.8.4`, Zod `3.24.1`, `jsonwebtoken` `9.0.3`, `bcrypt` `5.1.1`, Nodemailer `10.0.11`.
- **Frontend (`client/`)**: React `18.3.1`, Vite `6.0.5`, TypeScript `~5.6.2`, Tailwind CSS `3.4.17`, Radix UI primitives, TanStack React Query `5.62.11`, Redux Toolkit `2.13.0`, React Router `7.1.1`, Lexical `0.53.0`, React Hook Form + Zod, Socket.IO Client `4.8.4`.
- **Infrastructure**: Dockerfiles for `backend` and `client` (Nginx), `backend/docker-compose.yml` (MongoDB, Redis, API, Workers, Client), GitHub Actions CI (`.github/workflows/ci.yml`).

### Backend Modules (`backend/src/modules/`)
| Module | Responsibility |
|---|---|
| `auth` | Registration, login, JWT access/refresh token rotation (`RefreshSessionModel`), logout/blacklisting |
| `user` | Current user profile (`GET /user/current`) with Redis caching |
| `workspace` | Multi-tenant workspace CRUD, analytics, member listing/removal, cascade deletion |
| `member` | Workspace member role updates, details |
| `invite` | Email & secret-link workspace invitations, public details, accept/revoke |
| `project` | Project CRUD, overview, analytics, team/member scoping (`EMPLOYEE` isolation) |
| `teams` | Team CRUD, team details, project-scoped teams |
| `association` | Project/Team membership & role assignments (`OWNER`, `MANAGER`, `MEMBER`) |
| `task` | Task CRUD, workspace-scoped `TaskCounter` (`TSK-0001`), Board/List/Calendar data |
| `comment` | Threaded comments, mentions, attachments, optimistic `editVersion`, emoji reactions, outbox events |
| `comments` | Legacy/secondary directory (see Section 7) |
| `meeting` | Meetings, calendar, participants/RSVP, agenda topics, minutes, action items -> task conversion |
| `notification` | In-app notifications, unread counts, BullMQ email/push dispatch, Socket.IO events |
| `outbox` | Transactional outbox polling dispatcher (`OutboxEvent`) for comment real-time events |
| `chats` | Socket.IO server (`SocketService`), workspace presence, chat conversations |

### Frontend Pages & Routing (`client/src/page/` & `client/src/routes/`)
- **Public/Auth**: `/` (Landing), `/sign-in`, `/sign-up`, `/google-oauth-callback` (`GoogleOAuthFailure`), `/invite/workspace/:inviteCode/join` (`InviteUser`).
- **Protected Workspace Routes (`/workspace/:workspaceId/...`)**: `Dashboard`, `Projects`, `ProjectDetails`, `Tasks`, `Teams`, `TeamDetails`, `Members`, `Meetings`, `SendInvite`, `Settings` (plus feature-flagged `Chat` behind `VITE_ENABLE_CHAT === "true"`).
- **Error Pages**: `NotFound` (`*`); `Unauthorized.tsx` exists on disk but is unrouted dead code.

---

## 3. User Experience Audit (Live Browser + Static Review)

Live testing was performed via Chrome DevTools against `http://localhost:3000` at desktop (`1440x900`) and mobile (`375x812`) viewports using an isolated test account (`audit.owner.1796458325@example.com`).

### Page-by-Page Findings

1. **Landing Page (`/`)**:
   - **Pass**: Clean visual hierarchy and responsive layout.
   - **Issues**:
     - Footer links under Resources, Company (except `Customer Stories`), and Legal (`Privacy Policy`, `Terms of Service`, `Security & Compliance`, `Cookie Preferences`, `Acceptable Use`, `Documentation`, `API Reference`) all point to `#`.
     - Newsletter input triggers a browser accessibility/autofill issue (`A form field element should have an id or name attribute`).

2. **Authentication (`/sign-in`, `/sign-up`)**:
   - **Pass**: Empty form validation displays clear inline messages (`"Invalid email address"`, `"Password is required"`).
   - **Issues**:
     - Subtitle states `"Login with your Email or Google account"` / `"Signup with your Email or Google account"`, yet no Google OAuth button is rendered (`VITE_ENABLE_GOOGLE_OAUTH` is disabled and no backend Google OAuth route exists).
     - `Forgot your password?`, `Terms of Service`, and `Privacy Policy` are dead `#` links.
     - Password inputs lack `autoComplete="current-password"` / `"new-password"` and have no show/hide visibility toggle.
     - Unauthenticated visits to `/sign-in` or `/sign-up` trigger `GET /api/user/current` (`401`) and `POST /api/auth/refresh` (`401`), logging console errors on initial load.

3. **Workspace Onboarding, Dashboard & Invalid Workspace (`/workspace/:workspaceId`)**:
   - **Pass**: Creating workspaces (`Audit Workspace Alpha`, `Audit Workspace Beta`), switching workspaces via sidebar, and reloading preserved session state cleanly.
   - **Issues**:
     - Navigating to a non-existent/invalid workspace ID (`/workspace/000000000000000000000000`) while authenticated does **not** redirect or show a 404/Forbidden page; it renders a broken dashboard shell displaying `"No Workspace selected"`, `"Failed to load projects."`, `"Some dashboard data failed to load"`, and fires 8+ `404` API calls.
     - Nested `<main>` landmarks exist inside `AppLayout` + page components.

4. **Projects & Tasks (`/projects`, `/project/:projectId`, `/tasks`)**:
   - **Pass**: Board `+` quick-add, Task Detail Sheet, status transitions (`TO DO` -> `IN PROGRESS`), comments (`1 event`, `Reply`, `Add reaction`), Board/List/Calendar views, and keyword filtering all work end-to-end.
   - **Issues**:
     - **Search Icon Overlap**: On `Project Details -> Tasks` (`~780px` and `375px` mobile), the magnifying glass icon overlaps the `"S"` in `"Search tasks, codes or tags..."` due to insufficient left padding on the `<input>`.
     - **Task Metadata Fallback**: `TaskDetailSheet` displays `"C Creator"` instead of the actual creator name (`"Audit Owner"`).
     - **Residual DOM & Duplicate Close**: Lexical `listbox "Typeahead menu"` remains in the DOM after closing `TaskDetailSheet`; duplicate `"Close"` buttons exist in `TaskDetailSheet` and `Create Workspace` dialog.
     - **Empty Table Pagination**: On `/projects` and `/teams` with 0 rows, pagination reads `"Showing 1-0 of 0"` and `"Page 1 of 0"`.

5. **Teams, Members & Invites (`/teams`, `/team/:teamId`, `/members`, `/send-invite`, `/invite/...`)**:
   - **Pass**: Creating `Audit Squad Alpha`, viewing team details, copying default onboarding link, and generating a secret invite link (`Shareable Link #1`, `Pending`) succeeded.
   - **Issues**:
     - `InviteUser.tsx:96-100, 121-135` nests `<Button>` inside `<Link>` (`<a><button>...</button></a>`), breaking valid HTML & keyboard/screen-reader semantics.
     - `InviteUser.tsx:110` uses `!bg-green-500 !text-white` (~2.28:1 contrast ratio, failing WCAG AA).
     - `Active Secret Link` copy button lacks an accessible `aria-label`.

6. **Meetings & Notifications (`/meetings`, Notification Bell)**:
   - **Pass**: List/Calendar switching, scheduling `Audit Sync Meeting`, opening details drawer, RSVP buttons, and marking notifications as read (`All` / `Unread` tabs) work cleanly.
   - **Issues**:
     - `Meetings.tsx:219-244` checks `meetings.length === 0` **before** `isMeetingsError`, so API failures render `"No meetings found"` instead of `"Failed to load meetings"`.
     - `Meetings.tsx:75` calls `navigator.clipboard.writeText(...)` without `await` or `.catch()`, showing `"Link Copied"` even if clipboard access is denied.
     - `Meetings.tsx:129-160` custom tab switcher lacks `role="tablist"`, `role="tab"`, and `aria-selected`; Calendar prev/next buttons lack `aria-label`.
     - `notification-bell.tsx:109` uses `w-[360px]` which overflows 320px viewports; clear-all icon button lacks `aria-label`.

7. **Settings & Global Dialog Accessibility**:
   - **Console Errors**: Radix `DialogContent requires a DialogTitle for the component to be accessible for screen reader users` fired `[2 times]` on opening Create Workspace, Create Project, Create Task, Task Detail Sheet, Create Team, and Meeting Details drawers.
   - **Heading Hierarchy**: Workspace pages (`Projects`, `Teams`, `Meetings`, `Members`, `Settings`) render `<h2>` with no `<h1>`; `Settings.tsx` renders `<h2>Workspace settings</h2>` above two `<h1>` elements (`EditWorkspaceForm` and `DeleteWorkspaceCard`).

---

## 4. Functional Testing Report (Live E2E)

| # | Workflow / Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| 1 | Empty Sign-In form submission | Inline validation errors shown | `"Invalid email address"`, `"Password is required"` shown | **PASS** |
| 2 | Sign-Up new user (`audit.owner...@example.com`) | Account created, redirected to workspace onboarding | Redirected to `/workspace/create/new` | **PASS** |
| 3 | Sign-Out & Sign-In | Confirmation dialog -> session cleared -> sign-in redirects to workspace | Logged out cleanly; sign-in redirected to `/workspace/6b13c7a760abca952b95cc58` | **PASS** |
| 4 | Browser refresh on protected route | Session persists, dashboard renders | Session persisted and dashboard rendered | **PASS** |
| 5 | Invalid top-level route (`/nonexistent-route-xyz`) | 404 Not Found page | Rendered `404 PAGE NOT FOUND` | **PASS** |
| 6 | Authenticated invalid workspace ID (`/workspace/000000000000000000000000`) | Redirect or dedicated 404/Forbidden screen | Rendered broken dashboard with `"No Workspace selected"` and 8+ `404` API calls | **FAIL** |
| 7 | Create & switch workspaces + update Settings | Workspaces created, switched, settings persisted after reload | Both workspaces created & switched; settings persisted after reload | **PASS** |
| 8 | Create Project & Task (`TSK-0001`), status change, comment | Project & task created, status updated, comment rendered | `TSK-0001` created via `+`, moved to `IN PROGRESS`, comment rendered | **PASS** |
| 9 | Task Board / List / Calendar views & search | All 3 views render; search filters tasks | All 3 views worked; `?keyword=nonexistent` filtered to 0 tasks | **PASS** |
| 10 | Create Team, view Members, generate Secret Invite Link | Team created, members listed, secret link generated in audit table | `Audit Squad Alpha` created; `Shareable Link #1` added to table | **PASS** |
| 11 | Schedule Meeting & Notification Bell read/unread | Meeting created & visible; notification marked as read | `Audit Sync Meeting` created; notification moved from Unread to read | **PASS** |
| 12 | Auth & Landing static links (`Forgot password`, `Terms`, `Privacy`, footer) | Valid destination pages or disabled state | All point to `#` (no-op) | **FAIL** |

---

## 5. Security Audit Report

### Critical
- **`CRIT-01` — Password Verification Commented Out in Login**
  - **Location**: `backend/src/modules/auth/auth.service.ts:152-155` (`verifyUserService`)
  - **Evidence**:
    ```ts
    const isMatch = await user.comparePassword(password);
    // if (!isMatch) {
    //   throw new UnauthorizedException("Invalid email or password");
    // }
    ```
  - **Impact**: Complete authentication bypass on `POST /api/auth/login` and `POST /api/v1/auth/login`. Any attacker knowing a user's email can authenticate with any non-empty password.
  - **Fix**: Uncomment lines 153–155 immediately and add a regression test asserting `401 Unauthorized` on wrong password.

### High
- **`HIGH-01` — Self-Assignment Authorization Bypass in Associations**
  - **Location**: `backend/src/modules/association/association.service.ts:241-249` (`assignMemberToScopeService`)
  - **Evidence**: When `isSelf` is true and `role` is `MEMBER` (the Zod default in `association.validation.ts:34`), `verifyScopePermission(..., "MANAGE")` is skipped.
  - **Impact**: Any `EMPLOYEE` in a workspace can call `POST /api/associations/assign` with their own `userId`/`memberId` and any `projectId`/`teamId` in that workspace to grant themselves access, bypassing `EMPLOYEE` project/team isolation.
  - **Fix**: Remove the `isSelf` bypass and always enforce `verifyScopePermission(currentUserId, workspaceId, scopeType, scopeId, "MANAGE")`.

### Medium
- **`MED-01` — Intra-Workspace Project Visibility Bypass in Comments**: `backend/src/modules/comment/comment.service.ts` (`createCommentService:127-138`, `getTaskCommentsService:403-410`, `getCommentRepliesService:497-509`, `addCommentReactionService:750-760`, `removeCommentReactionService:841-850`) checks workspace membership and `TASK_READ`, but never calls `assertProjectReadAccess`. An `EMPLOYEE` with a `taskId`/`commentId` from an unassigned project in the same workspace can read/post comments and reactions.
- **`MED-02` — Unvalidated `req.query` Filters in `task` and `teams`**: `task.controller.ts:81-97` (`task.service.ts:700-723`) and `teams.controller.ts:129-139` (`teams.service.ts:184-190`) cast `req.query` values as `string` without Zod validation, allowing operator objects (e.g., `?status[$ne]=DONE`) to trigger `TypeError` (500) on `.split(",")` or pass into Mongoose queries.
- **`MED-03` — `SameSite=None` Cookies + Token Exposure in JSON Body**: `backend/src/common/utils/jwt.ts:74-88` sets `sameSite: "none"` in production, and `auth.controller.ts:37-38, 57-58, 83-84` returns `accessToken`/`refreshToken` in JSON bodies despite cookie-based web auth.
- **`MED-04` — Nginx `location /assets/` Drops Security Headers & Runs as Root**: `client/nginx.conf:11-19` defines `add_header Cache-Control` inside `location /assets/`, which in Nginx overrides and drops all `server`-level `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` headers. `client/Dockerfile` also runs Nginx as `root` and lacks `CSP`/`HSTS`.
- **`MED-05` — Hardcoded >32-Char Secret Fallbacks in `docker-compose.yml`**: `backend/docker-compose.yml:52-54, 114` provides fallback secrets (`dev_only_replace_with_32_plus_char_*`) that satisfy `buildAppConfig()`'s 32-char production length check if env vars are omitted.

### Low / Informational & Verified Controls
- **`LOW-01`**: `association.validation.ts`, `member.controller.ts:32-33`, and `project.controller.ts:315` accept string IDs without `isValidObjectId` validation.
- **`INFO-01`**: `isAuthenticated.middleware.ts:26-36` and `socket.middleware.ts:34-44` fail open on Redis blacklist lookup errors.
- **Verified Clean**: Cross-workspace tenant isolation across `workspace`, `member`, `invite`, `project`, `task`, `teams`, `meeting`, `notification`, `user`, and `chats` (Socket.IO); no `dangerouslySetInnerHTML`/`eval` sinks in `client/src`; production `errorHandler` redacts internal 500 messages.

---

## 6. API & Performance Audit

### Backend API & Real-Time Findings
1. **Blocking Redis `KEYS` Command (`PERF-02`)**: `backend/src/modules/notification/notification.service.ts:131-135` (`resetUnreadCount`) calls `redis.keys('user:${userId}:notifications:unread:*')`, blocking Redis's single-threaded event loop. Should use `deleteCachePattern()` (`scanStream` + `pipeline`) from `redis.service.ts:95`.
2. **N+1 Query Loops (`PERF-03`)**:
   - `TeamService.createTeam` (`teams.service.ts:64-160`) loops over `members` executing sequential `resolveMember()`, `AssociationModel.findOne()`, and an identical `this.model.find({ workspaceId, projectId })` on every iteration, then loops again to upsert associations.
   - `createProjectService` (`project.service.ts:150-182, 266-303`) executes sequential `resolveMember()` + `AssociationModel.findOneAndUpdate()` per member.
   - `association.service.ts:114, 150, 236, 253, 299` re-fetches the same `ProjectModel`/`TeamModel` document twice in `verifyScopePermission` and `assignMemberToScopeService`.
3. **Over-Fetching & Multi-Query Analytics (`PERF-04`)**:
   - `getAllMeetingsService` (`meeting.service.ts:622-645`) fetches **all** `MeetingParticipantModel` rows (populated with user profiles) for 20 meetings only to `.slice(0, 5)` in JS.
   - `getWorkspaceByIdService` (`workspace.service.ts:99-118`) loads all workspace members with populated `Role` permission arrays on every workspace load without `.lean()`.
   - `getWorkspaceAnalyticsService` (`workspace.service.ts:169-182`) runs 3 `countDocuments()` queries instead of 1 `$facet` aggregation; `getMeetingStatsService` (`meeting.service.ts:695-733`) runs 4 `countDocuments()` queries.
   - Missing `.lean()` on read-only queries in `workspace.service.ts:88, 129`, `project.service.ts:782, 797`, `task.service.ts:745, 779`, `notification.service.ts:347`.
4. **Unpipelined Socket Presence & Stale Cache (`PERF-05`)**:
   - `socketService.ts:171-179, 317-325` issues sequential `sadd`/`expire`/`srem` per workspace on every socket connect/disconnect instead of a single `redis.pipeline()`.
   - `updateWorkspaceByIdService` (`workspace.service.ts:353-375`) does not invalidate `REDIS_KEYS.USER_PROFILE(userId)` or `REDIS_KEYS.WORKSPACE_ANALYTICS(workspaceId)`.
5. **Outbox Dispatcher Serial Bottleneck & Stuck State (`PERF-06`)**: `outbox.service.ts:53-131` processes 25 events serially (50+ DB round-trips/tick) and has no recovery timeout for events stuck in `OutboxStatus.PROCESSING` if a worker crashes mid-dispatch.

### Frontend Performance & Bundle Findings
1. **Duplicate Notification Requests & Refetch Storm (`PERF-07`)**: Both `SocketProvider` (`socket-provider.tsx:70-74`) and `NotificationBell` (`notification-bell.tsx:41-52`) emit `notification:get_unread` alongside the REST `useGetUnreadNotificationCountQuery`, and `SocketProvider` (`lines 101-141`) calls `invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all })` on `notification:unread_count`, triggering redundant REST refetches on every connect/workspace switch.
2. **Auth/Workspace Initialization Waterfall & `JSON.stringify` Sync (`PERF-08`)**: `ProtectedRoute` blocks `<Outlet />` until `useAuth()` resolves, serializing `/user/current` -> `/workspace/:id` + `/association/my-associations` + Socket connect -> page queries. `authSlice.ts:251-258` runs `JSON.stringify(workspace.members)` twice on every sync.
3. **Vite Build Chunk Warnings (`PERF-09`)**: `npm run build` (`vite build`) emits two circular chunk warnings (`vendor-misc -> vendor-react -> vendor-misc`, `vendor-misc -> vendor-radix -> vendor-misc`) and an oversized `vendor-misc` bundle (`649.73 kB` minified / `159.04 kB` gzip), exceeding Vite's 500 kB chunk limit.

---

## 7. Architecture & Code Quality

1. **Separated Workers Drop Real-Time Events (`ARCH-01`)**: `backend/src/workers.ts:24-35` never initializes Socket.IO or `@socket.io/redis-emitter`, and `socket.instance.ts:22-43` lacks `@socket.io/redis-adapter`. With `RUN_IN_PROCESS_WORKERS=false`, `outbox.service.ts` and `notification.socket.ts` catch `"Socket.io not initialized"` and silently drop live events.
2. **Triple-Layered Client State (`ARCH-02`)**: `AuthProvider` (`auth-provider.tsx:39-167`), `authSlice.ts` (duplicate thunks + `syncAuthData`), and `useAuthRedux` (`use-auth-redux.ts`) mirror React Query server state into Redux and Context. Permission calculation (`use-permissions.ts` vs `authSlice.ts:53-81`) is also duplicated verbatim.
3. **Backend Route Proliferation (`ARCH-03`)**: `backend/src/index.ts:145-178` mounts every module under both singular and plural names AND under both `/api` and `/api/v1` (up to 4×), while `comment.routes.ts` and `task.routes.ts` also duplicate singular/plural paths internally (e.g., 8 `POST` reaction routes in `comment.routes.ts`).
4. **Separation-of-Concerns & Coupling (`ARCH-04`)**:
   - `teams.controller.ts:175-181, 216-222, 257-263` and `workspace.controller.ts:64, 84-85, 104-105` perform direct Mongoose queries and `roleGuard` checks in controllers instead of services.
   - `workspace.service.ts:3-26` imports 18 Mongoose models across 9 modules for cascade deletion.
5. **Inconsistent Logging, Errors & Naming (`ARCH-05`)**:
   - 10+ backend services/workers use raw `console.log`/`console.error` instead of `common/utils/logger.ts`.
   - `teams.service.ts` throws raw `AppError` instead of `BadRequestException`/`NotFoundException`, and omits `teams.validation.ts` and `index.ts`.
   - Routers mix `*.router.ts` (`invite`, `notification`, `teams`) with `*.routes.ts`; both `modules/comment` and `modules/comments` exist.
6. **Dead Code & Type Safety (`ARCH-06`)**:
   - `client/src/page/errors/Unauthorized.tsx` is unused; `emoji-picker/index.tsx:16` has `console.log(emoji, "emoji")`; `teams-table.tsx` lives under `workspace/task/table/`; `getSafeReturnUrl` is duplicated in `Sign-in.tsx` and `Sign-up.tsx`.
   - `Express.User._id: any` (`backend/src/@types/index.d.ts:12`), `isAuthenticated.middleware.ts:42,71`, `api-error.ts:16,26`, `auth-provider.tsx:21,28`, and `MeetingDetailsDrawer.tsx` rely on `any` casts.

---

## 8. Database Audit

1. **Broken Cascade Cleanup on `CommentReactionModel` (`DATA-01`)**:
   - `removeWorkspaceMemberService` (`workspace.service.ts:297-310`), `deleteTaskService` (`task.service.ts:837-842`), and `deleteProjectService` (`project.service.ts:734-745`) load all comment `_id`s into memory and call `CommentReactionModel.deleteMany({ comment: { $in: ... } })` / `{ user: ... }`. `CommentReactionModel` (`comment-reaction.model.ts:15-38`) uses `commentId`, `taskId`, `workspaceId`, and `userId` — **not** `comment` or `user` — so reactions are never deleted.
2. **Missing Transaction in `createWorkspaceService` (`DATA-02`)**: `workspace.service.ts:52-70` creates `WorkspaceModel`, `MemberModel`, and updates `UserModel.currentWorkspace` without `runInTransaction`, risking an ownerless workspace if a later write fails.
3. **Redundant & Low-Cardinality Indexes (`DATA-03`)**:
   - `comment.model.ts` (12+ indexes), `comment-reaction.model.ts`, `project.model.ts`, `teams.model.ts`, `invite.model.ts`, `refresh-session.model.ts`, `notification.model.ts`, `outbox.model.ts`, and all 6 `meeting*.model.ts` files declare `index: true` on fields that are already leftmost prefixes of compound indexes (or `unique: true`), plus low-cardinality booleans (`isDeleted`, `isRead`, `status`).
4. **Unbounded `OutboxEvent` Growth (`DATA-04`)**: `outbox.model.ts:85-97` has no TTL index on `publishedAt`, causing unbounded collection growth.
5. **Slug Hook Overhead & Collision Risk (`DATA-05`)**: `WorkspaceSchema.pre("validate")` (`workspace.model.ts:93-126`) issues an extra `Workspace.exists()` round-trip on save; `TeamSchema.pre("save")` (`teams.model.ts:71-81`) does not disambiguate slug collisions against `{ workspaceId: 1, slug: 1 }`.

---

## 9. Testing Coverage & Reliability

### Executed Checks & Exact Results

| Target | Command | Result | Details |
|---|---|---|---|
| **Backend Build** | `npm run build` (`tsc`) | **PASS** (exit 0) | Compiled cleanly with 0 TypeScript errors |
| **Backend Tests (Full)** | `npm test` (`node --test --test-force-exit dist/__tests__/*.test.js`) | **HANG / FAIL** | Hangs in sandbox (`ETIMEDOUT 127.0.0.1:6379`) AND hangs indefinitely with live Redis after printing `Redis connected` in `production-readiness.test.ts` |
| **Backend Tests (Isolated)** | `node --test --test-force-exit dist/__tests__/comment-architecture.test.js` | **PASS** (exit 0) | 17 tests, 8 suites, 17 passed, 0 failed |
| **Backend Tests (Isolated)** | `node --test --test-force-exit dist/__tests__/security-hardening.test.js` | **PASS** (exit 0) | 5 tests, 1 suite, 5 passed, 0 failed |
| **Client Lint** | `npm run lint` (`eslint .`) | **PASS** (exit 0) | 0 errors, 9 `react-refresh/only-export-components` warnings |
| **Client Build** | `npm run build` (`tsc -b && vite build`) | **PASS** (exit 0) | Built 2,979 modules; 2 circular chunk warnings + `vendor-misc` 649.73 kB (>500 kB warning) |
| **Client Tests** | `npm test` (`vitest run`) | **PASS** (exit 0) | 3 test files, 13 tests passed, 0 failed |

### Coverage Gaps
- **Zero automated integration tests** against MongoDB/Redis for `auth` (login password check was commented out undetected!), `workspace`, `project`, `task`, `teams`, `association`, `invite`, `meeting`, or `notification` controllers/services.
- **No E2E Playwright/Cypress suite** for critical multi-tenant user journeys.
- **`production-readiness.test.ts` coupling**: Imports the full Express `app` (`../index`), triggering live Redis/BullMQ connections during unit tests and hanging on `invokeExpressApp`.

---

## 10. Prioritized Issue Tracker

| Issue ID | Category | Severity | Title | Location | Evidence | Reproduction | Impact | Recommended Fix | Priority |
|---|---|---|---|---|---|---|---|---|---|
| `CRIT-01` | Security | **Critical** | Password verification commented out in login | `backend/src/modules/auth/auth.service.ts:152-155` | `if (!isMatch)` throw block is commented out in `verifyUserService` | `POST /api/v1/auth/login` with valid email & any non-empty password | Complete auth bypass for any active account | Uncomment lines 153–155; add 401 regression test | **P0** |
| `HIGH-01` | Security | **High** | Self-assignment authz bypass in associations | `backend/src/modules/association/association.service.ts:241-249` | `isSelf && role === MEMBER` skips `verifyScopePermission(..., "MANAGE")` | `EMPLOYEE` calls `POST /api/associations/assign` with own ID & any `projectId`/`teamId` | Bypasses `EMPLOYEE` project/team visibility isolation | Remove `isSelf` bypass; always require `MANAGE` permission | **P1** |
| `DATA-01` | Database / Perf | **High** | Broken cascade cleanup & unbounded ID fetch for `CommentReactionModel` | `workspace.service.ts:297-310`, `task.service.ts:837-842`, `project.service.ts:734-745` | Queries `CommentModel.find()` then `CommentReactionModel.deleteMany({ comment: ... })` (wrong field names) | Delete a task, project, or remove a workspace member with comment reactions | Orphaned `CommentReaction` docs remain; OOM risk on large tasks/workspaces | Delete directly via `{ taskId }`, `{ workspaceId, userId }`, or `{ workspaceId, taskId: { $in } }` | **P1** |
| `ARCH-01` | Architecture / Realtime | **High** | Separated BullMQ workers silently drop Socket.IO events | `backend/src/workers.ts:24-35`, `socket.instance.ts:22-43` | `workers.ts` never initializes Socket.IO; `getIO()` throws and is swallowed; no Redis adapter | Run `RUN_IN_PROCESS_WORKERS=false` + `npm run start:workers` | Real-time comments and notifications silently fail | Add `@socket.io/redis-adapter` and `@socket.io/redis-emitter` for worker broadcasts | **P1** |
| `TEST-01` | Testing / CI | **High** | `backend/npm test` hangs indefinitely on `production-readiness.test.ts` | `backend/src/__tests__/production-readiness.test.ts:341-427` | `node --test` hangs after `Redis connected` on `invokeExpressApp` | Run `cd backend && npm test` | Blocks automated CI/local test runs | Isolate Express app tests from live BullMQ/Redis singletons; close handles cleanly | **P1** |
| `PERF-02` | Performance / Redis | **High** | Blocking `redis.keys()` call in `NotificationService` | `backend/src/modules/notification/notification.service.ts:131-135` | `await redis.keys('user:${userId}:notifications:unread:*')` | Mark notifications read in production with large Redis keyspace | Blocks single-threaded Redis event loop | Replace with `deleteCachePattern()` (`scanStream` + `pipeline`) | **P2** |
| `MED-01` | Security | **Medium** | Intra-workspace project visibility bypass in comments | `backend/src/modules/comment/comment.service.ts:127-138, 403-410, 497-509, 750-760, 841-850` | Missing `assertProjectReadAccess` check | `EMPLOYEE` fetches/posts comments using `taskId` from unassigned project | Unauthorized read/write on restricted project comments | Call `assertProjectReadAccess` in comment & reaction services | **P2** |
| `MED-02` | Security | **Medium** | Unvalidated `req.query` filters in `task` & `teams` | `task.controller.ts:81-97`, `teams.controller.ts:129-139` | `req.query.* as string` passed to `.split(",")` and Mongoose | Send `?status[$ne]=DONE` to `GET /api/tasks/workspaces/:id` | Unhandled 500 `TypeError` or unvalidated Mongoose filter object | Parse `req.query` with strict Zod schemas | **P2** |
| `MED-03` | Security | **Medium** | `SameSite=None` cookies & tokens in JSON response body | `backend/src/common/utils/jwt.ts:74-88`, `auth.controller.ts:37-84` | `sameSite: isProduction ? "none" : "lax"`; JSON returns `accessToken`/`refreshToken` | Inspect login/refresh response in production | Increases CSRF surface and exposes tokens to response body | Use `sameSite: "lax"` (or CSRF token); omit tokens from web JSON body | **P2** |
| `MED-04` | Security / Infra | **Medium** | Nginx `/assets/` drops security headers; root container | `client/nginx.conf:11-19`, `client/Dockerfile:19-24` | `add_header Cache-Control` in `location /assets/` overrides `server` headers | Fetch `/assets/*.js` and inspect HTTP response headers | Missing `X-Frame-Options`, `X-Content-Type-Options`, `CSP`, `HSTS` | Repeat security headers in `location /assets/`, add CSP, use unprivileged Nginx | **P2** |
| `MED-05` | Security / Infra | **Medium** | Hardcoded >32-char fallback secrets in `docker-compose.yml` | `backend/docker-compose.yml:52-54, 114` | `dev_only_replace_with_32_plus_char_*` passes `buildAppConfig()` length check | Deploy with `docker-compose.yml` without overriding env vars | Predictable JWT/session signing keys in production | Use `${VAR:?error}` required-var syntax in `docker-compose.yml` | **P2** |
| `UX-01` | UI/UX | **Medium** | Invalid authenticated workspace renders broken dashboard | `client/src/page/workspace/Dashboard.tsx`, `protected.route.tsx` | Navigating to `/workspace/000000000000000000000000` fires 8+ `404`s | Visit `/workspace/000000000000000000000000` while signed in | Confusing `"No Workspace selected"` + error banners | Detect 404/403 workspace query error and render dedicated error/redirect view | **P2** |
| `UX-02` | UI/UX | **Medium** | Meetings error state masked by empty check & silent clipboard fail | `client/src/page/workspace/Meetings.tsx:75, 219-244` | `meetings.length === 0` checked before `isMeetingsError`; unawaited `writeText` | Fail `/meetings` API or deny clipboard permission | Shows `"No meetings found"` on API error; false `"Link Copied"` toast | Check `isMeetingsError` before empty check; await `writeText` with `try/catch` | **P2** |
| `UX-03` | UI/UX / a11y | **Medium** | Missing `DialogTitle` console errors across 6 modals/drawers | `CreateWorkspace`, `CreateProject`, `CreateTask`, `TaskDetailSheet`, `CreateTeam`, `MeetingDetailsDrawer` | Console error: `DialogContent requires a DialogTitle` `[2 times]` | Open any of the 6 dialogs/drawers | Screen reader failures and noisy console errors | Add `<DialogTitle>` (with `sr-only` if visually hidden) to all `DialogContent`/`SheetContent` | **P2** |
| `PERF-03` | Performance / DB | **Medium** | N+1 queries in `TeamService.createTeam`, `createProjectService`, `association.service.ts` | `teams.service.ts:64-160`, `project.service.ts:150-303`, `association.service.ts:114-299` | Sequential `resolveMember()` + `findOne()` / `findOneAndUpdate()` inside loops | Create a team/project with 20+ members | Linearly scaling DB latency per member | Batch-resolve with `$in` queries and use `AssociationModel.bulkWrite()` | **P3** |
| `PERF-04` | Performance / API | **Medium** | Over-fetching in `getAllMeetingsService`, `getWorkspaceByIdService` & missing `.lean()` | `meeting.service.ts:622-645`, `workspace.service.ts:99-118` | Loads all meeting participants to `.slice(0, 5)`; loads full `Role` permissions per member | Load `/meetings` or switch workspaces | High memory/payload size on large workspaces | Use `$group` + `$slice` in aggregation; slim `/workspace/:id`; add `.lean()` | **P3** |
| `PERF-06` | Performance / Reliability | **Medium** | Outbox dispatcher serial loop & no stale `PROCESSING` recovery | `backend/src/modules/outbox/outbox.service.ts:53-131` | 50+ sequential DB ops per batch; crashed `PROCESSING` events never retried | Process crashes mid-outbox dispatch | Outbox events permanently stuck; slow throughput | Add `lockedUntil` reclamation and bounded-concurrency `Promise.allSettled` | **P3** |
| `PERF-07` | Performance / Client | **Medium** | Duplicate notification requests & socket-triggered refetch storm | `socket-provider.tsx:70-141`, `notification-bell.tsx:41-52` | Both emit `notification:get_unread`; `onUnreadCount` invalidates all notification queries | Load any workspace page or switch workspaces | 2–3 redundant API/socket calls per navigation | Use `queryClient.setQueryData` on `notification:unread_count`; emit once | **P3** |
| `PERF-09` | Performance / Build | **Medium** | Vite circular vendor chunks & 649.73 kB `vendor-misc` bundle | `client/vite.config.ts` | `vite build` warns on circular chunks and >500 kB `vendor-misc` | Run `cd client && npm run build` | Suboptimal caching and larger initial JS download | Refine `manualChunks` to break circular `vendor-misc <-> vendor-react/radix` edges | **P3** |
| `DATA-02` | Database | **Medium** | `createWorkspaceService` lacks transaction wrapping | `backend/src/modules/workspace/workspace.service.ts:52-70` | 3 separate writes (`Workspace`, `Member`, `User`) without `runInTransaction` | Simulate DB failure after `Workspace.create()` | Orphaned workspace with no owner `Member` | Wrap in `runInTransaction()` | **P3** |
| `DATA-03` | Database | **Medium** | Redundant leftmost-prefix & low-cardinality indexes | `comment.model.ts`, `meeting*.model.ts`, `notification.model.ts`, etc. | `index: true` on fields already leading compound indexes or booleans | Inspect Mongoose schema definitions | Extra write amplification & RAM usage | Remove redundant `index: true` and boolean indexes | **P3** |
| `DATA-04` | Database | **Medium** | Unbounded `OutboxEvent` collection growth (no TTL) | `backend/src/modules/outbox/outbox.model.ts:85-97` | `publishedAt` has no `expireAfterSeconds` index | Publish comments/reactions over time | Unbounded storage & index bloat | Add partial TTL index on `publishedAt` for `PUBLISHED` events | **P3** |
| `ARCH-02` | Architecture | **Medium** | Triple-layered auth/workspace state & duplicated permissions | `auth-provider.tsx`, `authSlice.ts`, `use-auth-redux.ts`, `use-permissions.ts` | React Query mirrored to Redux via `JSON.stringify` + Context; duplicate `calculateWorkspacePermissions` | Inspect `AuthProvider` and `authSlice.ts` | Extra re-renders, main-thread `JSON.stringify`, drift risk | Use React Query + single shared permission helper as source of truth | **P3** |
| `ARCH-03` | Architecture | **Medium** | Route proliferation (up to 4× route mounts) | `backend/src/index.ts:145-178`, `comment.routes.ts`, `task.routes.ts` | Singular+plural modules mounted on `/api` and `/api/v1` + 8 reaction routes | Inspect Express router stack | Bloated routing table and ambiguous API contract | Standardize on `/api/v1` plural routes; deprecate aliases | **P3** |
| `UX-04` | UI/UX | **Medium** | Dead `#` links & misleading Google OAuth copy | `landingPages`, `Sign-in.tsx`, `Sign-up.tsx` | Links point to `#`; copy mentions Google login with no button | Click `Forgot password?`, `Terms`, `Privacy`, or footer links | Broken user expectations and dead navigation | Remove/wire Google copy; implement or remove `#` links | **P3** |
| `UX-05` | UI/UX / Mobile | **Medium** | Search icon overlaps input text in Project Tasks | `ProjectDetails` -> `TaskView` search input (`~780px` & `375px`) | Magnifying glass icon overlaps `"S"` in placeholder | Open Project Tasks on tablet/mobile width | Degraded readability and input polish | Add `pl-9` to the search `<Input>` | **P3** |
| `UX-06` | UI/UX | **Low** | Task metadata `"C Creator"` fallback, `"Showing 1-0 of 0"`, residual Typeahead DOM | `TaskDetailSheet`, `Projects`/`Teams` table pagination | Hardcoded/fallback `"C Creator"`; `"1-0 of 0"` on empty tables | Open Task Detail Sheet or empty Projects/Teams page | Minor polish and DOM hygiene issues | Bind actual creator name; guard `totalCount === 0` in pagination; unmount typeahead on close | **P4** |
| `UX-07` | UI/UX / a11y | **Low** | Heading inversions, nested `<Link><Button>`, low contrast badge, missing `aria-label` | `InviteUser.tsx:96-135`, `Settings.tsx:15`, `Meetings.tsx:129-160`, `notification-bell.tsx:109,144` | `<a><button>` nesting; `!bg-green-500 !text-white` (2.28:1); `h2` before `h1` | Run a11y audit / inspect DOM on Settings, Invite, Meetings | WCAG AA contrast and screen-reader navigation failures | Use `<Button asChild>`, darken green badge, fix `h1`->`h2`, add `aria-label`s | **P4** |
| `ARCH-05` | Maintainability | **Low** | Raw `console.*` logging, inconsistent `*.router.ts`/`*.routes.ts`, dead `Unauthorized.tsx` | `teams.service.ts`, `meeting.*`, `notification.*`, `client/src/page/errors/Unauthorized.tsx` | 10+ files bypass `logger.ts`; unused `Unauthorized.tsx` & `console.log` in `emoji-picker` | Grep `console.` and `Unauthorized` | Inconsistent observability and minor dead code | Route logs through `logger.ts`; remove dead files/logs | **P4** |

---

## 11. Recommended Improvement Roadmap

### Immediate Fixes (Pre-Deployment Blockers)
1. **Restore password verification** in `verifyUserService` (`auth.service.ts:152-155`) and add a `401` automated test.
2. **Remove `isSelf` bypass** in `assignMemberToScopeService` (`association.service.ts:241-249`).
3. **Fix `CommentReactionModel` cascade deletions** in `workspace.service.ts`, `task.service.ts`, and `project.service.ts` to use `commentId`/`taskId`/`workspaceId`/`userId`.
4. **Fix `production-readiness.test.ts` hang** so `backend/npm test` exits deterministically in CI.

### Short-Term Improvements (1–2 Sprints)
1. Add `assertProjectReadAccess` to `comment.service.ts` endpoints (`MED-01`) and Zod query validation to `task`/`teams` controllers (`MED-02`).
2. Replace `redis.keys()` in `notification.service.ts` with `deleteCachePattern()`.
3. Wire `@socket.io/redis-adapter` + `@socket.io/redis-emitter` so `workers.ts` broadcasts real-time events (`ARCH-01`).
4. Fix Nginx `location /assets/` security headers, `docker-compose.yml` required secret vars, and `SameSite` cookie policy (`MED-03`, `MED-04`, `MED-05`).
5. Fix high-visibility UX bugs: invalid workspace 404 screen (`UX-01`), `DialogTitle` console errors (`UX-03`), `Meetings.tsx` error-before-empty check & clipboard `try/catch` (`UX-02`), search input left padding (`UX-05`), and dead `#` links / OAuth copy (`UX-04`).

### Medium-Term Improvements (1–2 Months)
1. Batch N+1 queries in `teams.service.ts`, `project.service.ts`, and `association.service.ts`; optimize `getAllMeetingsService` participant aggregation and `getWorkspaceByIdService` payload; wrap `createWorkspaceService` in `runInTransaction()`.
2. Remove redundant Mongoose single-field/boolean indexes and add a TTL index to `OutboxEvent`.
3. Eliminate `authSlice.ts` / `useAuthRedux` duplication in favor of React Query + a single shared permission helper; fix `NotificationBell`/`SocketProvider` duplicate requests.
4. Fix Vite `manualChunks` circular chunk warnings and reduce `vendor-misc` bundle size.

### Long-Term Improvements (Strategic)
1. Consolidate backend API routes onto canonical `/api/v1` plural endpoints and move controller-level DB/RBAC logic into services.
2. Expand integration test coverage (MongoDB + Redis testcontainers or in-memory runners) across all 14 backend modules and add Playwright E2E tests for core multi-tenant flows.
3. Unify structured logging (`logger.ts`) and OpenTelemetry/correlation tracing across API and BullMQ worker processes.

---

## 12. Final Production Readiness Assessment

| Dimension | Rating | Reasoning |
|---|---|---|
| **Functional Correctness** | **Partial** | Core workspace, project, task, team, invite, meeting, and notification E2E flows work live, but invalid workspace URLs render a broken dashboard, cascade reaction deletions use wrong field names, and `Meetings` masks API errors. |
| **UI/UX Quality** | **Moderate** | Clean modern aesthetic and responsive wrapping, undermined by 6 missing `DialogTitle` errors, dead `#` links, misleading Google OAuth copy, overlapping search icon on mobile, and `"1-0 of 0"` pagination. |
| **Security** | **Critical Fail** | Commented-out password verification (`CRIT-01`) and self-assignment scope bypass (`HIGH-01`) are immediate blockers, alongside comment visibility bypass (`MED-01`), unvalidated query filters (`MED-02`), and Nginx/Docker hardening gaps. |
| **API Efficiency** | **Moderate** | Good use of Redis caching and debouncing, but hurt by N+1 member loops, participant over-fetching, duplicate notification socket/REST refetches, and auth/workspace load waterfalls. |
| **Database Efficiency** | **Moderate** | Compound indexes and `runInTransaction` exist, but redundant indexes cause write amplification, `OutboxEvent` lacks a TTL index, `createWorkspaceService` lacks a transaction, and reaction cascades are broken. |
| **Performance** | **Moderate** | Lazy-loaded routes and clean React Query `staleTime` are good; `redis.keys()` poses an event-loop block risk, and `vendor-misc` (`649.73 kB`) has circular chunk warnings. |
| **Scalability** | **Not Ready** | Separated BullMQ workers silently drop Socket.IO events without `@socket.io/redis-adapter`/`redis-emitter`, and serial outbox dispatching lacks crash recovery. |
| **Maintainability** | **Moderate** | Modular folder layout and TypeScript strict mode are positives, offset by triple-layered client auth state, 4× route mounting, `any` casts, and raw `console.*` calls. |
| **Test Coverage** | **Insufficient** | Client Vitest (13/13) and 2 backend suites (22/22) pass, but `backend/npm test` hangs on `production-readiness.test.ts` and there are no integration tests for auth/workspace/task/association services. |
| **Operational Reliability** | **Not Ready** | Health probes and graceful shutdown are implemented, but hanging test runner, `docker-compose.yml` default secrets, Nginx root/header drop, and stuck `PROCESSING` outbox events require remediation before production. |
