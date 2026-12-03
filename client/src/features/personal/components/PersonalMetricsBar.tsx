import React from "react";
import {
  Bell,
  CheckCircle2,
  FileText,
  Paperclip,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonalMetrics } from "../types/personal.types";

interface PersonalMetricsBarProps {
  metrics: PersonalMetrics;
  onQuickCreate: (type: "todo" | "reminder" | "note") => void;
}

export const PersonalMetricsBar: React.FC<PersonalMetricsBarProps> = ({
  metrics,
  onQuickCreate,
}) => {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-1">
      {/* 4 Compact Stat Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200/80 shadow-2xs">
          <div className="p-1 rounded bg-indigo-50 text-indigo-600">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-slate-500 font-medium">To-Dos</span>
            <span className="text-sm font-semibold text-slate-800">
              {metrics.activeTodos}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200/80 shadow-2xs">
          <div className="p-1 rounded bg-amber-50 text-amber-600">
            <Bell className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-slate-500 font-medium">Reminders</span>
            <span className="text-sm font-semibold text-slate-800">
              {metrics.reminders}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200/80 shadow-2xs">
          <div className="p-1 rounded bg-emerald-50 text-emerald-600">
            <FileText className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-slate-500 font-medium">Total Notes</span>
            <span className="text-sm font-semibold text-slate-800">
              {metrics.totalNotes}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200/80 shadow-2xs">
          <div className="p-1 rounded bg-sky-50 text-sky-600">
            <Paperclip className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-slate-500 font-medium">Files</span>
            <span className="text-sm font-semibold text-slate-800">
              {metrics.attachments}
            </span>
          </div>
        </div>
      </div>

      {/* 3 Quick-Action Buttons */}
      <div className="flex items-center gap-2 self-start md:self-auto">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onQuickCreate("todo")}
          className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border-slate-200 shadow-2xs rounded-lg gap-1.5"
        >
          <Plus className="w-3.5 h-3.5 text-indigo-500" />
          New To-Do
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onQuickCreate("note")}
          className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border-slate-200 shadow-2xs rounded-lg gap-1.5"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-500" />
          New Note
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onQuickCreate("reminder")}
          className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border-slate-200 shadow-2xs rounded-lg gap-1.5"
        >
          <Plus className="w-3.5 h-3.5 text-amber-500" />
          New Reminder
        </Button>
      </div>
    </div>
  );
};
