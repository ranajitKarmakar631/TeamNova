import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ProjectType } from "@/features/project/types/project.types";
import { TaskType } from "@/features/task/types/task.types";
import { TaskStatusEnum } from "@/constant";

interface ActiveProjectsCardProps {
  workspaceId: string;
  projects: ProjectType[];
  tasks: TaskType[];
  isLoading?: boolean;
}

export function ActiveProjectsCard({
  workspaceId,
  projects,
  tasks,
  isLoading,
}: ActiveProjectsCardProps) {
  const getProjectProgress = (projectId: string) => {
    const projectTasks = tasks.filter((t) => t.project?._id === projectId);
    if (projectTasks.length === 0) return 0;
    const completed = projectTasks.filter(
      (t) => t.status === TaskStatusEnum.DONE
    ).length;
    return Math.round((completed / projectTasks.length) * 100);
  };

  return (
    <div className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            Active projects
          </h3>
          <p className="text-xs text-muted-foreground">
            Current initiatives in your scope
          </p>
        </div>
        <Link
          to={`/workspace/${workspaceId}/projects`}
          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
        >
          All projects
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          No active projects yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {projects.slice(0, 4).map((project) => {
            const pct = getProjectProgress(project._id);
            return (
              <Link
                key={project._id}
                to={`/workspace/${workspaceId}/project/${project._id}`}
                className="group rounded-xl border bg-muted/25 hover:bg-muted/50 hover:border-emerald-600/40 p-4 transition-all flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground truncate group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                    {project.name}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground tabular-nums shrink-0">
                    {pct}%
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0d7a4a] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate">
                    {project.createdBy?.name || "Workspace Lead"}
                  </span>
                  {project.updatedAt && (
                    <span className="shrink-0 tabular-nums">
                      {format(new Date(project.updatedAt), "MMM d, yyyy")}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
