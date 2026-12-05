# TaskNova — Complete Codebase Duplication, Redundancy & Optimization Audit

**Audit Date:** 2026-12-05  
**Repository:** `c:\Users\ranaj\Downloads\TaskNova\TaskNova` (branch: `dev`)  
**Scope:** Full-stack audit of `backend/src`, `client/src`, `package.json` dependencies, Mongoose schemas, Express routes, controllers, services, TanStack Query keys/hooks, Redux store, and UI components.  
**Mode:** Read-only audit (no source files modified; awaiting user approval before any refactoring).

---

## 1. Executive Summary

TaskNova is a functional, modular full-stack application, but iterative feature development and backward-compatibility shims have introduced **significant API surface bloat, duplicated business/permission logic, unused global state, dead legacy components, and redundant schema fields/indexes**:

- **API Surface Proliferation:** Every backend module is mounted up to **4×** in `backend/src/index.ts` (`/api` + `/api/v1` × plural + singular), and individual routers add internal path/method aliases—creating up to **32 reachable URLs** for a single operation (`toggleReactionController`), plus overlapping cross-module endpoints (`member` vs `workspace`, `invite` vs `member`, `project`/`teams` vs `association`).
- **Unused Global State & Dead Code:** `client/src/redux/features/auth/authSlice.ts` + `use-auth-redux.ts` + `redux/store.ts` has **zero external consumers**, yet `AuthProvider` runs a `useEffect` on every query update to mirror `user`, `workspace`, and `associations` into Redux. Nine legacy components (`edit-task-form.tsx` 946 lines, `create-workspace-form.tsx`, old dashboard widgets, `Unauthorized.tsx`), 1 empty module (`backend/src/modules/comments/`), and 4 unused npm packages (`socket.io-client` in backend; `zustand`, `immer` in client; stale `@types/mongoose` v5 & `@types/dotenv`) remain in the codebase.
- **Query Key & Cache Invalidation Duplication:** `projectKeys`, `taskKeys`, and `teamKeys` define dead `lists()`/`details()` prefixes that don't match actual query keys (`"allprojects"`, `"all-tasks"`, `"all-teams"`), and 9+ UI components duplicate `invalidateQueries` calls already performed by feature mutation hooks.
- **Permission & DB Redundancy:** `EMPLOYEE` project/team visibility checks are implemented 5 different ways across `project`, `task`, `teams`, and `meeting` services (with subtle rule drift); `Workspace.owner`/`ownerId`, `Project.team`/`teams`, `Comment.reactions`/`CommentReactionModel`, and `Comment.replyCount`/`totalReplyCount` maintain dual-write fields; and 20+ single-field `index: true` declarations are redundant with existing compound indexes.

---

## 2. Duplicate API Endpoints

### `DUP-API-01` — Global 4× Route Mounting (`/api` vs `/api/v1` × Plural vs Singular)
- **Severity:** **High**
- **Affected Files:** `backend/src/index.ts` (L145–178), `backend/src/config/app.config.ts` (L16, L51)
- **Existing Implementation:** `mountApiRoutes(prefix)` mounts 11 modules twice each (plural `/users`, `/workspaces`, `/members`, `/projects`, `/tasks`, `/comments`, `/invites`, `/associations`, `/teams`, `/notifications`, `/meetings` at L149–159, plus singular `/user`, `/workspace`, etc. at L162–172), and `index.ts` mounts both `BASE_PATH` (`/api`) and `/api/v1` (L175–178).
- **Why It Is Problematic:** Quadruples the Express router table, fragments URL-based telemetry/OpenAPI specs, and obscures which prefix is canonical.
- **Recommended Solution:** Standardize on `/api/v1/<plural>` as canonical. Migrate frontend `client/src/features/*/api/*` calls to `/api/v1/<plural>` (or keep a thin `/api` -> `/api/v1` alias with `Deprecation` response headers during transition).
- **Expected Benefits:** 75% reduction in mounted route entries; clear OpenAPI contract.
- **Risk of Modification:** **High** if removed before updating all frontend API paths (frontend currently mixes singular `/workspace`, `/project`, `/task`, `/member`, `/association`, `/invite`).

