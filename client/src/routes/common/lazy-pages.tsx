import { lazy } from "react";

export const LandingPage = lazy(
  () => import("@/components/landingPages")
);
export const GoogleOAuthFailure = lazy(
  () => import("@/page/auth/GoogleOAuthFailure")
);
export const SignIn = lazy(() => import("@/page/auth/Sign-in"));
export const SignUp = lazy(() => import("@/page/auth/Sign-up"));
export const WorkspaceDashboard = lazy(
  () => import("@/page/workspace/Dashboard")
);
export const Members = lazy(() => import("@/page/workspace/Members"));
export const ProjectDetails = lazy(
  () => import("@/page/workspace/ProjectDetails")
);
export const Settings = lazy(() => import("@/page/workspace/Settings"));
export const Tasks = lazy(() => import("@/page/workspace/Tasks"));
export const InviteUser = lazy(() => import("@/page/invite/InviteUser"));
export const Projects = lazy(() => import("@/page/workspace/Projects"));
export const Teams = lazy(() => import("@/page/workspace/Teams"));
export const TeamDetails = lazy(() => import("@/page/workspace/TeamDetails"));
export const SendInvite = lazy(() => import("@/page/workspace/SendInvite"));
export const ChatPage = lazy(() => import("@/chat/Page"));
export const MeetingsPage = lazy(() => import("@/page/workspace/Meetings"));
export const PersonalWorkspace = lazy(
  () => import("@/page/personal/PersonalWorkspace")
);

