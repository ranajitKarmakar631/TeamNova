import { useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  FolderKanban,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Users2,
} from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMemberDetailsQuery } from "@/features/member";
import { getAvatarColor, getAvatarFallbackText } from "@/lib/helper";
import { TaskStatusEnum } from "@/constant";

interface MemberDetailDrawerProps {
  workspaceId: string;
  memberId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function MemberDetailDrawer({
  workspaceId,
  memberId,
  open,
  onOpenChange,
}: MemberDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [copied, setCopied] = useState<boolean>(false);

  const { data, isPending, isError, error, refetch } = useMemberDetailsQuery(
    workspaceId,
    open ? memberId : null
  );

  const member = data?.member;
  const user = member?.user;
  const workspace = data?.workspace;
  const projects = data?.projects?.items || [];
  const projectCount = data?.projects?.count ?? 0;
  const teams = data?.teams?.items || [];
  const teamCount = data?.teams?.count ?? 0;
  const tasks = data?.tasks;
  const completedTasks = tasks?.completedTasks || [];
  const completedCount = tasks?.completedCount ?? 0;
  const totalTasks = tasks?.totalCount ?? 0;
  const completionRate = tasks?.completionRate ?? 0;

  const name = user?.name || "Workspace Member";
  const email = user?.email || "";
  const profilePicture = user?.profilePicture || "";
  const initials = getAvatarFallbackText(name);
  const avatarColor = getAvatarColor(name);
  const roleName = (typeof member?.role === "object" ? member.role.name : member?.role) || "EMPLOYEE";

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formattedJoinedDate = member?.joinedAt
    ? (() => {
        try {
          return format(new Date(member.joinedAt), "PPP");
        } catch {
          return null;
        }
      })()
    : null;

  const formattedWorkspaceCreated = workspace?.createdAt
    ? (() => {
        try {
          return format(new Date(workspace.createdAt), "PPP");
        } catch {
          return null;
        }
      })()
    : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="sm:max-w-xl md:max-w-2xl w-full p-0 flex flex-col h-full gap-0 bg-background overflow-hidden"
      >
        {/* Drawer Header */}
        <SheetHeader className="px-6 py-5 border-b bg-muted/20 flex-shrink-0 text-left space-y-3">
          <div className="flex items-start justify-between gap-4 pr-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-14 w-14 border-2 border-background shadow-sm">
                <AvatarImage src={profilePicture} alt={name} />
                <AvatarFallback className={`${avatarColor} text-base font-semibold`}>
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <SheetTitle className="text-xl font-bold leading-tight">
                    {name}
                  </SheetTitle>
                  <Badge
                    variant="secondary"
                    className="capitalize font-semibold text-xs tracking-wide px-2.5 py-0.5 border"
                  >
                    <ShieldCheck className="w-3 h-3 mr-1 text-primary" />
                    {roleName.toLowerCase()}
                  </Badge>
                </div>
                {email && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-muted-foreground/70" />
                    <span>{email}</span>
                  </p>
                )}
                {formattedJoinedDate && (
                  <p className="text-xs text-muted-foreground/80 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-muted-foreground/70" />
                    <span>Joined {formattedJoinedDate}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
          <SheetDescription className="sr-only">
            Member profile and workspace activity details for {name}
          </SheetDescription>
        </SheetHeader>

        {/* Content Body */}
        {isPending ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading member details...</p>
          </div>
        ) : isError ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-destructive" />
            <h4 className="text-sm font-semibold">Failed to load member details</h4>
            <p className="text-xs text-muted-foreground max-w-sm">
              {(error as any)?.response?.data?.message ||
                (error as any)?.message ||
                "Could not retrieve member information. Please try again."}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="gap-1.5 text-xs h-8"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-3 gap-2.5 p-4 border-b bg-muted/10 flex-shrink-0">
              {/* Projects Metric */}
              <div
                onClick={() => setActiveTab("projects")}
                className="cursor-pointer bg-card hover:bg-accent/40 transition-colors border rounded-xl p-3 flex flex-col justify-between shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Projects
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
                    <FolderKanban className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-xl font-bold tracking-tight text-foreground">
                    {projectCount}
                  </span>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {projectCount === 1 ? "1 Project" : `${projectCount} Projects`}
                  </p>
                </div>
              </div>

              {/* Teams Metric */}
              <div
                onClick={() => setActiveTab("teams")}
                className="cursor-pointer bg-card hover:bg-accent/40 transition-colors border rounded-xl p-3 flex flex-col justify-between shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Teams
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
                    <Users2 className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-xl font-bold tracking-tight text-foreground">
                    {teamCount}
                  </span>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {teamCount === 1 ? "1 Team" : `${teamCount} Teams`}
                  </p>
                </div>
              </div>

              {/* Tasks Metric */}
              <div
                onClick={() => setActiveTab("tasks")}
                className="cursor-pointer bg-card hover:bg-accent/40 transition-colors border rounded-xl p-3 flex flex-col justify-between shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Completed
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="mt-2">
                  <div className="flex items-baseline gap-1">
                    <span className="text-xl font-bold tracking-tight text-foreground">
                      {completedCount}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      / {totalTasks}
                    </span>
                  </div>
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium truncate">
                    {completionRate}% completed
                  </p>
                </div>
              </div>
            </div>

            {/* Tabs for details */}
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="px-5 pt-3 pb-2 border-b flex-shrink-0 bg-background">
                <TabsList className="w-full grid grid-cols-4 h-9">
                  <TabsTrigger value="overview" className="text-xs">
                    Overview
                  </TabsTrigger>
                  <TabsTrigger value="projects" className="text-xs">
                    Projects ({projectCount})
                  </TabsTrigger>
                  <TabsTrigger value="teams" className="text-xs">
                    Teams ({teamCount})
                  </TabsTrigger>
                  <TabsTrigger value="tasks" className="text-xs">
                    Tasks ({completedCount})
                  </TabsTrigger>
                </TabsList>
              </div>

              <ScrollArea className="flex-1 p-5">
                {/* 1. OVERVIEW TAB */}
                <TabsContent value="overview" className="mt-0 space-y-4">
                  {/* Workspace Details Card */}
                  <div className="rounded-xl border bg-card p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">
                            Workspace Details
                          </h4>
                          <p className="text-[11px] text-muted-foreground">
                            Current workspace membership
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[11px] capitalize">
                        {roleName.toLowerCase()}
                      </Badge>
                    </div>

                    <Separator />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="text-[11px] text-muted-foreground block">
                          Workspace Name
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          {workspace?.name || "TaskNova Workspace"}
                        </span>
                      </div>

                      <div>
                        <span className="text-[11px] text-muted-foreground block">
                          Workspace ID
                        </span>
                        <div className="flex items-center gap-1.5">
                          <code className="text-[11px] font-mono text-muted-foreground truncate max-w-[150px]">
                            {workspace?._id}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyId(workspace?._id || "")}
                            className="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                            title="Copy Workspace ID"
                          >
                            {copied ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>

                      {workspace?.description && (
                        <div className="sm:col-span-2">
                          <span className="text-[11px] text-muted-foreground block">
                            Description
                          </span>
                          <p className="text-xs text-foreground/90 mt-0.5 leading-relaxed">
                            {workspace.description}
                          </p>
                        </div>
                      )}

                      {workspace?.owner && (
                        <div className="sm:col-span-2 pt-1 flex items-center gap-2 text-xs text-muted-foreground">
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>
                            Workspace Owner:{" "}
                            <strong className="text-foreground font-medium">
                              {workspace.owner.name}
                            </strong>{" "}
                            ({workspace.owner.email})
                          </span>
                        </div>
                      )}

                      {formattedWorkspaceCreated && (
                        <div className="sm:col-span-2 text-xs text-muted-foreground flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>Workspace Created: {formattedWorkspaceCreated}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Task Progress & Breakdown Card */}
                  <div className="rounded-xl border bg-card p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">
                            Task Performance
                          </h4>
                          <p className="text-[11px] text-muted-foreground">
                            Completion status of assigned tasks
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {completionRate}% Done
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden flex">
                      <div
                        className="bg-emerald-500 h-2.5 transition-all duration-500"
                        style={{ width: `${completionRate}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
                        <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 block">
                          {completedCount}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Completed
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-100 dark:border-yellow-900/30">
                        <span className="text-base font-bold text-yellow-600 dark:text-yellow-400 block">
                          {tasks?.inProgressCount ?? 0}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          In Progress
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30">
                        <span className="text-base font-bold text-blue-600 dark:text-blue-400 block">
                          {tasks?.todoCount ?? 0}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          To Do / Backlog
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Summary of Projects & Teams */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Projects Mini List */}
                    <div className="rounded-xl border bg-card p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <h5 className="text-xs font-semibold flex items-center gap-1.5">
                          <FolderKanban className="w-3.5 h-3.5 text-blue-500" />
                          <span>Projects ({projectCount})</span>
                        </h5>
                        <button
                          type="button"
                          onClick={() => setActiveTab("projects")}
                          className="text-[11px] text-primary hover:underline"
                        >
                          View all
                        </button>
                      </div>
                      {projects.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-2 text-center">
                          No projects assigned
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {projects.slice(0, 3).map((p) => (
                            <div
                              key={p._id}
                              className="flex items-center justify-between text-xs p-1.5 rounded-md hover:bg-muted/50"
                            >
                              <div className="flex items-center gap-1.5 truncate">
                                <span>{p.emoji || "📊"}</span>
                                <span className="font-medium truncate">{p.name}</span>
                              </div>
                              {p.role && (
                                <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 capitalize">
                                  {p.role.toLowerCase()}
                                </Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Teams Mini List */}
                    <div className="rounded-xl border bg-card p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <h5 className="text-xs font-semibold flex items-center gap-1.5">
                          <Users2 className="w-3.5 h-3.5 text-purple-500" />
                          <span>Teams ({teamCount})</span>
                        </h5>
                        <button
                          type="button"
                          onClick={() => setActiveTab("teams")}
                          className="text-[11px] text-primary hover:underline"
                        >
                          View all
                        </button>
                      </div>
                      {teams.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-2 text-center">
                          No teams assigned
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {teams.slice(0, 3).map((t) => (
                            <div
                              key={t._id}
                              className="flex items-center justify-between text-xs p-1.5 rounded-md hover:bg-muted/50"
                            >
                              <span className="font-medium truncate">{t.name}</span>
                              <Badge
                                variant={t.status === "ACTIVE" ? "success" : "secondary"}
                                className="text-[9px] px-1.5 py-0 h-4 uppercase"
                              >
                                {t.status}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </TabsContent>

                {/* 2. PROJECTS TAB */}
                <TabsContent value="projects" className="mt-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        Associated Projects
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        {projectCount} {projectCount === 1 ? "project" : "projects"} connected to this member
                      </p>
                    </div>
                  </div>

                  {projects.length === 0 ? (
                    <div className="text-center py-12 px-4 rounded-xl border border-dashed bg-muted/10 space-y-2">
                      <FolderKanban className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                      <p className="text-xs font-medium text-foreground">No projects found</p>
                      <p className="text-[11px] text-muted-foreground max-w-xs mx-auto">
                        This member is not currently assigned to or leading any projects in this workspace.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {projects.map((project) => (
                        <div
                          key={project._id}
                          className="p-3.5 rounded-xl border bg-card hover:border-primary/40 transition-colors space-y-2 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-2xl p-1 rounded-md bg-muted/60 shrink-0">
                                {project.emoji || "📊"}
                              </span>
                              <div className="min-w-0">
                                <h5 className="text-sm font-semibold text-foreground leading-snug truncate">
                                  {project.name}
                                </h5>
                                {project.description && (
                                  <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                                    {project.description}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {project.role && (
                                <Badge variant="outline" className="text-[10px] capitalize">
                                  {project.role.toLowerCase()}
                                </Badge>
                              )}
                              <Button
                                asChild
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                title="Open project"
                              >
                                <Link to={`/workspace/${workspaceId}/project/${project._id}`}>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </Link>
                              </Button>
                            </div>
                          </div>

                          {project.team && (
                            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1 border-t">
                              <Users2 className="w-3 h-3 text-purple-500" />
                              <span>Team: </span>
                              <span className="font-medium text-foreground">
                                {project.team.name}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* 3. TEAMS TAB */}
                <TabsContent value="teams" className="mt-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        Associated Teams
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        {teamCount} {teamCount === 1 ? "team" : "teams"} connected to this member
                      </p>
                    </div>
                  </div>

                  {teams.length === 0 ? (
                    <div className="text-center py-12 px-4 rounded-xl border border-dashed bg-muted/10 space-y-2">
                      <Users2 className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                      <p className="text-xs font-medium text-foreground">No teams found</p>
                      <p className="text-[11px] text-muted-foreground max-w-xs mx-auto">
                        This member does not belong to any teams in this workspace yet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {teams.map((team) => (
                        <div
                          key={team._id}
                          className="p-3.5 rounded-xl border bg-card hover:border-purple-400/40 transition-colors space-y-2 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h5 className="text-sm font-semibold text-foreground leading-snug truncate">
                                  {team.name}
                                </h5>
                                <Badge
                                  variant={team.status === "ACTIVE" ? "success" : "secondary"}
                                  className="text-[9px] px-1.5 py-0 h-4 uppercase font-semibold"
                                >
                                  {team.status}
                                </Badge>
                                {team.role && (
                                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 capitalize">
                                    {team.role.toLowerCase()}
                                  </Badge>
                                )}
                              </div>
                              {team.description && (
                                <p className="text-xs text-muted-foreground line-clamp-1 mt-1">
                                  {team.description}
                                </p>
                              )}
                            </div>
                          </div>

                          {team.project && (
                            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1 border-t">
                              <span>Project:</span>
                              <span className="font-medium text-foreground flex items-center gap-1">
                                <span>{team.project.emoji || "📊"}</span>
                                <span>{team.project.name}</span>
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* 4. COMPLETED TASKS TAB */}
                <TabsContent value="tasks" className="mt-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        Completed Tasks
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        {completedCount} of {totalTasks} tasks completed ({completionRate}%)
                      </p>
                    </div>
                    <Badge variant={TaskStatusEnum.DONE} className="gap-1 text-xs">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{completedCount} Done</span>
                    </Badge>
                  </div>

                  {completedTasks.length === 0 ? (
                    <div className="text-center py-12 px-4 rounded-xl border border-dashed bg-muted/10 space-y-2">
                      <CheckCircle2 className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                      <p className="text-xs font-medium text-foreground">No completed tasks yet</p>
                      <p className="text-[11px] text-muted-foreground max-w-xs mx-auto">
                        Tasks completed by this member will be highlighted here once marked as done.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {completedTasks.map((task) => {
                        const dueDateStr = task.dueDate
                          ? (() => {
                              try {
                                return format(new Date(task.dueDate), "MMM d, yyyy");
                              } catch {
                                return null;
                              }
                            })()
                          : null;

                        return (
                          <div
                            key={task._id}
                            className="p-3.5 rounded-xl border bg-card hover:border-emerald-400/40 transition-colors space-y-2 shadow-2xs"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] font-mono px-1.5 py-0 h-4 bg-muted/50"
                                  >
                                    {task.taskCode}
                                  </Badge>
                                  <Badge
                                    variant={task.priority as any}
                                    className="text-[9px] px-1.5 py-0 h-4 capitalize"
                                  >
                                    {task.priority.toLowerCase()}
                                  </Badge>
                                  <Badge
                                    variant={TaskStatusEnum.DONE}
                                    className="text-[9px] px-1.5 py-0 h-4"
                                  >
                                    Done
                                  </Badge>
                                </div>
                                <h5 className="text-xs font-semibold text-foreground line-clamp-1 leading-snug">
                                  {task.title}
                                </h5>
                                {task.description && (
                                  <p className="text-[11px] text-muted-foreground line-clamp-1">
                                    {task.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1.5 border-t">
                              {task.project ? (
                                <span className="flex items-center gap-1 font-medium text-foreground truncate max-w-[200px]">
                                  <span>{task.project.emoji || "📊"}</span>
                                  <span className="truncate">{task.project.name}</span>
                                </span>
                              ) : (
                                <span>No project</span>
                              )}

                              {dueDateStr && (
                                <span className="flex items-center gap-1 text-[10px] text-muted-foreground shrink-0">
                                  <Calendar className="w-3 h-3" />
                                  <span>Due {dueDateStr}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
