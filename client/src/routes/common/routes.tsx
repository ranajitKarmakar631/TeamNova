import { AUTH_ROUTES, BASE_ROUTE, PROTECTED_ROUTES } from "./routePaths";
import {
  ChatPage,
  GoogleOAuthFailure,
  InviteUser,
  LandingPage,
  MeetingsPage,
  Members,
  PersonalWorkspace,
  ProjectDetails,
  Projects,
  SendInvite,
  Settings,
  SignIn,
  SignUp,
  Tasks,
  TeamDetails,
  Teams,
  WorkspaceDashboard,
} from "./lazy-pages";

export const authenticationRoutePaths = [
  { path: AUTH_ROUTES.SIGN_IN, element: <SignIn /> },
  { path: "/login", element: <SignIn /> },
  { path: AUTH_ROUTES.SIGN_UP, element: <SignUp /> },
  { path: AUTH_ROUTES.GOOGLE_OAUTH_CALLBACK, element: <GoogleOAuthFailure /> },
];

export const protectedRoutePaths = [
  { path: PROTECTED_ROUTES.WORKSPACE, element: <WorkspaceDashboard /> },
  { path: PROTECTED_ROUTES.TASKS, element: <Tasks /> },
  { path: PROTECTED_ROUTES.MEMBERS, element: <Members /> },
  { path: "/workspace/:workspaceId/member", element: <Members /> },
  { path: PROTECTED_ROUTES.SETTINGS, element: <Settings /> },
  { path: PROTECTED_ROUTES.PROJECT_DETAILS, element: <ProjectDetails /> },
  { path: PROTECTED_ROUTES.PROJECTS, element: <Projects /> },
  { path: PROTECTED_ROUTES.TEAMS, element: <Teams /> },
  { path: PROTECTED_ROUTES.TEAM_DETAILS, element: <TeamDetails /> },
  { path: PROTECTED_ROUTES.MEETINGS, element: <MeetingsPage /> },
  { path: PROTECTED_ROUTES.INVITE, element: <SendInvite /> },
  { path: PROTECTED_ROUTES.PERSONAL, element: <PersonalWorkspace /> },
  { path: PROTECTED_ROUTES.PERSONAL_DIRECT, element: <PersonalWorkspace /> },
  ...(import.meta.env.VITE_ENABLE_CHAT === "true"
    ? [{ path: PROTECTED_ROUTES.CHAT, element: <ChatPage /> }]
    : []),
];

export const baseRoutePaths = [
  { path: BASE_ROUTE.LANDING, element: <LandingPage /> },
  { path: BASE_ROUTE.LANDING_ALT, element: <LandingPage /> },
  { path: BASE_ROUTE.INVITE_URL, element: <InviteUser /> },
];
