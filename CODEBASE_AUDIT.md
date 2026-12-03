# TaskNova — Complete Codebase Audit

**Audit Date:** 2026-12-04  
**Scope:** Full-stack audit of `TaskNova/backend` (Node.js, Express, TypeScript, Mongoose, Redis, BullMQ, Socket.IO) and `TaskNova/client` (React 18, TypeScript, Vite, Tailwind CSS, Radix UI, TanStack Query, Redux Toolkit, Axios, Socket.IO Client).

---

## 1. Executive Summary

TaskNova is a multi-tenant workspace/project/task/meeting management SaaS application with a rich feature set (RBAC, hierarchical associations, Lexical rich-text comments with mentions and reactions, meetings with action items/minutes/reminders, real-time Socket.IO notifications, and BullMQ background workers).

While the baseline TypeScript builds (`backend` and `client`) and ESLint (`client`) compile without errors, the audit uncovered **critical authorization/multi-tenancy vulnerabilities**, **plaintext credential logging**, **incomplete Zod validation**, **database N+1 queries and missing transactions**, **frontend token-refresh and socket lifecycle bugs**, **stale Redux/React Query synchronization**, and **UI/UX inconsistencies** (missing error states, missing destructive confirmations, pagination reset bugs, and duplicate/misplaced components).

---

## 2. Critical & High Issues

### 2.1 Security & Multi-Tenancy (See `SECURITY_AUDIT.md` for full details)
1. **[CRITICAL] Self-Assignment Privilege Escalation (`backend/src/modules/association/association.service.ts:241-249, 350-352`)**:
   - When `isSelf` is true in `assignMemberToScopeService`, `verifyScopePermission(..., "MANAGE")` is skipped, yet `assignedRole` accepts `HEAD` or `LEAD` from `assignMemberSchema`. Any workspace `EMPLOYEE` can self-assign `HEAD` or `LEAD` on any Project or Team.
2. **[CRITICAL] Missing Workspace Authorization on Comment Counter Reconciliation (`backend/src/modules/comment/comment.controller.ts:218-232`, `comment.service.ts:935-974`)**:
   - `reconcileCountersController` never verifies workspace membership or role permissions, allowing cross-tenant IDOR writes.
3. **[HIGH] Plaintext Password Logged on Login (`backend/src/modules/auth/auth.controller.ts:46`)**:
   - `console.log("this is your inout" , body)` logs raw credentials to stdout.
4. **[HIGH] Missing Private Meeting Authorization in `updateActionItemService` & `createTopicService` (`backend/src/modules/meeting/meeting.service.ts:1417-1476, 1764-1806`)**:
   - `updateActionItemService` skips `canUserManageMeeting` / `assertCanViewMeeting`, and `createTopicService` skips `assertCanViewMeeting`, allowing uninvited workspace members to view/modify private (`CUSTOM`/`INDIVIDUAL`) meetings.
5. **[HIGH] CORS `allowedOrigins` Unused & Cookie CSRF Exposure (`backend/src/index.ts:70-79`, `common/utils/jwt.ts:74-88`)**:
   - `allowedOrigins` is parsed from `config.FRONTEND_ORIGIN` but `cors()` receives the raw comma-separated string instead of `allowedOrigins`.
6. **[HIGH] Unvalidated `refreshToken` Input Type (`backend/src/modules/auth/auth.controller.ts:36-37, 80-81`)**:
   - Non-string `req.body.refreshToken` or `x-refresh-token` header causes `crypto.createHash("sha256").update(token)` to throw an unhandled `TypeError` (500).

---

## 3. Performance Problems

### Backend
- **N+1 Queries**:
  - `backend/src/modules/association/association.service.ts:912-931` (`getUserAssociationsService` queries `TeamModel`/`ProjectModel` inside `Promise.all` per association instead of batching `$in`).
  - `backend/src/modules/comment/comment.service.ts:956-971` (`reconcileTaskCommentCounters` runs 3 queries per parent comment in a loop instead of an aggregation pipeline + `bulkWrite`).
- **Missing Pagination on Unbounded List Endpoints**:
  - `workspace.service.ts:120` (`getWorkspaceMembersService`)
  - `project.service.ts:941, 1157, 1461` (`getProjectTeamsService`, `getProjectMembersService`, `getProjectMemberTasksService`)
  - `association.service.ts:602, 665, 884` (`getScopeMembersService`, `getAvailableScopeMembersService`, `getUserAssociationsService`)
  - `invite.service.ts:442` (`getWorkspaceInvitationsService`)
  - `meeting.service.ts:746, 1982` (`getCalendarMeetingsService`, `getMeetingActivitiesService`)
