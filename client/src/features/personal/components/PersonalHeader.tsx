import React from "react";
import {
  Calendar,
  CheckCircle2,
  Bell,
  FileText,
  Lock,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface PersonalHeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onQuickCreate: (type: "todo" | "reminder" | "note") => void;
}

export const PersonalHeader: React.FC<PersonalHeaderProps> = ({
  searchQuery,
  onSearchChange,
  onQuickCreate,
}) => {
  const [popoverOpen, setPopoverOpen] = React.useState(false);

  // Formatted date pill e.g. "Sunday, Nov 22"
  const formattedDate = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  const handleSelectQuickCreate = (type: "todo" | "reminder" | "note") => {
    setPopoverOpen(false);
    onQuickCreate(type);
  };

  return (
    <div className="flex flex-col gap-4 pb-4 border-b border-slate-200/80">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Title, Badge & Subtitle */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-nova-50 text-nova-600 border border-nova-100 shadow-sm">
                <Lock className="w-5 h-5" />
              </span>
              Personal
            </h1>

            {/* Subtle Private Badge */}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Lock className="w-3 h-3 text-slate-400" />
              Private
            </span>

            {/* Date Pill */}
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white text-slate-600 border border-slate-200 shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-nova-500" />
              {formattedDate}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Your space for everyday tasks, reminders, notes and files.
          </p>
        </div>

        {/* Search Input & Quick Create Popover */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72 md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <Input
              type="text"
              placeholder="Search tasks, notes, files, reminders..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9 pr-8 h-9 text-sm bg-white border-slate-200 focus:border-nova-500 focus:ring-1 focus:ring-nova-500 rounded-lg shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                size="sm"
                className="h-9 px-3 gap-1.5 bg-nova-600 hover:bg-nova-700 text-white font-medium shadow-xs rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Quick Create</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-48 p-1.5 bg-white rounded-lg shadow-lg border border-slate-200"
            >
              <div className="flex flex-col gap-0.5 text-sm">
                <button
                  type="button"
                  onClick={() => handleSelectQuickCreate("todo")}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-left transition-colors cursor-pointer w-full"
                >
                  <CheckCircle2 className="w-4 h-4 text-indigo-500" />
                  <span>New To-Do</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectQuickCreate("reminder")}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-left transition-colors cursor-pointer w-full"
                >
                  <Bell className="w-4 h-4 text-amber-500" />
                  <span>New Reminder</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectQuickCreate("note")}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-left transition-colors cursor-pointer w-full"
                >
                  <FileText className="w-4 h-4 text-emerald-500" />
                  <span>New Note</span>
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
};