### `DUP-API-02` — Proliferated Internal Route Aliases Within Routers
- **Severity:** **Medium**
- **Affected Files:**
  - `backend/src/modules/comment/comment.routes.ts` (L17–131): 8 `POST` routes for `toggleReactionController` (`/reactions`, `/reaction`, `/react` with/without workspace prefix), 6 for `updateCommentController`, 4 each for create/get comments.
  - `backend/src/modules/task/task.routes.ts` (L13–64): 5 aliases for `updateTaskController` (including duplicate trailing-slash `.../update` vs `.../update/` at L45/L49).
  - `backend/src/modules/workspace/workspace.routes.ts` (L18–43), `project/project.routes.ts` (L22–133), `teams/teams.router.ts` (L8–33), `invite/invite.router.ts` (L16–80), `member/member.routes.ts` (L10–17), `association/association.routes.ts` (L18–55), `notification/notification.router.ts` (L16–27).
- **Existing Implementation:** Nearly every CRUD operation exposes 2–8 combinations of singular/plural paths, `/create` / `/update` / `/delete` suffixes, and `PUT` + `PATCH` + `POST` verbs.
- **Why It Is Problematic:** Combined with `DUP-API-01`, `toggleReactionController` has 32 reachable URLs. Express route shadowing risk (`invite.router.ts:17` `GET /:token` vs named routes) and inconsistent parameter extraction (`req.params.workspaceId || req.query.workspaceId || req.body.workspaceId`).
- **Recommended Solution:** Standardize on one RESTful path and HTTP method per operation; remove unused verb/suffix aliases after auditing `client/src/features/*/api/*`.
- **Expected Benefits:** Predictable REST conventions, cleaner validation, zero route-shadowing risk.
- **Risk of Modification:** **Medium** (must verify every client API call before removing an alias).

### `DUP-API-03` — Cross-Module Overlapping Endpoints (`member` vs `workspace`, `invite` vs `member`, `project`/`teams` vs `association`)
- **Severity:** **Medium**
- **Affected Files:**
  - `member/member.routes.ts` (L10–17) vs `workspace/workspace.routes.ts` (L24–27): Both mount `getMemberDetailsController` and `getWorkspaceMembersController`.
  - `member/member.routes.ts` (L10–11 `POST /join/:inviteCode`) vs `invite/invite.router.ts` (L60 `POST /accept`): `joinWorkspaceByInviteService` (`member.service.ts:106–111`) is a 1-line pass-through to `acceptInvitationService`.
  - `project/project.routes.ts` (L85–91) & `teams/teams.router.ts` (L19–25) vs `association/association.routes.ts` (L38–46): All 3 call `getAvailableScopeMembersService`.
  - `project/project.routes.ts` (L93–103 `getProjectMemberTasksController`) vs `task/task.routes.ts` (L13–14 `getAllTasksController` with `projectId` + `assignedTo` filters).
  - `comment/comment.routes.ts` (L91–106 `PUT`/`DELETE .../reactions/:emoji` vs L109–131 `POST` toggle).
- **Why It Is Problematic:** Splits identical domain logic across multiple URLs; frontend `workspace.api.ts` already defines both `invitedUserJoinWorkspaceApi` (`/member/workspace/${inviteCode}/join`) and `acceptInviteApi` (`/invite/accept`).
- **Recommended Solution:** Keep one canonical endpoint per capability (e.g., workspace members under `/workspaces/:workspaceId/members`, invite acceptance under `/invites/accept`, available scope members under `/associations/scopes/:scopeType/:scopeId/available-members`), and deprecate duplicates.
- **Expected Benefits:** Single source of truth for API consumers and tests.
- **Risk of Modification:** **Medium** (requires updating `workspace.api.ts` / `member.api.ts` / `project.api.ts` callers in sync).

---

## 3. Duplicate Business Logic

