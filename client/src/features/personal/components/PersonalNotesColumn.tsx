import React, {
  useState,
  useRef,
  forwardRef,
  useImperativeHandle,
  DragEvent,
} from "react";
import {
  CheckSquare,
  Download,
  FileText,
  Palette,
  Paperclip,
  Pin,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ChecklistItem,
  NoteAttachment,
  NoteColorType,
  PersonalNote,
} from "../types/personal.types";
import {
  useCreateNoteMutation,
  useDeleteNoteMutation,
  useUpdateNoteMutation,
} from "../hooks/use-personal";
import {
  NoteEditorDrawer,
  NOTE_COLOR_MAP,
} from "./NoteEditorDrawer";

interface PersonalNotesColumnProps {
  pinnedNotes: PersonalNote[];
  otherNotes: PersonalNote[];
  searchQuery: string;
}

export interface PersonalNotesColumnRef {
  expandComposer: () => void;
}

export const PersonalNotesColumn = forwardRef<
  PersonalNotesColumnRef,
  PersonalNotesColumnProps
>(({ pinnedNotes, otherNotes, searchQuery }, ref) => {
  const [filter, setFilter] = useState<
    "All Notes" | "Pinned" | "Checklists" | "Attachments"
  >("All Notes");

  // Composer expanded state
  const [isExpanded, setIsExpanded] = useState(false);
  const [composerTitle, setComposerTitle] = useState("");
  const [composerBody, setComposerBody] = useState("");
  const [composerIsChecklist, setComposerIsChecklist] = useState(false);
  const [composerChecklist, setComposerChecklist] = useState<ChecklistItem[]>([]);
  const [newChecklistInput, setNewChecklistInput] = useState("");
  const [composerColor, setComposerColor] = useState<NoteColorType>("white");
  const [composerPinned, setComposerPinned] = useState(false);
  const [composerAttachment, setComposerAttachment] = useState<NoteAttachment | null>(
    null
  );

  // Drag and drop state
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const dragCounterRef = useRef(0);

  // Note editor drawer state
  const [selectedNote, setSelectedNote] = useState<PersonalNote | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const composerTitleRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    expandComposer: () => {
      setIsExpanded(true);
      setTimeout(() => composerTitleRef.current?.focus(), 50);
    },
  }));

  const createNoteMutation = useCreateNoteMutation();
  const updateNoteMutation = useUpdateNoteMutation();
  const deleteNoteMutation = useDeleteNoteMutation();

  const handleResetComposer = () => {
    setIsExpanded(false);
    setComposerTitle("");
    setComposerBody("");
    setComposerIsChecklist(false);
    setComposerChecklist([]);
    setNewChecklistInput("");
    setComposerColor("white");
    setComposerPinned(false);
    setComposerAttachment(null);
  };

  const handleSaveComposer = () => {
    if (
      !composerTitle.trim() &&
      !composerBody.trim() &&
      composerChecklist.length === 0 &&
      !composerAttachment
    ) {
      handleResetComposer();
      return;
    }

    createNoteMutation.mutate({
      title: composerTitle.trim() || "Untitled Note",
      body: composerBody,
      isChecklist: composerIsChecklist,
      checklist: composerChecklist,
      color: composerColor,
      pinned: composerPinned,
      attachment: composerAttachment,
    });

    handleResetComposer();
  };

  const handleAddComposerChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistInput.trim()) return;
    setComposerChecklist([
      ...composerChecklist,
      { text: newChecklistInput.trim(), done: false },
    ]);
    setNewChecklistInput("");
  };

  const handleComposerFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target?.result as string;
      setComposerAttachment({
        name: file.name,
        url,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        mimeType: file.type || "application/octet-stream",
      });
      setIsExpanded(true);
    };
    reader.readAsDataURL(file);
  };

  // Drag-and-Drop file zone
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDraggingOver(true);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingOver(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        const url = event.target?.result as string;
        createNoteMutation.mutate({
          title: file.name,
          body: `Uploaded file attachment (${(file.size / 1024).toFixed(1)} KB)`,
          color: "sky",
          attachment: {
            name: file.name,
            url,
            size: `${(file.size / 1024).toFixed(1)} KB`,
            mimeType: file.type || "application/octet-stream",
          },
        });
      };
      reader.readAsDataURL(file);
    }
  };

  // Direct toggle checklist on note card
  const handleToggleCardChecklistItem = (
    note: PersonalNote,
    itemIndex: number,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const updatedChecklist = note.checklist.map((item, idx) =>
      idx === itemIndex ? { ...item, done: !item.done } : item
    );
    updateNoteMutation.mutate({
      id: note._id,
      data: { checklist: updatedChecklist },
    });
  };

  const handleCardClick = (note: PersonalNote) => {
    setSelectedNote(note);
    setIsDrawerOpen(true);
  };

  // Filter notes
  const filterFn = (note: PersonalNote) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchTitle = note.title.toLowerCase().includes(q);
      const matchBody = note.body.toLowerCase().includes(q);
      const matchChecklist = note.checklist.some((c) =>
        c.text.toLowerCase().includes(q)
      );
      const matchFile = note.attachment?.name.toLowerCase().includes(q);
      if (!matchTitle && !matchBody && !matchChecklist && !matchFile) return false;
    }

    if (filter === "Pinned") return note.pinned;
    if (filter === "Checklists") return note.isChecklist;
    if (filter === "Attachments") return !!note.attachment;
    return true;
  };

  const visiblePinned = pinnedNotes.filter(filterFn);
  const visibleOthers = otherNotes.filter(filterFn);

  const activeComposerColor = NOTE_COLOR_MAP[composerColor] || NOTE_COLOR_MAP.white;

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex flex-col bg-white rounded-xl border border-slate-200/80 shadow-2xs p-4 gap-4 h-full min-h-[500px] transition-colors ${
        isDraggingOver ? "ring-2 ring-nova-500 bg-nova-50/20" : ""
      }`}
    >
      {/* Drop Zone Visual Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-40 bg-white/90 rounded-xl flex flex-col items-center justify-center gap-2 border-2 border-dashed border-nova-500 pointer-events-none">
          <UploadCloud className="w-12 h-12 text-nova-600 animate-bounce" />
          <p className="text-base font-semibold text-slate-800">
            Drop file to create Keep card with attachment
          </p>
          <p className="text-xs text-slate-500">Supports images, docs, and PDFs</p>
        </div>
      )}

      {/* Header & Filter Pills */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-800">Keep Notes</h2>
            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
              {visiblePinned.length + visibleOthers.length}
            </span>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center p-0.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-600 overflow-x-auto">
            {(["All Notes", "Pinned", "Checklists", "Attachments"] as const).map(
              (pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setFilter(pill)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    filter === pill
                      ? "bg-white text-slate-900 shadow-2xs font-semibold"
                      : "hover:text-slate-900"
                  }`}
                >
                  {pill}
                </button>
              )
            )}
          </div>
        </div>

        {/* Expandable "Take a note..." Composer */}
        <div
          className={`rounded-xl border shadow-2xs transition-all duration-200 ${
            activeComposerColor.bg
          } ${activeComposerColor.border}`}
        >
          {!isExpanded ? (
            /* Collapsed Single-Line Bar */
            <div
              onClick={() => {
                setIsExpanded(true);
                setTimeout(() => composerTitleRef.current?.focus(), 50);
              }}
              className="flex items-center justify-between px-3.5 py-2.5 cursor-pointer text-slate-500 hover:text-slate-700"
            >
              <span className="text-sm font-medium">Take a note...</span>

              <div
                className="flex items-center gap-1 text-slate-400"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setComposerIsChecklist(true);
                    setIsExpanded(true);
                  }}
                  title="New Checklist"
                  className="p-1.5 rounded-md hover:bg-slate-200/50 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-4 h-4 text-nova-600" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach File/Image"
                  className="p-1.5 rounded-md hover:bg-slate-200/50 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <Paperclip className="w-4 h-4 text-slate-500" />
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleComposerFileUpload}
                  className="hidden"
                />
              </div>
            </div>
          ) : (
            /* Expanded Full Composer */
            <div className="p-3.5 flex flex-col gap-3">
              {/* Title & Pin */}
              <div className="flex items-center justify-between gap-2">
                <Input
                  ref={composerTitleRef}
                  type="text"
                  placeholder="Title"
                  value={composerTitle}
                  onChange={(e) => setComposerTitle(e.target.value)}
                  className="h-8 text-sm font-semibold border-none bg-transparent shadow-none px-0 focus-visible:ring-0 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setComposerPinned(!composerPinned)}
                  title={composerPinned ? "Unpin" : "Pin"}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    composerPinned
                      ? "text-amber-500 bg-amber-50"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <Pin
                    className={`w-4 h-4 ${composerPinned ? "fill-amber-400" : ""}`}
                  />
                </button>
              </div>

              {/* Body or Checklist Builder */}
              {composerIsChecklist ? (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pr-1">
                    {composerChecklist.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 text-xs text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() =>
                            setComposerChecklist(
                              composerChecklist.map((ci, i) =>
                                i === idx ? { ...ci, done: !ci.done } : ci
                              )
                            )
                          }
                          className="w-3.5 h-3.5 rounded text-nova-600 cursor-pointer"
                        />
                        <span className="flex-1 truncate">{item.text}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setComposerChecklist(
                              composerChecklist.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleAddComposerChecklistItem}
                    className="flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-slate-400" />
                    <Input
                      type="text"
                      placeholder="Add checklist item..."
                      value={newChecklistInput}
                      onChange={(e) => setNewChecklistInput(e.target.value)}
                      className="h-7 text-xs bg-white/70 border-slate-200"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      className="h-7 px-2 text-xs bg-nova-600 hover:bg-nova-700 text-white"
                    >
                      Add
                    </Button>
                  </form>
                </div>
              ) : (
                <textarea
                  placeholder="Take a note..."
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                  rows={3}
                  className="w-full text-xs bg-transparent border-none resize-none focus:outline-none placeholder:text-slate-400 text-slate-700 leading-relaxed"
                />
              )}

              {/* Attachment Preview Chip */}
              {composerAttachment && (
                <div className="flex items-center justify-between p-2 rounded-lg bg-white/80 border border-slate-200/80 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-nova-600 shrink-0" />
                    <span className="font-medium text-slate-700 truncate">
                      {composerAttachment.name}
                    </span>
                    <span className="text-slate-400 text-[11px]">
                      {composerAttachment.size}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposerAttachment(null)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Bottom Actions: Colors, Attachment, Save & Cancel */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/60">
                <div className="flex items-center gap-2">
                  {/* Color Swatches */}
                  <div className="flex items-center gap-1">
                    {(Object.keys(NOTE_COLOR_MAP) as NoteColorType[]).map(
                      (cKey) => {
                        const c = NOTE_COLOR_MAP[cKey];
                        const isSelected = composerColor === cKey;
                        return (
                          <button
                            key={cKey}
                            type="button"
                            onClick={() => setComposerColor(cKey)}
                            title={c.label}
                            className={`w-4 h-4 rounded-full border transition-all cursor-pointer ${
                              c.swatch
                            } ${
                              isSelected
                                ? "ring-2 ring-nova-500 scale-110"
                                : "hover:scale-105"
                            }`}
                          />
                        );
                      }
                    )}
                  </div>

                  {/* Checklist toggle */}
                  <button
                    type="button"
                    onClick={() => setComposerIsChecklist(!composerIsChecklist)}
                    title={composerIsChecklist ? "Switch to Text" : "Add Checklist"}
                    className="p-1 rounded text-slate-500 hover:text-slate-800 transition-colors"
                  >
                    <CheckSquare className="w-4 h-4" />
                  </button>

                  {/* File attach */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach File"
                    className="p-1 rounded text-slate-500 hover:text-slate-800 transition-colors"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResetComposer}
                    className="h-7 px-2.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveComposer}
                    className="h-7 px-3 text-xs bg-nova-600 hover:bg-nova-700 text-white font-medium rounded-md shadow-2xs"
                  >
                    Save
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2-Column Responsive Card Grid (PINNED & OTHERS) */}
      <div className="flex flex-col gap-4 flex-1 overflow-y-auto max-h-[520px] pr-1">
        {visiblePinned.length === 0 && visibleOthers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400 gap-1.5">
            <FileText className="w-8 h-8 stroke-1 text-slate-300" />
            <p className="text-sm font-medium text-slate-500">No notes found</p>
            <p className="text-xs">
              Take notes, build checklists, or drop files here.
            </p>
          </div>
        ) : (
          <>
            {/* PINNED SECTION */}
            {visiblePinned.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Pinned ({visiblePinned.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visiblePinned.map((note) => renderNoteCard(note))}
                </div>
              </div>
            )}

            {/* OTHERS SECTION */}
            {visibleOthers.length > 0 && (
              <div className="flex flex-col gap-2">
                {visiblePinned.length > 0 && (
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-2">
                    Others ({visibleOthers.length})
                  </span>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleOthers.map((note) => renderNoteCard(note))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Slide-over Note Editor Drawer */}
      <NoteEditorDrawer
        note={selectedNote}
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedNote(null);
        }}
      />
    </div>
  );

  function renderNoteCard(note: PersonalNote) {
    const cardColor = NOTE_COLOR_MAP[note.color] || NOTE_COLOR_MAP.white;

    return (
      <div
        key={note._id}
        onClick={() => handleCardClick(note)}
        className={`group relative flex flex-col justify-between p-3.5 rounded-xl border shadow-2xs hover:shadow-md transition-all duration-150 cursor-pointer ${
          cardColor.bg
        } ${cardColor.border}`}
      >
        {/* Top: Title & Pin Action */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800 break-words line-clamp-1">
            {note.title || "Untitled Note"}
          </h3>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              updateNoteMutation.mutate({
                id: note._id,
                data: { pinned: !note.pinned },
              });
            }}
            title={note.pinned ? "Unpin" : "Pin"}
            className={`p-1 rounded-md transition-colors ${
              note.pinned
                ? "text-amber-500 opacity-100"
                : "text-slate-400 opacity-0 group-hover:opacity-100 hover:text-slate-700"
            }`}
          >
            <Pin className={`w-3.5 h-3.5 ${note.pinned ? "fill-amber-400" : ""}`} />
          </button>
        </div>

        {/* Middle: Checklist or Body Preview */}
        <div className="my-2 text-xs text-slate-600 flex-1">
          {note.isChecklist && note.checklist?.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {note.checklist.slice(0, 4).map((item, idx) => (
                <div
                  key={idx}
                  onClick={(e) => handleToggleCardChecklistItem(note, idx, e)}
                  className="flex items-center gap-2 group/check hover:text-slate-900 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => {}}
                    className="w-3.5 h-3.5 rounded text-nova-600 cursor-pointer shrink-0"
                  />
                  <span
                    className={`truncate ${
                      item.done ? "line-through text-slate-400" : ""
                    }`}
                  >
                    {item.text}
                  </span>
                </div>
              ))}
              {note.checklist.length > 4 && (
                <span className="text-[11px] text-slate-400 font-medium">
                  +{note.checklist.length - 4} more items
                </span>
              )}
            </div>
          ) : (
            <p className="line-clamp-4 whitespace-pre-line leading-relaxed">
              {note.body || <span className="italic text-slate-400">Empty note</span>}
            </p>
          )}
        </div>

        {/* Attachment Chip if Present */}
        {note.attachment && note.attachment.url && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-2 p-1.5 rounded-lg bg-white/80 border border-slate-200/80 flex items-center justify-between text-xs"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <FileText className="w-3.5 h-3.5 text-nova-600 shrink-0" />
              <span className="truncate text-slate-700 font-medium text-[11px]">
                {note.attachment.name}
              </span>
            </div>
            <a
              href={note.attachment.url}
              download={note.attachment.name}
              target="_blank"
              rel="noreferrer"
              className="p-1 text-slate-400 hover:text-nova-600"
              title="Download file"
            >
              <Download className="w-3 h-3" />
            </a>
          </div>
        )}

        {/* Bottom Card Actions (Visible on hover) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between pt-2 border-t border-slate-200/40 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          {/* Color Palette Popover */}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="p-1 rounded hover:bg-black/5 text-slate-500 transition-colors"
                title="Change color"
              >
                <Palette className="w-3.5 h-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto p-1.5 bg-white rounded-lg shadow-lg border border-slate-200 flex gap-1"
            >
              {(Object.keys(NOTE_COLOR_MAP) as NoteColorType[]).map((cKey) => {
                const c = NOTE_COLOR_MAP[cKey];
                return (
                  <button
                    key={cKey}
                    type="button"
                    onClick={() =>
                      updateNoteMutation.mutate({
                        id: note._id,
                        data: { color: cKey },
                      })
                    }
                    title={c.label}
                    className={`w-4 h-4 rounded-full border ${c.swatch} hover:scale-110 transition-transform cursor-pointer`}
                  />
                );
              })}
            </PopoverContent>
          </Popover>

          {/* Delete Note */}
          <button
            type="button"
            onClick={() => deleteNoteMutation.mutate(note._id)}
            title="Delete note"
            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }
});

PersonalNotesColumn.displayName = "PersonalNotesColumn";
