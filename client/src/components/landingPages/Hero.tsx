import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Star,
  CheckCircle2,
  Sparkles,
  Layers,
  Search,
  Filter,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HeroProps, MockKanbanTask } from "./types";
import {
  mockKanbanColumns,
  mockKanbanTasks as initialTasks,
} from "./mockData";
import { cn } from "@/lib/utils";

export default function Hero({
  onGetStartedClick,
  onExploreClick,
  className,
}: HeroProps) {
  const [tasks, setTasks] = useState<MockKanbanTask[]>(initialTasks);
  const [selectedPriority, setSelectedPriority] = useState<string>("ALL");
  const [activeTaskId, setActiveTaskId] = useState<string | null>("task-3");

  const filteredTasks = tasks.filter((task) => {
    if (selectedPriority === "ALL") return true;
    return task.priority === selectedPriority;
  });

  const handleQuickAdd = () => {
    const newTask: MockKanbanTask = {
      id: `task-${Date.now()}`,
      title: "Automate CI/CD Pipeline Checks",
      priority: "HIGH",
      tag: "DevOps",
      assignee: { name: "You", initials: "YO" },
      columnId: "in_progress",
    };
    setTasks((prev) => [newTask, ...prev]);
    setActiveTaskId(newTask.id);
  };

  return (
    <section
      className={cn(
        "relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-32 bg-gradient-to-b from-background via-muted/20 to-background",
        className
      )}
    >
      {/* Background Decorative Ambient Gradients */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-primary/5 blur-[120px] rounded-full pointer-events-none"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        {/* Value Proposition Header */}
        <div className="text-center max-w-3xl mx-auto space-y-6">
          {/* Announcement Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium bg-muted/80 text-foreground border border-border/80 shadow-sm backdrop-blur">
            <Sparkles className="size-3.5 text-primary" />
            <span className="font-semibold">TaskNova 2.0</span>
            <span className="text-muted-foreground">•</span>
            <span className="text-muted-foreground">
              Unified Sprint &amp; Meeting Intelligence
            </span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-[1.12]">
            Orchestrate Projects. <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-foreground via-foreground/90 to-muted-foreground bg-clip-text text-transparent">
              Accelerate Delivery.
            </span>{" "}
            Empower Teams.
          </h1>

          {/* Subtitle */}
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            The modern SaaS workspace uniting agile Kanban boards, meeting
            agendas, and role-governed workflows. Designed for high-velocity
            teams who build fast.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              size="lg"
              className="w-full sm:w-auto h-12 px-7 text-base font-semibold shadow-md gap-2"
              asChild
            >
              <Link to="/sign-up" onClick={onGetStartedClick}>
                Get Started Free
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full sm:w-auto h-12 px-7 text-base font-semibold"
              asChild
            >
              <a href="#preview" onClick={onExploreClick}>
                Explore Live Demo
              </a>
            </Button>
          </div>

          {/* Social Proof Trust Callout */}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              {[...Array(5)].map((_, i) => (
                <Star
                  key={i}
                  className="size-4 fill-amber-400 text-amber-400"
                />
              ))}
              <span className="font-medium text-foreground ml-1">4.9/5</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="size-4 text-green-500" />
              <span>10,000+ teams worldwide</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="size-4 text-green-500" />
              <span>No credit card required</span>
            </div>
          </div>
        </div>

        {/* High-Fidelity Interactive Kanban Product Mockup */}
        <div id="preview" className="mt-14 sm:mt-20 scroll-mt-24">
          <div className="rounded-2xl border border-border/80 bg-card/80 shadow-2xl backdrop-blur-xl overflow-hidden ring-1 ring-border/50">
            {/* macOS Window Title Bar */}
            <div className="px-4 py-3 bg-muted/60 border-b border-border/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="size-3 rounded-full bg-red-400/90" />
                <div className="size-3 rounded-full bg-amber-400/90" />
                <div className="size-3 rounded-full bg-emerald-400/90" />
              </div>
              <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-md bg-background/80 text-xs text-muted-foreground border border-border/60 font-mono">
                <Search className="size-3" />
                <span>tasknova.io/workspace/apollo-mission</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground hidden sm:inline">
                  Interactive Preview
                </span>
                <span className="size-2 rounded-full bg-green-500 animate-pulse" />
              </div>
            </div>

            {/* Board Navigation Bar */}
            <div className="px-4 sm:px-6 py-3 border-b border-border/60 bg-card/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold">
                  <Layers className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    Apollo Engineering Platform
                    <Badge variant="outline" className="text-[10px] font-normal">
                      Sprint 14
                    </Badge>
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    8 days remaining in sprint cycle
                  </p>
                </div>
              </div>

              {/* Priority Filters & Actions */}
              <div className="flex items-center gap-2 text-xs">
                <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border/50">
                  <Filter className="size-3.5 text-muted-foreground ml-1" />
                  {(["ALL", "HIGH", "MEDIUM", "LOW"] as const).map((pri) => (
                    <button
                      key={pri}
                      onClick={() => setSelectedPriority(pri)}
                      className={cn(
                        "px-2 py-0.5 rounded text-[11px] font-medium transition-colors",
                        selectedPriority === pri
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {pri === "ALL" ? "All" : pri}
                    </button>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1 hidden sm:flex"
                  onClick={handleQuickAdd}
                >
                  <Plus className="size-3" />
                  Add Task
                </Button>
              </div>
            </div>

            {/* Kanban Columns Grid */}
            <div className="p-4 sm:p-6 overflow-x-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 min-w-[700px] lg:min-w-0">
                {mockKanbanColumns.map((col) => {
                  const colTasks = filteredTasks.filter(
                    (t) => t.columnId === col.id
                  );
                  return (
                    <div
                      key={col.id}
                      className="flex flex-col bg-muted/30 rounded-xl p-3 border border-border/40"
                    >
                      {/* Column Header */}
                      <div className="flex items-center justify-between pb-3 mb-2 border-b border-border/40">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "size-2 rounded-full border-2",
                              col.accentColor
                            )}
                          />
                          <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                            {col.title}
                          </span>
                        </div>
                        <Badge
                          variant="secondary"
                          className="text-[10px] h-5 px-1.5 font-mono"
                        >
                          {colTasks.length}
                        </Badge>
                      </div>

                      {/* Task Cards */}
                      <div className="space-y-2.5 flex-1 min-h-[140px]">
                        {colTasks.map((task) => {
                          const isSelected = activeTaskId === task.id;
                          return (
                            <div
                              key={task.id}
                              onClick={() => setActiveTaskId(task.id)}
                              className={cn(
                                "group p-3 rounded-lg border bg-card text-card-foreground shadow-xs transition-all cursor-pointer hover:shadow-md hover:border-primary/40",
                                isSelected
                                  ? "border-primary ring-1 ring-primary/30"
                                  : "border-border/60"
                              )}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1.5">
                                <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                  {task.tag}
                                </span>
                                <Badge
                                  variant={task.priority}
                                  className="text-[9px] px-1 py-0 h-4"
                                >
                                  {task.priority}
                                </Badge>
                              </div>
                              <p className="text-xs font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                {task.title}
                              </p>
                              <div className="mt-2.5 pt-2 border-t border-border/30 flex items-center justify-between">
                                <span className="text-[10px] text-muted-foreground">
                                  TaskNova #{task.id.replace("task-", "")}
                                </span>
                                <div className="size-5 rounded-full bg-primary/10 text-primary font-bold text-[9px] flex items-center justify-center border border-primary/20">
                                  {task.assignee.initials}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {colTasks.length === 0 && (
                          <div className="h-full flex items-center justify-center p-4 border border-dashed border-border/60 rounded-lg text-muted-foreground text-xs">
                            No tasks
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