### `DUP-LOG-01` — Duplicated & Divergent `EMPLOYEE` Project/Team Visibility Logic
- **Severity:** **High**
- **Affected Files:** `project/project.service.ts` (L33–102 `assertProjectReadAccess`, L290–332, L389–425), `task/task.service.ts` (L45–171 `getUserTaskAuthority`, L663–699), `teams/teams.service.ts` (L180–204, L291–312), `meeting/meeting.service.ts` (L66–183 `resolveAudienceMembers`, L249–286 `assertCanViewMeeting`)
- **Existing Implementation:** Five separate inline implementations query `MemberModel`, `AssociationModel`, `TeamModel`, and `ProjectModel` to determine which projects/teams an `EMPLOYEE` can access. Notably, `getProjectsInWorkspaceService` checks `TeamModel.projectId` while `assertProjectReadAccess` checks `project.team` / `project.teams`, and `MeetingAudience.PROJECT` only checks direct `PROJECT` associations (missing team-inherited project members).
- **Why It Is Problematic:** Subtle authorization drift between list views, detail views, tasks, and meetings.
- **Recommended Solution:** Extract shared `getAccessibleProjectIdsForUser(workspaceId, userId)` and `getAccessibleTeamIdsForUser(workspaceId, userId)` helpers in `association.service.ts` (or a dedicated access-control helper) and reuse across `project`, `task`, `teams`, and `meeting`.
- **Expected Benefits:** Uniform RBAC visibility across all modules.
- **Risk of Modification:** **Medium** (verify intended `MeetingAudience.PROJECT` semantics).

### `DUP-LOG-02` — Repeated Workspace Membership & `roleGuard` Boilerplate in Controllers
- **Severity:** **Medium**
- **Affected Files:** `workspace.controller.ts`, `project.controller.ts`, `task.controller.ts`, `teams.controller.ts`, `invite.controller.ts`, `meeting.controller.ts`, `notification.controller.ts` (~65 occurrences) vs `comment.service.ts` & `association.service.ts` (service-layer checks)
- **Existing Implementation:** Seven controllers repeat `const { role } = await getMemberRoleInWorkspace(userId, workspaceId); roleGuard(role, [...]);`, while `comment` and `association` enforce it inside services.
- **Why It Is Problematic:** Direct service-to-service calls skip RBAC if callers forget, and `task.controller.ts` + `task.service.ts:50` (`getUserTaskAuthority`) call `getMemberRoleInWorkspace` **twice** per request.
- **Recommended Solution:** Standardize RBAC enforcement in the service layer (or pass resolved `workspaceRole` into `getUserTaskAuthority` and use a shared `requireWorkspacePermission` helper).
- **Expected Benefits:** Eliminates ~65 boilerplate blocks and redundant `getMemberRoleInWorkspace` calls.
- **Risk of Modification:** **Low–Medium**.

### `DUP-LOG-03` — Inconsistent Pagination Clamping & Response Shapes
- **Severity:** **Low**
- **Affected Files:** `project/project.controller.ts` (L60–61, L101–102), `teams/teams.service.ts` (L212–214), `task/task.service.ts` (L741–742), `meeting/meeting.service.ts`
- **Existing Implementation:** Each module manually clamps `pageSize`/`pageNumber` and returns slightly different pagination metadata (`pagination: { totalCount, pageSize, pageNumber, totalPages, skip, limit }` vs flat `{ totalCount, totalPages, page, limit }`).
- **Recommended Solution:** Add `parsePagination()` and `buildPaginationMeta()` in `backend/src/common/utils/` while preserving existing response keys.
- **Expected Benefits:** Consistent bounds and zero copy-pasted math.
- **Risk of Modification:** **Low**.

