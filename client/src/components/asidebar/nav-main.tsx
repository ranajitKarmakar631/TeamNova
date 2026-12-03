"use client";

import {
  LucideIcon,
  Settings,
  UsersRound,
  Backpack,
  CheckCircle,
  UserRound,
  LayoutDashboard,
  Send,
  MessageSquare,
  Video,
  Lock,
} from "lucide-react";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Link, useLocation } from "react-router-dom";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { useAuthContext } from "@/context/auth-provider";
import { Permissions } from "@/constant";
import { useAllWorkspacesQuery } from "@/features/workspace";

type ItemType = {
  title: string;
  url: string;
  icon: LucideIcon;
  badge?: string;
  isActive?: boolean;
};

export function NavMain() {
  const { hasPermission } = useAuthContext();

  const canManageSettings = hasPermission(
    Permissions.MANAGE_WORKSPACE_SETTINGS
  );
  const canInviteMember = hasPermission(
    Permissions.INVITE_MEMBER
  );

  const workspaceIdFromUrl = useWorkspaceId();
  const { data: workspacesData } = useAllWorkspacesQuery();
  const fallbackWorkspaceId = workspacesData?.workspaces?.[0]?._id;
  const workspaceId = workspaceIdFromUrl || fallbackWorkspaceId || "";

  const location = useLocation();

  const pathname = location.pathname;

  const items: ItemType[] = [
    {
      title: "Dashboard",
      url: `/workspace/${workspaceId}`,
      icon: LayoutDashboard,
    },
    {
      title: "Personal",
      url: "/personal",
      icon: Lock,
      badge: "Private",
      isActive: pathname === "/personal" || pathname.endsWith("/personal"),
    },
    {
      title: "Projects",
      url: `/workspace/${workspaceId}/projects`,
      icon: Backpack,
    },
    {
      title: "Teams",
      url: `/workspace/${workspaceId}/teams`,
      icon: UsersRound  ,
    },
    {
      title: "Meetings",
      url: `/workspace/${workspaceId}/meetings`,
      icon: Video,
    },
    {
      title: "Tasks",
      url: `/workspace/${workspaceId}/tasks`,
      icon: CheckCircle,
    },
    {
      title: "Members",
      url: `/workspace/${workspaceId}/members`,
      icon: UserRound,
    },
    ...(import.meta.env.VITE_ENABLE_CHAT === "true"
      ? [
          {
            title: "Chat",
            url: `/workspace/${workspaceId}/chat`,
            icon: MessageSquare,
          },
        ]
      : []),
    ...(canInviteMember
      ? [
          {
            title: "Send Invite",
            url: `/workspace/${workspaceId}/send-invite`,
            icon: Send,
          },
        ]
      : []),
    ...(canManageSettings
      ? [
          {
            title: "Settings",
            url: `/workspace/${workspaceId}/settings`,
            icon: Settings,
          },
        ]
      : []),
  ];
  return (
    <SidebarGroup>
      <SidebarMenu>
        {items.map((item) => {
          const isActive =
            item.isActive !== undefined
              ? item.isActive
              : item.url === pathname;

          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton isActive={isActive} asChild>
                <Link
                  to={item.url}
                  className="!text-[15px] flex items-center justify-between w-full"
                >
                  <div className="flex items-center gap-2">
                    <item.icon />
                    <span>{item.title}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200/80 ml-auto group-data-[collapsible=icon]:hidden">
                      {item.badge}
                    </span>
                  )}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