- **Redis Cache Invalidation Bugs**:
  - `invite.service.ts:451-472`: `revokeInvitationService` queries without `.select("+tokenHash")`, so `INVITE_DETAILS(tokenHash)` is never invalidated.
  - `notification.service.ts:118-136`: `resetUnreadCount(userId)` without `workspaceId` does not clear per-workspace unread keys.
  - `workspace.service.ts`: `updateWorkspaceByIdService` does not invalidate `USER_PROFILE` / `USER_SESSION` caches.

### Frontend
- **Unnecessary API Calls**:
  - `client/src/components/notification/notification-bell.tsx:45, 52` fetches the full 30-item notification list on mount even when the popover is closed.
  - `client/src/page/workspace/Meetings.tsx:46, 56` passes `search` directly to `useGetAllMeetingsQuery` without debouncing.
  - `client/src/components/asidebar/logout-dialog.tsx:28-30` calls `resetQueries({ queryKey: ["authUser"] })` right after `queryClient.clear()`, triggering an extra `/user/current` request during logout.
- **Unbounded Client-Side Dashboard Calculation**:
  - `client/src/page/workspace/Dashboard.tsx:40-44` fetches `pageSize: 100` tasks to compute pending counts and snapshots.

---

## 4. Architectural & Database Consistency Problems

### Backend
- **Missing MongoDB Transactions (`runInTransaction`)** on multi-document mutations:
  - `workspace.service.ts`: `createWorkspaceService`, `removeWorkspaceMemberService`
  - `project.service.ts`: `createProjectService`
  - `teams/teams.service.ts`: `createTeam`, `deleteTeam`
  - `invite.service.ts`: `acceptInvitationService`
- **Incomplete Cascade Cleanup**:
  - `deleteWorkspaceService`, `deleteProjectService`, `deleteTaskService` delete `CommentModel` records but leave orphaned `CommentReactionModel` documents.
  - `removeWorkspaceMemberService` leaves orphaned `MeetingParticipantModel`, `NotificationModel`, and `CommentReactionModel` documents.
- **Workspace Slug Collision**:
  - `workspace.model.ts:93-101` regenerates `slug` from `name` in `pre("validate")` without uniqueness suffixing, causing `E11000` errors when renaming a workspace to an existing name.
- **Missing ObjectId Validation in Zod Schemas**:
  - `project.validation.ts`, `task.validation.ts`, `comment.validation.ts`, `workspace.validation.ts`, `invite.validation.ts` use `.min(1)` instead of `mongoose.isValidObjectId`, causing `BSONError` (500) instead of `400 Bad Request`.
- **Duplicate Route Registration**:
  - `project.routes.ts:126-129, 134-137` registers `DELETE /:projectId/workspaces/:workspaceId` twice.
- **Inconsistent HTTP Status Codes**:
  - `task.controller.ts:40` returns `200 OK` instead of `201 Created` on task creation.

### Frontend
- **Axios Refresh Queue Bug (`client/src/lib/axios-client.ts:48-53`)**:
  - Queued requests retried after token refresh do not set `originalRequest._retry = true`.
- **Socket Lifecycle & Stale Closure (`client/src/context/socket-provider.tsx`, `task-comments.tsx`)**:
  - `socket-provider.tsx` does not re-emit `notification:get_unread` when switching workspaces in-app, and never calls `disconnectSocket()` on unmount.
  - `task-comments.tsx:65-127` omits `currentUserId` from `useEffect` dependencies (causing ESLint warning and stale closure) and doesn't re-join `task:${taskId}` on socket reconnect.
- **Dual State & Stale Redux Sync (`client/src/redux/features/auth/authSlice.ts:226-233`)**:
  - `syncAuthData` skips updating `state.workspace` if `workspace._id` is unchanged, leaving edited workspace names/descriptions and updated permissions stale in Redux.
- **Cache Invalidation Gaps**:
  - `use-change-member-role.ts` and `use-delete-member.ts` don't invalidate `workspaceKeys.detail(workspaceId)`.
  - `use-update-project.ts`, `use-assign-teams.ts`, `use-remove-team.ts` don't invalidate `projectKeys.byTeam(...)` or team queries.
  - `task-board.tsx:158-160` passes `workspaceId` instead of `projectId` when invalidating `project-analytics`.
- **TypeScript `any` Usage**:
  - Extensive `any` in `authSlice.ts`, `auth-provider.tsx`, `with-permission.tsx`, `use-task-comments.ts`, `use-meetings.ts`, `task-detail-sheet.tsx`, `task-comments.tsx`, `task-board.tsx`, `invite-member.tsx`.

---

## 5. UI/UX & Duplicate Code Findings