### `DUP-LOG-04` — Fragmented Notification Dispatch (`task.service.ts` Loop vs `queueBulkNotifications` vs Outbox)
- **Severity:** **Medium**
- **Affected Files:** `task/task.service.ts` (L377–402, L591–619), `meeting/meeting.service.ts` (L470, L1046, L1123, L1278), `comment/comment.service.ts`
- **Existing Implementation:** `task.service.ts` loops over `assignedUserIds` calling `notificationService.queueNotification(...)` N times instead of `queueBulkNotifications(...)`.
- **Recommended Solution:** Replace the loop in `task.service.ts` with `notificationService.queueBulkNotifications(...)`.
- **Expected Benefits:** Single BullMQ enqueue batch per task assignment instead of N jobs.
- **Risk of Modification:** **Low**.

---

## 4. Unnecessary Code

### `DEAD-01` — Unused npm Dependencies (`backend` & `client`)
- **Severity:** **Low**
- **Affected Files:** `backend/package.json` (L31, L39, L42), `client/package.json` (L45, L59)
- **Existing Implementation:**
  - `backend`: `socket.io-client` (`^4.8.4`) has 0 imports in `backend/src/`; `@types/mongoose` (`^5.11.97`) and `@types/dotenv` (`^8.2.3`) are stale type packages shadowed by Mongoose 8 and dotenv 16 first-party types.
  - `client`: `zustand` (`^4.5.5`) and `immer` (`^10.1.1`) have 0 direct imports in `client/src/`.
  - *(Note: `cmdk`, `tailwindcss-animate`, and `emoji-mart` were verified as actively used/peer-required and should NOT be removed.)*
- **Recommended Solution:** Uninstall these 5 unused packages.
- **Expected Benefits:** Smaller `node_modules`, faster installs, no stale Mongoose v5 type conflicts.
- **Risk of Modification:** **Low** (verify with `npm run build` in both apps).

### `DEAD-02` — Unused Legacy Components, Pages, Hooks & Empty Module
- **Severity:** **Medium**
- **Affected Files:**
  - `backend/src/modules/comments/` — Completely empty directory (active module is `backend/src/modules/comment/`).
  - `backend/src/modules/chats/message/message.model.ts` — Never imported anywhere (keep only if chat persistence is actively planned).
  - `client/src/hooks/use-auth-redux.ts` (77 lines) — 0 imports across `client/src/`.
  - `client/src/page/errors/Unauthorized.tsx` (47 lines) — 0 imports in routes or pages (links to non-existent `/login`).
  - `client/src/components/workspace/task/edit-task-form.tsx` (946 lines) — Replaced by `TaskDetailSheet` (`edit-task-dialog.tsx` renders `<TaskDetailSheet />`).
  - `client/src/components/workspace/create-workspace-form.tsx` (151 lines) — Replaced by lazy-loaded `@/components/add-workspace`.
  - `client/src/components/workspace/workspace-analytics.tsx`, `recent-tasks.tsx`, `recent-projects.tsx`, `recent-members.tsx`, `recent-teams.tsx`, `project/project-analytics.tsx`, `association/my-associations-list.tsx`, `ui/pagination.tsx` — All have 0 imports across `client/src/`.
- **Why It Is Problematic:** ~1,500+ lines of dead code (especially `edit-task-form.tsx` at 946 lines) mislead developers into maintaining unused forms.
- **Recommended Solution:** Delete verified unreferenced files and the empty `backend/src/modules/comments/` directory.
- **Expected Benefits:** Cleaner codebase, faster TypeScript checks, zero confusion over active vs legacy task/workspace forms.
- **Risk of Modification:** **Very Low** (full import scan confirmed 0 static or dynamic references).

### `DEAD-03` — Duplicate Role/Permission Enums & Aliases
- **Severity:** **Low**
- **Affected Files:** `backend/src/common/enums/role.enum.ts` (L1–5), `client/src/constant/index.ts` (L80–97, L255–266)
- **Existing Implementation:** `role.enum.ts` is a 5-line re-export shim of `association.enum.ts` used in only 2 files (`workspace.service.ts:2`, `production-readiness.test.ts:29`). `client/src/constant/index.ts` defines 14 legacy `Permissions` aliases (`CREATE_WORKSPACE`, `ADD_MEMBER`, `VIEW_ONLY` have 0 usages) and a duplicate `MEMBER` key in `WorkspaceRolePermissions`.
- **Recommended Solution:** Point the 2 backend imports to `association.enum.ts` and remove `role.enum.ts`; remove unused `CREATE_WORKSPACE`, `ADD_MEMBER`, `VIEW_ONLY` in `client/src/constant/index.ts`.
- **Expected Benefits:** Single canonical enum source.
- **Risk of Modification:** **Low**.

