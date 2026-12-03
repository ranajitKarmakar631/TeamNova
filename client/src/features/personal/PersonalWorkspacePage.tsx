import { useState, useRef } from "react";
import { Loader2 } from "lucide-react";
import { usePersonalOverviewQuery } from "./hooks/use-personal";
import { PersonalHeader } from "./components/PersonalHeader";
import { PersonalMetricsBar } from "./components/PersonalMetricsBar";
import {
  PersonalTodosColumn,
  PersonalTodosColumnRef,
} from "./components/PersonalTodosColumn";
import {
  PersonalNotesColumn,
  PersonalNotesColumnRef,
} from "./components/PersonalNotesColumn";
import {
  PersonalRemindersColumn,
  PersonalRemindersColumnRef,
} from "./components/PersonalRemindersColumn";

export default function PersonalWorkspacePage() {
  const [searchQuery, setSearchQuery] = useState("");

  const todosColumnRef = useRef<PersonalTodosColumnRef>(null);
  const notesColumnRef = useRef<PersonalNotesColumnRef>(null);
  const remindersColumnRef = useRef<PersonalRemindersColumnRef>(null);

  const { data, isLoading, isError, error, refetch } =
    usePersonalOverviewQuery();

  const handleQuickCreate = (type: "todo" | "reminder" | "note") => {
    if (type === "todo") {
      todosColumnRef.current?.focusInput();
    } else if (type === "note") {
      notesColumnRef.current?.expandComposer();
    } else if (type === "reminder") {
      remindersColumnRef.current?.openAddForm();
    }
  };

  const overview = data?.overview;

  const computedMetrics = {
    activeTodos: overview?.metrics?.activeTodos ?? overview?.todos.length ?? 0,
    reminders:
      overview?.metrics?.reminders ??
      overview?.reminders.filter((r) => !r.dismissed).length ??
      0,
    totalNotes:
      overview?.metrics?.totalNotes ??
      (overview?.pinnedNotes.length || 0) + (overview?.otherNotes.length || 0),
    attachments:
      overview?.metrics?.attachments ??
      ((overview?.pinnedNotes || []).filter((n) => n.attachment?.url).length +
        (overview?.otherNotes || []).filter((n) => n.attachment?.url).length),
  };

  return (
    <div className="w-full flex flex-col gap-5 max-w-[1720px] mx-auto pb-10">
      {/* 1. Header Bar */}
      <PersonalHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onQuickCreate={handleQuickCreate}
      />

      {/* 2. Compact Metrics & Quick Action Row */}
      <PersonalMetricsBar
        metrics={computedMetrics}
        onQuickCreate={handleQuickCreate}
      />

      {/* 3. Main Content: Responsive 3-Column Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-nova-600" />
          <p className="text-sm font-medium">Loading your personal workspace...</p>
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-center">
          <p className="text-sm font-medium text-rose-600">
            Failed to load personal workspace
          </p>
          <p className="text-xs text-slate-500 max-w-md">
            {(error as any)?.response?.data?.message ||
              "An error occurred while connecting to the personal workspace service."}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-nova-600 text-white hover:bg-nova-700 transition-colors shadow-2xs"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-5 items-start">
          {/* Left Column: Google Tasks-Style To-Dos */}
          <div className="md:col-span-1 xl:col-span-4">
            <PersonalTodosColumn
              ref={todosColumnRef}
              todos={overview?.todos || []}
              completedTodos={overview?.completedTodos || []}
              searchQuery={searchQuery}
            />
          </div>

          {/* Middle Column: Google Keep-Style Visual Notes Board */}
          <div className="md:col-span-1 xl:col-span-5">
            <PersonalNotesColumn
              ref={notesColumnRef}
              pinnedNotes={overview?.pinnedNotes || []}
              otherNotes={overview?.otherNotes || []}
              searchQuery={searchQuery}
            />
          </div>

          {/* Right Column: Smart Reminders Panel */}
          <div className="md:col-span-2 xl:col-span-3">
            <PersonalRemindersColumn
              ref={remindersColumnRef}
              reminders={overview?.reminders || []}
              searchQuery={searchQuery}
            />
          </div>
        </div>
      )}
    </div>
  );
}