- **Broken Links**:
  - `InviteUser.tsx:96, 129` and `GoogleOAuthFailure.tsx:27` redirect to `/` (landing page) instead of `/sign-in`.
  - `Sign-in.tsx` and `Sign-up.tsx` have dead `href="#"` links.
  - `isAuthRoute` in `routePaths.ts` omits `/login`.
- **Non-Functional Form Fields**:
  - `AddWorkspace.tsx:172-175` collects `logo`, `slug`, `visibility`, `inviteEmails` in UI state but discards them on submit.
- **Missing Permission Guards in UI**:
  - `SendInvite.tsx` lacks `withPermission(..., Permissions.INVITE_MEMBER)`.
  - `project-row-actions.tsx` and `table-row-actions.tsx` render Edit/Delete actions without checking permissions.
- **Missing Error/Loading States**:
  - `Dashboard.tsx`, `projects-table.tsx`, `teams-table.tsx`, `task-view.tsx`, `Meetings.tsx`, `MeetingCalendarView.tsx`, `task-comments.tsx`, `member-details-drawer.tsx`, `notification-bell.tsx` ignore `isError`.
  - `with-permission.tsx` renders unstyled `<div>Loading...</div>`; `nav-projects.tsx` renders `<div>Error occured</div>`.
- **Missing Destructive Action Confirmations**:
  - `invite-member.tsx` (revoke invite) and `notification-bell.tsx` (clear all notifications) execute without confirmation dialogs.
- **Pagination Reset Bugs**:
  - `task-view.tsx`, `projects-table.tsx`, `teams-table.tsx` don't reset `pageNumber` to `1` when filters change.
  - `Meetings.tsx` and `all-members.tsx` lack pagination UI.
- **UI Inconsistencies**:
  - Hover-only delete/revoke buttons (`opacity-0 group-hover:opacity-100`) are inaccessible on touch devices.
  - `edit-workspace-form.tsx` has an empty `onSuccess` (no toast feedback).
  - `logout-dialog.tsx` Cancel button lacks `variant="outline"`.
  - `workspace-switcher.tsx` uses invalid Tailwind class `bg-gray-10` and hardcodes `"Free"`.
  - `task-board.tsx` opens `EditTaskDialog` on card click instead of `TaskDetailSheet`.
  - `Meetings.tsx` `window.open` omits `"noopener,noreferrer"`.
- **Duplicate / Dead / Misplaced Files**:
  - `client/src/components/confirm-dialog/index.tsx` (0-byte empty file).
  - `client/src/chat/Page.tsx` (`<h1>hiii</h1>` stub).
  - `client/src/page/errors/Unauthorized.tsx` (unused).
  - Team table files (`team-columns.tsx`, `team-data.ts`, `team-row-actions.tsx`, `teams-table.tsx`) misplaced under `components/workspace/task/table/`.

---

## 6. Missing Tests

- **Backend**:
  - Existing `node --test` suites (`production-readiness.test.ts`, `comment-architecture.test.ts`) hang/timeout when Redis is unavailable because BullMQ queues and `ioredis` retry indefinitely.
  - Missing unit/integration tests for: association self-assignment privilege escalation, comment counter reconciliation auth, meeting private visibility & action item auth, Zod ObjectId validation, and cascade cleanups.
- **Frontend**:
  - No test runner (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`) or component/page tests are currently installed or configured in `client/package.json`.

---

## 7. Recommended Fix Roadmap

1. **Security Hardening (Phase 5)**: Fix association privilege escalation, comment reconciliation IDOR, private meeting auth, plaintext password logging, CORS `allowedOrigins`, refresh token type validation, URL protocol validation, and Socket.IO room authorization.
2. **Database & Backend Optimization (Phases 4 & 6)**: Fix N+1 queries, add transactions, add cascade reaction/participant cleanups, fix Redis cache invalidations, add ObjectId Zod validation, standardize HTTP status codes, and make Redis/BullMQ test-friendly.
3. **Frontend Architecture & API Layer (Phase 3)**: Fix Axios `_retry` queue bug, SocketProvider reconnect/cleanup, `task-comments.tsx` `useEffect` deps, Redux `syncAuthData` staleness, React Query invalidations, remove `any` types, and remove dead/duplicate files.
4. **UI/UX Cleanup (Phase 2)**: Fix broken links, add missing error/loading/empty states, add destructive confirmations, fix pagination filter resets, add permission guards on row actions, fix mobile touch visibility, and clean up visual inconsistencies.
5. **Full Testing (Phase 7)**: Fix backend test suite execution and establish Vitest + React Testing Library suite covering all pages, components, forms, dialogs, filters, permissions, and auth flows.
