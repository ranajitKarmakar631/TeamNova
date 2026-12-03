export const isAuthRoute = (pathname: string): boolean => {
  return Object.values(AUTH_ROUTES).includes(pathname);
};

export const AUTH_ROUTES = {
  SIGN_IN: "/sign-in",
  SIGN_UP: "/sign-up",
  GOOGLE_OAUTH_CALLBACK: "/google/oauth/callback",
};

export const PROTECTED_ROUTES = {
  WORKSPACE: "/workspace/:workspaceId",
  TASKS: "/workspace/:workspaceId/tasks",
  MEMBERS: "/workspace/:workspaceId/members",
  SETTINGS: "/workspace/:workspaceId/settings",
  PROJECT_DETAILS: "/workspace/:workspaceId/project/:projectId",
  CREATE_WORKSPACE: "/workspace/create/new",
  PROJECTS: '/workspace/:workspaceId/projects',
  TEAMS: "/workspace/:workspaceId/teams",
  TEAM_DETAILS: "/workspace/:workspaceId/team/:teamId",
  MEETINGS: "/workspace/:workspaceId/meetings",
  INVITE: '/workspace/:workspaceId/send-invite',
  CHAT: '/workspace/:workspaceId/chat',
  PERSONAL: "/workspace/:workspaceId/personal",
  PERSONAL_DIRECT: "/personal",
};

export const BASE_ROUTE = {
  LANDING: "/",
  LANDING_ALT: "/landing",
  INVITE_URL: "/invite/workspace/:inviteCode/join",
};
