import React, { useState, useEffect, useRef } from "react";
import {
  Check,
  CheckSquare,
  Download,
  FileText,
  Loader2,
  Paperclip,
  Pin,
  Plus,
  Table as TableIcon,
  Trash2,
  X,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ChecklistItem,
  NoteAttachment,
  NoteColorType,
  PersonalNote,
} from "../types/personal.types";
import {
  useDeleteNoteMutation,
  useUpdateNoteMutation,
} from "../hooks/use-personal";

interface NoteEditorDrawerProps {
  note: PersonalNote | null;
  isOpen: boolean;
  onClose: () => void;
}

export const NOTE_COLOR_MAP: Record<
  NoteColorType,
  { label: string; swatch: string; bg: string; border: string; text: string }
> = {
  white: {
    label: "White",
    swatch: "bg-white border-slate-300",
    bg: "bg-white",
    border: "border-slate-200",
    text: "text-slate-800",
  },
  amber: {
    label: "Amber",
    swatch: "bg-[#FEF3C7] border-amber-300",
    bg: "bg-[#FFFDF5]",
    border: "border-amber-200",
    text: "text-amber-950",
  },
  emerald: {
    label: "Emerald",
    swatch: "bg-[#D1FAE5] border-emerald-300",
    bg: "bg-[#F4FBF6]",
    border: "border-emerald-200",
    text: "text-emerald-950",
  },
  sky: {
    label: "Sky",
    swatch: "bg-[#E0F2FE] border-sky-300",
    bg: "bg-[#F3FAFE]",
    border: "border-sky-200",
    text: "text-sky-950",
  },
  violet: {
    label: "Violet",
    swatch: "bg-[#EDE9FE] border-violet-300",
    bg: "bg-[#F8F6FF]",
    border: "border-violet-200",
    text: "text-violet-950",
  },
  rose: {
    label: "Rose",
    swatch: "bg-[#FFE4E6] border-rose-300",
    bg: "bg-[#FFF5F6]",
    border: "border-rose-200",
    text: "text-rose-950",
  },
};

