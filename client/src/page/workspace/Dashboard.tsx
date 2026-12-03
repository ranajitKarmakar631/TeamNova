import { useMemo, useState } from "react";
import { addDays } from "date-fns";
import {
  CheckCircle2,
  Folder,
  Plus,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthContext } from "@/context/auth-provider";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { Permissions, TaskStatusEnum } from "@/constant";
import { useProjectsQuery } from "@/features/project";
import { useTasksQuery } from "@/features/task";
import { useWorkspaceMembersQuery } from "@/features/member";
import { useGetCalendarMeetingsQuery } from "@/features/meeting";
import { useNotificationsQuery } from "@/features/notification";
import CreateTaskDialog from "@/components/workspace/task/create-task-dialog";
import { PendingTasksCard } from "@/components/workspace/dashboard/pending-tasks-card";
import { ActiveProjectsCard } from "@/components/workspace/dashboard/active-projects-card";
import { UpcomingMeetingsCard } from "@/components/workspace/dashboard/upcoming-meetings-card";
import { RecentActivityCard } from "@/components/workspace/dashboard/recent-activity-card";
import { TaskSnapshotSection } from "@/components/workspace/dashboard/task-snapshot-section";

const WorkspaceDashboard = () => {
  const workspaceId = useWorkspaceId();
  const { user, workspace, hasPermission } = useAuthContext();
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);

  const canCreateTask = hasPermission(Permissions.TASK_CREATE);

  // Fetch workspace data
  const { data: projectsData, isLoading: projectsLoading, isError: projectsError } = useProjectsQuery({
    workspaceId,
    pageSize: 20,
    pageNumber: 1,
  });

  const { data: tasksData, isLoading: tasksLoading, isError: tasksError } = useTasksQuery({
    workspaceId,
    pageSize: 100,
    pageNumber: 1,
  });

  const { data: membersData, isLoading: membersLoading } =
    useWorkspaceMembersQuery(workspaceId);

  const { startIso, endIso } = useMemo(() => {
    const now = new Date();
    return {
      startIso: now.toISOString(),
      endIso: addDays(now, 7).toISOString(),
    };
  }, []);

  const { data: meetingsData, isLoading: meetingsLoading, isError: meetingsError } =
    useGetCalendarMeetingsQuery(workspaceId, startIso, endIso);

  const { data: notificationsData, isLoading: notificationsLoading } =
    useNotificationsQuery({
      workspaceId,
      page: 1,
      limit: 6,
    });

  const hasDashboardError = projectsError || tasksError || meetingsError;

  const projects = projectsData?.projects ?? [];
  const totalProjectsCount =
    projectsData?.pagination?.totalCount ?? projects.length;

  const allTasks = useMemo(() => tasksData?.tasks ?? [], [tasksData?.tasks]);
  const membersCount = membersData?.members?.length ?? 0;

  const upcomingMeetings = useMemo(() => {
    const list = meetingsData?.meetings ?? [];
    return list
      .filter((m) => m.status !== "CANCELLED" && m.status !== "COMPLETED")
      .sort(
        (a, b) =>
          new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      );
  }, [meetingsData]);

  // Filter pending tasks assigned to the current user (sorted overdue/earliest first)
  const myPendingTasks = useMemo(() => {
    const userId = user?._id;
    const pending = allTasks.filter((t) => t.status !== TaskStatusEnum.DONE);

    const assignedToMe = userId
      ? pending.filter((t) => {
          if (!t.assignedTo) return false;
          if (Array.isArray(t.assignedTo)) {
            return t.assignedTo.some((a) => a._id === userId);
          }
          return t.assignedTo._id === userId;
        })
      : pending;

    return assignedToMe.sort((a, b) => {
      const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
      const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
      return aTime - bTime;
    });
  }, [allTasks, user?._id]);

  const myOverdueCount = useMemo(() => {
    const now = new Date();
    return myPendingTasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < now
    ).length;
  }, [myPendingTasks]);

  const notifications = notificationsData?.notifications ?? [];

  return (
    <main className="flex flex-1 flex-col py-4 md:pt-3 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Workspace home
            </h1>
            {workspace?.name && (
              <span className="inline-flex items-center rounded-full border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {workspace.name}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Focus on today&apos;s tasks, active projects, and upcoming meetings
          </p>
        </div>

        {canCreateTask && (
          <Button
            onClick={() => setIsCreateTaskOpen(true)}
            className="gap-1.5 bg-[#0d7a4a] hover:bg-[#0a633c] text-white shadow-sm self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>New task</span>
          </Button>
        )}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active projects */}
        <div className="rounded-xl border bg-card p-5 shadow-xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Active projects
            </p>
            <p className="text-2xl font-bold tracking-tight text-foreground mt-1 tabular-nums">
              {projectsLoading ? "—" : totalProjectsCount}
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Folder className="h-4 w-4" />
          </div>
        </div>

        {/* My pending tasks */}
        <div className="rounded-xl border bg-card p-5 shadow-xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              My pending tasks
            </p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {tasksLoading ? "—" : myPendingTasks.length}
              </span>
              {!tasksLoading && myOverdueCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/40">
                  {myOverdueCount} overdue
                </span>
              )}
            </div>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>

        {/* Team members */}
        <div className="rounded-xl border bg-card p-5 shadow-xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Team members
            </p>
            <p className="text-2xl font-bold tracking-tight text-foreground mt-1 tabular-nums">
              {membersLoading ? "—" : membersCount}
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Users className="h-4 w-4" />
          </div>
        </div>

        {/* Upcoming meetings */}
        <div className="rounded-xl border bg-card p-5 shadow-xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Upcoming meetings
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {meetingsLoading ? "—" : upcomingMeetings.length}
              </span>
              <span className="text-[11px] text-muted-foreground">
                next 7 days
              </span>
            </div>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Video className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Main Content 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-5">
          <PendingTasksCard
            workspaceId={workspaceId}
            tasks={myPendingTasks}
            isLoading={tasksLoading}
          />
          <ActiveProjectsCard
            workspaceId={workspaceId}
            projects={projects}
            tasks={allTasks}
            isLoading={projectsLoading}
          />
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-5">
          <UpcomingMeetingsCard
            workspaceId={workspaceId}
            meetings={upcomingMeetings}
            isLoading={meetingsLoading}
          />
          <RecentActivityCard
            notifications={notifications}
            recentTasks={allTasks}
            isLoading={notificationsLoading || tasksLoading}
          />
        </div>
      </div>

      {hasDashboardError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          Some dashboard data failed to load. Please refresh to try again.
        </div>
      )}

      {/* Bottom Task Snapshot Section */}
      <TaskSnapshotSection tasks={allTasks} isLoading={tasksLoading} />

      {/* Create Task Dialog triggered by "+ New task" */}
      <CreateTaskDialog
        open={isCreateTaskOpen}
        onOpenChange={setIsCreateTaskOpen}
      />
    </main>
  );
};

export default WorkspaceDashboard;