---

## 5. Database Query Redundancy

### `DB-RED-01` — Legacy Dual-Field Schemas (`Workspace.owner`/`ownerId`, `Project.team`/`teams`, `Comment.reactions`/`CommentReactionModel`, `Comment.replyCount`)
- **Severity:** **Medium**
- **Affected Files:** `workspace.model.ts`, `project.model.ts`, `comment.model.ts`, `comment-reaction.model.ts`
- **Existing Implementation:**
  - `WorkspaceSchema` stores and indexes both `owner` and `ownerId`, syncing them in `pre("validate")`.
  - `ProjectSchema` stores and indexes both `team` and `teams[]` (4 compound + 1 single index).
  - `comment.service.ts` dual-writes reactions to both `CommentReactionModel` and embedded `Comment.reactions[]`, while reads only populate `Comment.reactions.users`.
  - `Comment` updates 3 reply counters (`replyCount`, `directReplyCount`, `totalReplyCount`) on every create/delete/reconcile.
- **Recommended Solution:** Plan migration scripts to consolidate onto single canonical fields (`Workspace.owner`, `Project.teams`, `Comment.totalReplyCount`, and one reaction storage model).
- **Expected Benefits:** Simpler writes, fewer indexes, no dual-write drift.
- **Risk of Modification:** **Medium** (requires non-destructive DB backfill before removing legacy fields).

### `DB-RED-02` — Redundant Prefix-Covered Mongoose Indexes (20+ Indexes)
- **Severity:** **Medium**
- **Affected Files:** `comment.model.ts` (L95, L101, L132, L138), `comment-reaction.model.ts` (L19, L31), `project.model.ts` (L33, L39), `teams.model.ts` (L32), `invite.model.ts` (L42), `refresh-session.model.ts` (L22), `notification.model.ts` (L68), `outbox.model.ts` (L38–39), `meeting.model.ts` (L78), `meeting-participant.model.ts` (L35, L41), `meeting-action-item.model.ts` (L39), `meeting-topic.model.ts` (L53), `message.model.ts` (L45, L52)
- **Existing Implementation:** Single-field `index: true` declarations on fields that are already the leftmost prefix of compound indexes (or `unique: true` on `outbox.model.ts:eventId`).
- **Recommended Solution:** Remove redundant `index: true` declarations so MongoDB compound indexes serve prefix queries without duplicate B-trees.
- **Expected Benefits:** Reduced write amplification and index RAM usage.
- **Risk of Modification:** **Very Low**.

### `DB-RED-03` — Repeated / Split Queries in `project.service.ts`, `task.service.ts`, and `comment.service.ts`
- **Severity:** **Medium**
- **Affected Files:** `project/project.service.ts` (L65–91, L297–309), `task/task.service.ts` (L50), `comment/comment.service.ts` (L476, L573)
- **Existing Implementation:**
  - `assertProjectReadAccess` and `getProjectsInWorkspaceService` run 2 separate `AssociationModel` queries (`PROJECT` then `TEAM`) instead of 1 `$or` query.
  - `task.service.ts` calls `getMemberRoleInWorkspace` again after `task.controller.ts` already called it.
  - `comment.service.ts` runs `CommentModel.countDocuments` even during cursor-based infinite scroll (`query.cursor` present).