export const NoteEditorDrawer: React.FC<NoteEditorDrawerProps> = ({
  note,
  isOpen,
  onClose,
}) => {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [color, setColor] = useState<NoteColorType>("white");
  const [pinned, setPinned] = useState(false);
  const [isChecklist, setIsChecklist] = useState(false);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [attachment, setAttachment] = useState<NoteAttachment | null>(null);
  const [newChecklistText, setNewChecklistText] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const updateNoteMutation = useUpdateNoteMutation();
  const deleteNoteMutation = useDeleteNoteMutation();

  // Populate state when note changes
  useEffect(() => {
    if (note) {
      setTitle(note.title || "");
      setBody(note.body || "");
      setColor(note.color || "white");
      setPinned(note.pinned || false);
      setIsChecklist(note.isChecklist || false);
      setChecklist(note.checklist || []);
      setAttachment(note.attachment || null);
      setSaveStatus("idle");
    }
  }, [note]);

  // Debounced Autosave Trigger
  const triggerAutosave = (
    nextFields: Partial<{
      title: string;
      body: string;
      color: NoteColorType;
      pinned: boolean;
      isChecklist: boolean;
      checklist: ChecklistItem[];
      attachment: NoteAttachment | null;
    }>
  ) => {
    if (!note) return;

    setSaveStatus("saving");

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      updateNoteMutation.mutate(
        {
          id: note._id,
          data: nextFields,
        },
        {
          onSuccess: () => {
            setSaveStatus("saved");
            setTimeout(() => setSaveStatus("idle"), 2000);
          },
          onError: () => {
            setSaveStatus("idle");
          },
        }
      );
    }, 600);
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    triggerAutosave({ title: val });
  };

  const handleBodyChange = (val: string) => {
    setBody(val);
    triggerAutosave({ body: val });
  };

  const handleColorChange = (newColor: NoteColorType) => {
    setColor(newColor);
    triggerAutosave({ color: newColor });
  };

  const handleTogglePin = () => {
    const nextPinned = !pinned;
    setPinned(nextPinned);
    triggerAutosave({ pinned: nextPinned });
  };

  const handleToggleChecklistItem = (index: number) => {
    const updated = checklist.map((item, i) =>
      i === index ? { ...item, done: !item.done } : item
    );
    setChecklist(updated);
    triggerAutosave({ checklist: updated });
  };

  const handleUpdateChecklistItemText = (index: number, text: string) => {
    const updated = checklist.map((item, i) =>
      i === index ? { ...item, text } : item
    );
    setChecklist(updated);
    triggerAutosave({ checklist: updated });
  };

  const handleDeleteChecklistItem = (index: number) => {
    const updated = checklist.filter((_, i) => i !== index);
    setChecklist(updated);
    triggerAutosave({ checklist: updated });
  };

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistText.trim()) return;

    const updated = [...checklist, { text: newChecklistText.trim(), done: false }];
    setChecklist(updated);
    setNewChecklistText("");
    triggerAutosave({ checklist: updated });
  };

  const handleToggleMode = () => {
    const nextIsChecklist = !isChecklist;
    setIsChecklist(nextIsChecklist);

    if (nextIsChecklist && checklist.length === 0 && body.trim()) {
      // Convert lines of body into checklist
      const lines = body
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const items = lines.map((line) => ({
        text: line.replace(/^[-*•]\s*/, ""),
        done: false,
      }));
      setChecklist(items);
      triggerAutosave({ isChecklist: nextIsChecklist, checklist: items });
    } else {
      triggerAutosave({ isChecklist: nextIsChecklist });
    }
  };

  // Rich-text formatting toolbar actions (inserts markdown tokens around selection)
  const applyFormat = (prefix: string, suffix: string = prefix) => {
    if (!textareaRef.current) return;
    const el = textareaRef.current;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const text = el.value;

    const before = text.substring(0, start);
    const selected = text.substring(start, end);
    const after = text.substring(end);

    const replacement = `${prefix}${selected || "text"}${suffix}`;
    const nextText = `${before}${replacement}${after}`;

    setBody(nextText);
    triggerAutosave({ body: nextText });

    setTimeout(() => {
      el.focus();
      el.setSelectionRange(
        start + prefix.length,
        start + prefix.length + (selected ? selected.length : 4)
      );
    }, 0);
  };

  // Handle file attachment
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target?.result as string;
      const newAttachment: NoteAttachment = {
        name: file.name,
        url,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        mimeType: file.type || "application/octet-stream",
      };

      setAttachment(newAttachment);
      triggerAutosave({ attachment: newAttachment });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAttachment = () => {
    setAttachment(null);
    triggerAutosave({ attachment: null });
  };

  const activeColor = NOTE_COLOR_MAP[color] || NOTE_COLOR_MAP.white;

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className={`w-full sm:max-w-xl md:max-w-2xl p-0 flex flex-col h-full ${activeColor.bg} ${activeColor.text} border-l shadow-2xl transition-colors duration-200`}
      >
        {/* Drawer Header */}
        <SheetHeader className="px-6 py-4 border-b border-slate-200/80 shrink-0">
          <div className="flex items-center justify-between gap-3">
            {/* Title Input */}
            <Input
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Note Title"
              className="text-lg font-bold bg-transparent border-none shadow-none px-0 focus-visible:ring-0 placeholder:text-slate-400"
            />

            {/* Header Right Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Autosave Status Pill */}
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium text-slate-500 bg-white/70 border border-slate-200/60 shadow-2xs">
                {saveStatus === "saving" && (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin text-nova-600" />
                    <span>Saving...</span>
                  </>
                )}
                {saveStatus === "saved" && (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700">Saved</span>
                  </>
                )}
                {saveStatus === "idle" && <span>Autosaved</span>}
              </div>

              {/* Pin Toggle */}
              <button
                type="button"
                onClick={handleTogglePin}
                title={pinned ? "Unpin note" : "Pin note"}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  pinned
                    ? "bg-amber-100 border-amber-300 text-amber-800"
                    : "bg-white/80 border-slate-200 text-slate-500 hover:text-slate-800"
                }`}
              >
                <Pin className={`w-4 h-4 ${pinned ? "fill-amber-500" : ""}`} />
              </button>

              {/* Close Drawer Button */}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg border border-slate-200 bg-white/80 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Color Swatches and Mode Toggles */}
          <div className="flex items-center justify-between pt-2">
            {/* Color Swatches */}
            <div className="flex items-center gap-1.5">
              {(Object.keys(NOTE_COLOR_MAP) as NoteColorType[]).map((cKey) => {
                const c = NOTE_COLOR_MAP[cKey];
                const isSelected = color === cKey;
                return (
                  <button
                    key={cKey}
                    type="button"
                    onClick={() => handleColorChange(cKey)}
                    title={c.label}
                    className={`w-5 h-5 rounded-full border transition-all cursor-pointer ${
                      c.swatch
                    } ${
                      isSelected
                        ? "ring-2 ring-nova-500 ring-offset-1 scale-110"
                        : "hover:scale-105"
                    }`}
                  />
                );
              })}
            </div>

            {/* Checklist Mode Toggle */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleMode}
              className="h-7 px-2.5 text-xs bg-white/80 border-slate-200 text-slate-700 hover:bg-white gap-1.5 shadow-2xs"
            >
              <CheckSquare className="w-3.5 h-3.5 text-nova-600" />
              {isChecklist ? "Switch to Text" : "Switch to Checklist"}
            </Button>
          </div>
        </SheetHeader>

        {/* Formatting Toolbar */}
        {!isChecklist && (
          <div className="flex items-center gap-1 px-6 py-2 border-b border-slate-200/60 bg-white/40 overflow-x-auto text-xs text-slate-600">
            <button
              type="button"
              onClick={() => applyFormat("# ", "")}
              title="Heading 1"
              className="px-2 py-1 rounded hover:bg-white font-bold transition-colors"
            >
              H1
            </button>
            <button
              type="button"
              onClick={() => applyFormat("## ", "")}
              title="Heading 2"
              className="px-2 py-1 rounded hover:bg-white font-bold transition-colors"
            >
              H2
            </button>
            <div className="w-[1px] h-4 bg-slate-300 mx-1" />
            <button
              type="button"
              onClick={() => applyFormat("**", "**")}
              title="Bold"
              className="px-2 py-1 rounded hover:bg-white font-bold transition-colors"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => applyFormat("*", "*")}
              title="Italic"
              className="px-2 py-1 rounded hover:bg-white italic transition-colors font-serif"
            >
              I
            </button>
            <button
              type="button"
              onClick={() => applyFormat("<u>", "</u>")}
              title="Underline"
              className="px-2 py-1 rounded hover:bg-white underline transition-colors"
            >
              U
            </button>
            <div className="w-[1px] h-4 bg-slate-300 mx-1" />
            <button
              type="button"
              onClick={() => applyFormat("- ", "")}
              title="Bulleted List"
              className="px-2 py-1 rounded hover:bg-white transition-colors"
            >
              • List
            </button>
            <button
              type="button"
              onClick={() => applyFormat("1. ", "")}
              title="Numbered List"
              className="px-2 py-1 rounded hover:bg-white transition-colors"
            >
              1. List
            </button>
            <button
              type="button"
              onClick={() => applyFormat("```\n", "\n```")}
              title="Code Block"
              className="px-2 py-1 rounded hover:bg-white font-mono transition-colors"
            >
              &lt;/&gt;
            </button>
            <div className="w-[1px] h-4 bg-slate-300 mx-1" />
            <button
              type="button"
              onClick={() =>
                applyFormat(
                  "\n| Column 1 | Column 2 |\n| -------- | -------- |\n| Value 1  | Value 2  |\n",
                  ""
                )
              }
              title="Insert Table"
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white transition-colors"
            >
              <TableIcon className="w-3.5 h-3.5 text-slate-700" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => applyFormat("- [ ] ", "")}
              title="Insert Checklist item"
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5 text-nova-600" />
              <span>Checklist</span>
            </button>
            <div className="w-[1px] h-4 bg-slate-300 mx-1" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach File"
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white transition-colors"
            >
              <Paperclip className="w-3.5 h-3.5 text-nova-600" />
              <span>Attach</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        )}

        {/* Note Content Area */}
        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4">
          {isChecklist ? (
            /* Interactive Checklist Builder */
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-1.5">
                {checklist.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 group p-1 rounded hover:bg-white/50"
                  >
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => handleToggleChecklistItem(idx)}
                      className="w-4 h-4 rounded text-nova-600 border-slate-300 focus:ring-nova-500 cursor-pointer"
                    />
                    <Input
                      type="text"
                      value={item.text}
                      onChange={(e) =>
                        handleUpdateChecklistItemText(idx, e.target.value)
                      }
                      className={`flex-1 h-7 border-none bg-transparent shadow-none px-1 text-sm focus-visible:ring-0 ${
                        item.done ? "line-through text-slate-400" : "text-slate-800"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteChecklistItem(idx)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add checklist item */}
              <form onSubmit={handleAddChecklistItem} className="flex items-center gap-2 pt-2">
                <Plus className="w-4 h-4 text-slate-400" />
                <Input
                  type="text"
                  placeholder="List item..."
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  className="h-8 text-sm bg-white/70 border-slate-200"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-8 px-3 text-xs bg-nova-600 hover:bg-nova-700 text-white"
                >
                  Add
                </Button>
              </form>
            </div>
          ) : (
            /* Distraction-Free Rich Textarea */
            <textarea
              ref={textareaRef}
              value={body}
              onChange={(e) => handleBodyChange(e.target.value)}
              placeholder="Write your note in plain text or markdown..."
              className="w-full flex-1 min-h-[300px] p-2 bg-transparent border-none resize-none focus:outline-none text-sm leading-relaxed placeholder:text-slate-400"
            />
          )}

          {/* Attachment Preview Chip */}
          {attachment && attachment.url && (
            <div className="mt-4 p-3 rounded-lg border border-slate-200 bg-white shadow-2xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-md bg-nova-50 text-nova-600 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-slate-800 truncate">
                    {attachment.name}
                  </span>
                  <span className="text-xs text-slate-400">
                    {attachment.size} • {attachment.mimeType}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={attachment.url}
                  download={attachment.name}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 transition-colors"
                  title="Download attachment"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={handleRemoveAttachment}
                  className="p-1.5 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                  title="Remove attachment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200/80 bg-white/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">
              {note?.updatedAt
                ? `Last edited ${new Intl.DateTimeFormat("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(note.updatedAt))}`
                : "Edited just now"}
            </span>

            <button
              type="button"
              onClick={() => {
                if (note?._id) {
                  deleteNoteMutation.mutate(note._id);
                  onClose();
                }
              }}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete note"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>

          <Button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-2xs"
          >
            Done
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
