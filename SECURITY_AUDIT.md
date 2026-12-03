# TaskNova — Security Audit & Remediation Plan

**Audit Date:** 2026-12-04  
**Status:** In Progress (Documenting vulnerabilities and planned/applied fixes)

---

## 1. Authentication & Session Security

| ID | Severity | Vulnerability | Location | Remediation |
|----|----------|---------------|----------|-------------|
| SEC-01 | **High** | Plaintext password & email logged via `console.log("this is your inout", body)` on every login request | `backend/src/modules/auth/auth.controller.ts:46` | Remove `console.log` immediately; rely on structured `logger` without PII/secrets. |
| SEC-02 | **High** | `refreshTokenController` reads `req.body?.refreshToken` or `x-refresh-token` without string validation; non-string input throws `TypeError` in `sha256` | `backend/src/modules/auth/auth.controller.ts:80-81`, `auth.service.ts:31-33` | Validate `refreshToken` is a non-empty string (or cookie) via Zod / type guard; return `401 Unauthorized` on invalid type. |
| SEC-03 | **High** | `allowedOrigins` array is parsed from `FRONTEND_ORIGIN` but `cors()` passes the raw string `config.FRONTEND_ORIGIN` | `backend/src/index.ts:70-79` | Pass `origin` callback validating against `allowedOrigins` array. |
| SEC-04 | **Medium** | `Axios` 401 refresh queue retries queued requests without setting `originalRequest._retry = true` | `client/src/lib/axios-client.ts:48-53` | Set `originalRequest._retry = true` before re-dispatching queued requests; guard `baseURL`. |

---

## 2. Authorization, Multi-Tenancy & IDOR

| ID | Severity | Vulnerability | Location | Remediation |
|----|----------|---------------|----------|-------------|
| SEC-05 | **Critical** | **Privilege Escalation**: In `assignMemberToScopeService`, `isSelf` skips `verifyScopePermission(..., "MANAGE")` while still honoring `role` (`HEAD`/`LEAD`) from request body | `backend/src/modules/association/association.service.ts:241-249, 350-352` | Reject self-assignment with elevated roles (`HEAD`/`LEAD`), or require `MANAGE` permission whenever `role` is specified or elevated; `isSelf` may only self-join as `MEMBER` where allowed. |
| SEC-06 | **Critical** | **Cross-Tenant IDOR**: `reconcileCountersController` / `reconcileTaskCommentCounters` never checks workspace membership or role permissions | `backend/src/modules/comment/comment.controller.ts:218-232`, `comment.service.ts:935-974` | Enforce `getMemberRoleInWorkspace(userId, workspaceId)` and `roleGuard(role, [Permissions.MANAGE_TASK_SETTINGS])` (or `EDIT_TASK`). |
| SEC-07 | **High** | **Private Meeting IDOR**: `updateActionItemService` does not call `canUserManageMeeting` or `assertCanViewMeeting` | `backend/src/modules/meeting/meeting.service.ts:1764-1806` | Enforce `assertCanViewMeeting` and `canUserManageMeeting(meeting, userId, userRole)` before updating action items. |
| SEC-08 | **High** | **Private Meeting IDOR**: `createTopicService` does not call `assertCanViewMeeting` on `CUSTOM`/`INDIVIDUAL` meetings | `backend/src/modules/meeting/meeting.service.ts:1417-1476` | Enforce `assertCanViewMeeting(meeting, userId, member.role.name)` before allowing topic creation. |
| SEC-09 | **Medium** | **Socket.IO Stale Membership & Missing Project Access Check**: `socket.data.workspaceIds` is only loaded on connect; `task:join` does not verify project-level read access | `backend/src/modules/chats/socket/socketService.ts:57-63, 112-126` | Verify live `MemberModel.exists({ userId, workspaceId })` and `assertProjectReadAccess` on `task:join`. |

---

## 3. Input Validation, XSS & Injection Prevention

| ID | Severity | Vulnerability | Location | Remediation |
|----|----------|---------------|----------|-------------|
| SEC-10 | **Medium** | Attachment URLs allow `javascript:` / `data:` URIs (`comment.validation.ts` uses `.url()` without protocol check; `meeting.validation.ts` uses `.min(1)`) | `backend/src/modules/comment/comment.validation.ts:14-18`, `meeting.validation.ts:18-23` | Enforce `http:` / `https:` protocol validation on all attachment URLs. |
| SEC-11 | **Medium** | Missing Zod validation on `getCalendarMeetingsController`, `resolveAudienceController`, and `teams.controller.ts` `members: z.array(z.any())` | `meeting.controller.ts:121-166`, `teams.controller.ts:31` | Add strict Zod schemas for calendar query, audience resolution, and team member objects. |
| SEC-12 | **Medium** | ID parameters only validate `.min(1)` instead of `mongoose.isValidObjectId`, risking unhandled `BSONError` 500s | `*.validation.ts` across `project`, `task`, `comment`, `workspace`, `invite` | Add shared `objectIdSchema` using `mongoose.isValidObjectId`. |
| SEC-13 | **Low** | `window.open(m.meetingLink, "_blank")` without `noopener,noreferrer` (reverse tabnabbing) | `client/src/page/workspace/Meetings.tsx:334` | Validate `http:`/`https:` URL and pass `"noopener,noreferrer"`. |

---

## 4. Cache & Revocation Consistency

| ID | Severity | Vulnerability | Location | Remediation |
|----|----------|---------------|----------|-------------|
| SEC-14 | **Medium** | Revoked invitations stay cached in Redis up to 300s because `tokenHash` (`select: false`) is not selected in `revokeInvitationService` | `backend/src/modules/invite/invite.service.ts:451-472` | Add `.select("+tokenHash")` when revoking so `REDIS_KEYS.INVITE_DETAILS(tokenHash)` is invalidated. |