- **Recommended Solution:** Combine `AssociationModel` checks into `$or`; pass `workspaceRole` from controller; skip `countDocuments` when `query.cursor` is set (if frontend doesn't require `totalCount` on subsequent pages).
- **Expected Benefits:** Fewer DB/Redis round-trips on hot read paths.
- **Risk of Modification:** **Low**.

---

## 6. Frontend Redundancy

### `FE-RED-01` — Unused Redux Auth Store (`authSlice.ts` + `redux/store.ts`) Redundantly Mirrored by `AuthProvider`
- **Severity:** **High**
- **Affected Files:** `client/src/redux/features/auth/authSlice.ts` (L1–382), `client/src/redux/store.ts`, `client/src/hooks/use-auth-redux.ts`, `client/src/context/auth-provider.tsx` (L44, L73–96)
- **Existing Implementation:** `AuthProvider` fetches `user`, `workspace`, and `associations` via TanStack Query and dispatches `syncAuthData(...)` into Redux on every change. `authSlice.ts` is the only slice in `store.ts` and has **zero** external component/page selectors.
- **Why It Is Problematic:** Wastes CPU/re-renders mirroring server state that nothing reads, and duplicates API fetching via unused `createAsyncThunk`s.
- **Recommended Solution:** Move `calculateWorkspacePermissions`, `checkHasPermission`, and `PermissionScope` from `authSlice.ts` to `client/src/lib/permissions.ts`; remove `syncAuthData` from `AuthProvider`; delete `authSlice.ts`, `use-auth-redux.ts`, and `redux/store.ts` (and `<Provider>` wrapper).
- **Expected Benefits:** Eliminates an entire redundant state-management layer.
- **Risk of Modification:** **Low** (verified 0 external Redux consumers).

### `FE-RED-02` — Broken Query Key Factories & Duplicated Cache Invalidations
- **Severity:** **High**
- **Affected Files:**
  - Key factories: `project.keys.ts`, `task.keys.ts`, `team.keys.ts`, `auth.keys.ts`, `notification.keys.ts`
  - Duplicated invalidations in both mutation hooks AND UI components: `edit-project-form.tsx` vs `use-update-project.ts`, `project-row-actions.tsx` vs `use-delete-project.ts`, `create-task-form.tsx` vs `use-create-task.ts`, `table-row-actions.tsx` vs `use-delete-task.ts`, `create-team-form.tsx` vs `use-create-team.ts`, `edit-team-dialog.tsx` vs `use-update-team.ts`, `team-row-actions.tsx` vs `use-delete-team.ts`.
  - Bug in `client/src/features/project/hooks/use-projects-by-team.ts:25`: `queryKey` omits `pageSize` and `pageNumber` passed to `getProjectsByTeamApi`, causing pagination cache collisions.
- **Recommended Solution:** Derive all `*.keys.ts` keys from `*.all`; fix `projectKeys.byTeam` to include pagination; centralize all `invalidateQueries` in feature mutation hooks and remove `useQueryClient().invalidateQueries` from UI components.
- **Expected Benefits:** Prevents silent invalidation misses and duplicate refetches.
- **Risk of Modification:** **Medium** (update all hardcoded array keys simultaneously).

### `FE-RED-03` — Duplicate Hook Aliases & Duplicate Invite API Calls
- **Severity:** **Low**
- **Affected Files:** 15 feature hook files exporting `useGet*` / `useEdit*` aliases alongside `use*Query` / `useUpdate*Mutation`; `workspace.api.ts` (`invitedUserJoinWorkspaceApi` vs `acceptInviteApi`) & `use-invite-actions.ts` (`useJoinWorkspaceMutation` vs `useAcceptInviteMutation`).
- **Recommended Solution:** Standardize on one hook name per operation and one invite-acceptance API (`acceptInviteApi`).
- **Expected Benefits:** Cleaner imports and consistent TanStack Query patterns.
- **Risk of Modification:** **Low**.

### `FE-RED-04` — Duplicate Forms, Table Toolbars & Inline State Patterns
- **Severity:** **Medium**
- **Affected Files:**
  - `create-project-form.tsx` vs `edit-project-form.tsx` (emoji picker, team selector, schema)
  - `create-team-form.tsx` vs `edit-team-dialog.tsx` (inline form + schema in dialog)
  - `projects-table.tsx` vs `teams-table.tsx` & `project-row-actions.tsx` vs `team-row-actions.tsx` (pagination, `ALL`/`MY` filter toolbar, copy link, confirm delete)
  - `create-task-form.tsx` (inline `workspace.members.find` role check) & `scope-members-list.tsx`
  - `SocketProvider` (`unreadCount`/`unreadByWorkspace` React state duplicating TanStack Query `unreadCount` cache)
- **Recommended Solution:** Extract shared `TeamForm`, `ProjectTeamSelector`, `TableFilterToolbar`, `getWorkspaceMemberRole()`, and `<LoadingState />`/`<ErrorState />`/`<EmptyState />` primitives; drop `unreadCount`/`unreadByWorkspace` `useState` from `SocketProvider`.
- **Expected Benefits:** Eliminates hundreds of lines of duplicated JSX and dual unread-count state.
- **Risk of Modification:** **Low–Medium**.

---

## 7. Architecture Issues

### `ARCH-RED-01` — Controller-Layer Persistence & Inconsistent Module Boundaries
- **Severity:** **Medium**
- **Affected Files:** `teams.controller.ts` (L5, L188–196, L229–237, L270–278), `notification.controller.ts` (L11, L133–148, L176–192), `auth.controller.ts` (L15, L100–119)
- **Existing Implementation:** `teams.controller.ts` queries `TeamModel.findById` directly; `notification.controller.ts` queries `MemberModel` directly with inline `OWNER`/`ADMIN` checks; `auth.controller.ts` handles JWT verification and Redis blacklisting directly in `logOutController`.
- **Recommended Solution:** Move persistence, token blacklisting, and RBAC checks into their respective service classes/functions.
- **Expected Benefits:** Services become self-contained, testable, and reusable by workers/sockets.
- **Risk of Modification:** **Low**.

---

## 8. Security and Permission Logic Duplication

### `SEC-DUP-01` — Split RBAC & Scope-Permission Implementations
- **Severity:** **High**
- **Affected Files:**
  - Backend: `project.service.ts` (`assertProjectReadAccess`), `association.service.ts` (`verifyScopePermission`), `task.service.ts` (`getUserTaskAuthority`), `teams.service.ts` (`getAllTeams`/`getTeam`), `meeting.service.ts` (`resolveAudienceMembers`/`assertCanViewMeeting`), `notification.controller.ts` (inline `OWNER`/`ADMIN` check).
  - Frontend: `authSlice.ts` (`calculateWorkspacePermissions`, `checkHasPermission`), `create-task-form.tsx` (L161–209), `scope-members-list.tsx` (L156–163), `with-permission.tsx` (missing `requiredPermission` in `useEffect` deps at L27).
- **Why It Is Problematic:** Multiple independent implementations of "who can access/manage a project or team" already caused divergence (e.g., `MeetingAudience.PROJECT` missing team-inherited project members, and `with-permission.tsx` stale `useEffect` deps).
- **Recommended Solution:** Consolidate backend project/team visibility into shared helpers in `association.service.ts`, standardize controller/service RBAC via `roleGuard`, and consolidate frontend role checks into `src/lib/permissions.ts`.
- **Expected Benefits:** Eliminates authorization drift across features.
- **Risk of Modification:** **Medium**.

---

## 9. Recommended Refactoring

1. **Client State & Keys Cleanup:** Extract `src/lib/permissions.ts`, remove unused Redux `authSlice`/`store`/`useAuthRedux`, fix `projectKeys`/`taskKeys`/`teamKeys` factories + `use-projects-by-team.ts` pagination key, and move all `invalidateQueries` into mutation hooks.
2. **Dead Code & Dependency Pruning:** Delete `edit-task-form.tsx` (946 lines), `create-workspace-form.tsx`, unused dashboard/UI files, `Unauthorized.tsx`, `backend/src/modules/comments/`, and 5 unused npm packages.
3. **Backend Access-Control & Controller Boundaries:** Consolidate `getAccessibleProjectIdsForUser` / `getAccessibleTeamIdsForUser`, move `TeamModel`/`MemberModel`/Redis-blacklist logic out of `teams`/`notification`/`auth` controllers into services, and replace `task.service.ts` notification loop with `queueBulkNotifications`.
4. **API & Schema Consolidation (Staged):** Deprecate singular route aliases and duplicate cross-module endpoints after updating frontend `*.api.ts` callers; remove 20+ redundant prefix-covered Mongoose `index: true` declarations; plan non-destructive migrations for `Workspace.ownerId` and `Project.team`.

---

## 10. Risk Assessment

| Refactoring Area | Risk Level | Key Dependency / Failure Mode | Mitigation |
|---|---|---|---|
| Delete dead components (`edit-task-form.tsx`, etc.) & unused deps | **Very Low** | Hidden dynamic import | Verified 0 references; run `tsc` + `vite build` + `vitest` |
| Remove unused Redux `authSlice` & `useAuthRedux` | **Low** | `AuthProvider` / `usePermissions` imports | Extract `lib/permissions.ts` first; run full client test suite |
| Fix `*.keys.ts` & remove UI `invalidateQueries` | **Medium** | Stale UI after mutations if a key is missed | Update all hardcoded array keys in one atomic PR and test E2E |
| Consolidate backend `EMPLOYEE` visibility helpers | **Medium** | Changing `MeetingAudience.PROJECT` or `EMPLOYEE` team access | Add unit/integration tests for `OWNER`, `MANAGER`, `EMPLOYEE` before/after |
| Consolidate `/api` vs `/api/v1` & singular/plural routes | **High** | Breaking frontend or external API clients | Audit and update all `client/src/features/*/api/*` paths first; add deprecation headers |
| Remove `Workspace.ownerId` / `Project.team` schema fields | **Medium** | Existing DB documents missing `owner` or `teams[]` | Run idempotent backfill script in staging/prod before dropping legacy fields |

---

## 11. Prioritized Action Plan

1. **Phase 1 — Quick Wins (Zero/Very Low Risk):**
   - Remove unused dependencies (`socket.io-client`, `@types/mongoose`, `@types/dotenv`, `zustand`, `immer`).
   - Delete verified dead files (`edit-task-form.tsx`, `create-workspace-form.tsx`, unused dashboard widgets, `Unauthorized.tsx`, `use-auth-redux.ts`, `backend/src/modules/comments/`, `role.enum.ts`).
   - Remove 20+ redundant prefix-covered Mongoose `index: true` declarations.
   - Fix `with-permission.tsx` `useEffect` deps and `use-projects-by-team.ts` query key.
2. **Phase 2 — Frontend State & Query Hygiene (Low–Medium Risk):**
   - Extract `client/src/lib/permissions.ts` and remove unused Redux `auth` store + `AuthProvider` `syncAuthData`.
   - Standardize `*.keys.ts` factories and centralize `invalidateQueries` in feature mutation hooks.
   - Remove `unreadCount`/`unreadByWorkspace` `useState` duplication from `SocketProvider`.
3. **Phase 3 — Backend Logic & Boundary Cleanup (Medium Risk):**
   - Consolidate `getAccessibleProjectIdsForUser` / `getAccessibleTeamIdsForUser` across `project`, `task`, `teams`, and `meeting`.
   - Move `teams`, `notification`, and `auth` controller DB/Redis logic into services; use `queueBulkNotifications` in `task.service.ts`.
4. **Phase 4 — API & Schema Consolidation (Staged / High Coordination):**
   - Update all frontend `*.api.ts` modules to canonical `/api/v1/<plural>` endpoints, then deprecate/remove duplicate aliases and cross-module overlaps.
   - Extract shared frontend `TeamForm`, `TableFilterToolbar`, and `<LoadingState />`/`<ErrorState />`/`<EmptyState />`.
   - Backfill and retire legacy `Workspace.ownerId`, `Project.team`, and `Comment.replyCount` fields.
