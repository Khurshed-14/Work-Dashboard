import { useState, useMemo, useEffect, useRef } from "react";
import {
  Ticket,
  Stage,
  ResponsibleParty,
  RemarkEntry,
  STAGES,
  STAGE_META,
  COMMERCIAL_STATUS_META,
  COMMERCIAL_STATUSES,
  DEFAULT_FUNCTIONAL_OWNERS,
} from "./types";
import { formatDate, formatDateShort, parseRemarks, serializeRemarks, newId } from "./utils";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onUpdateTicket: (ticket: Ticket) => void;
  onClearRoadmapAll?: () => void;
  onDeleteSelected?: (ids: string[]) => void;
  onExportSelected?: (tickets: Ticket[]) => void;
}

type SortKey =
  | "ticketId"
  | "title"
  | "responsibleParty"
  | "functionalOwner"
  | "currentStage"
  | "createdAt"
  | "conceptNoteDate"
  | "brdCreationDate"
  | "brdApprovalDate"
  | "kslReleaseDate"
  | "stagingDate"
  | "qaStartDate"
  | "qaDate"
  | "uatDate"
  | "projectedGoLive"
  | "goLiveDate";

type FilterField =
  | "all"
  | "ticketId"
  | "title"
  | "responsibleParty"
  | "functionalOwner"
  | "notes"
  | "commercialStatus"
  | "createdAt"
  | "conceptNoteDate"
  | "brdCreationDate"
  | "brdApprovalDate"
  | "kslReleaseDate"
  | "stagingDate"
  | "qaStartDate"
  | "qaDate"
  | "uatDate"
  | "projectedGoLive"
  | "goLiveDate";

const FILTER_FIELD_OPTIONS: { key: FilterField; label: string; type: "text" | "select" | "date" }[] = [
  { key: "all", label: "All Text Fields", type: "text" },
  { key: "ticketId", label: "Ticket ID", type: "text" },
  { key: "title", label: "Title / Summary", type: "text" },
  { key: "responsibleParty", label: "Responsible Party", type: "select" },
  { key: "functionalOwner", label: "Functional Owner", type: "text" },
  { key: "notes", label: "Remarks", type: "text" },
  { key: "commercialStatus", label: "Commercial Status", type: "select" },
  { key: "createdAt", label: "Concept Note from Business Date", type: "date" },
  { key: "conceptNoteDate", label: "Concept Note to KSL Date", type: "date" },
  { key: "brdCreationDate", label: "BRD Creation Date", type: "date" },
  { key: "brdApprovalDate", label: "BRD Approval Date", type: "date" },
  { key: "kslReleaseDate", label: "Release from KSL", type: "date" },
  { key: "stagingDate", label: "Staging Date", type: "date" },
  { key: "qaStartDate", label: "QA Start Date", type: "date" },
  { key: "qaDate", label: "QA Completion Date", type: "date" },
  { key: "uatDate", label: "UAT Date", type: "date" },
  { key: "projectedGoLive", label: "Projected Go-Live", type: "date" },
  { key: "goLiveDate", label: "Go-Live Date (Live)", type: "date" },
];

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function DateCell({
  value,
  colorScheme,
}: {
  value?: string;
  colorScheme?: "emerald" | "cyan";
}) {
  if (!value) return <span className="text-slate-400 dark:text-zinc-600 tabular-nums text-xs whitespace-nowrap">—</span>;

  let textClass = "text-slate-600 dark:text-zinc-400";
  if (colorScheme === "emerald") {
    textClass = "text-emerald-600 dark:text-emerald-400 font-semibold";
  } else if (colorScheme === "cyan") {
    textClass = "text-cyan-600 dark:text-cyan-400 font-semibold";
  }

  return (
    <span className={`tabular-nums text-xs whitespace-nowrap inline-block ${textClass}`}>
      {formatDateShort(value)}
    </span>
  );
}

export default function RoadmapView({
  tickets,
  readOnly = false,
  onOpen,
  onOpenGantt,
  onUpdateTicket,
  onClearRoadmapAll,
  onDeleteSelected,
  onExportSelected,
}: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [stageFilter, setStageFilter] = useState<Stage | "All">("All");

  const [filterField, setFilterField] = useState<FilterField>("all");
  const [showFieldDropdown, setShowFieldDropdown] = useState(false);
  const [showStageDropdown, setShowStageDropdown] = useState(false);

  const fieldDropdownRef = useRef<HTMLDivElement>(null);
  const stageDropdownRef = useRef<HTMLDivElement>(null);

  const [textQuery, setTextQuery] = useState("");
  const [selectQuery, setSelectQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Selection & Right-click menu state
  const [isSelectionActive, setIsSelectionActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; ticket: Ticket } | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  // Remarks Pop-out State
  const [editingRemarksTicket, setEditingRemarksTicket] = useState<Ticket | null>(null);
  const [modalRemarkEntries, setModalRemarkEntries] = useState<RemarkEntry[]>([]);
  const [addingRemark, setAddingRemark] = useState(false);
  const [newRemarkDate, setNewRemarkDate] = useState<string>(getTodayString);
  const [newRemarkText, setNewRemarkText] = useState("");
  const [editingRemarkId, setEditingRemarkId] = useState<string | null>(null);
  const [editRemarkDraft, setEditRemarkDraft] = useState<{ date: string; text: string }>({
    date: "",
    text: "",
  });

  // Close custom dropdowns and menus on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (fieldDropdownRef.current && !fieldDropdownRef.current.contains(e.target as Node)) {
        setShowFieldDropdown(false);
      }
      if (stageDropdownRef.current && !stageDropdownRef.current.contains(e.target as Node)) {
        setShowStageDropdown(false);
      }
    }
    const handleCloseMenu = () => setContextMenu(null);

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("click", handleCloseMenu);
    window.addEventListener("scroll", handleCloseMenu, true);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("click", handleCloseMenu);
      window.removeEventListener("scroll", handleCloseMenu, true);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (contextMenu) {
          setContextMenu(null);
        } else if (showBatchDeleteConfirm) {
          setShowBatchDeleteConfirm(false);
        } else if (showFieldDropdown) {
          setShowFieldDropdown(false);
        } else if (showStageDropdown) {
          setShowStageDropdown(false);
        } else if (editingRemarksTicket) {
          setEditingRemarksTicket(null);
        } else if (isSelectionActive) {
          handleExitSelection();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingRemarksTicket, showFieldDropdown, showStageDropdown, contextMenu, showBatchDeleteConfirm, isSelectionActive]);

  function handleFieldChange(newField: FilterField) {
    setFilterField(newField);
    setTextQuery("");
    setSelectQuery("");
    setDateFrom("");
    setDateTo("");
  }

  function clearAllFilters() {
    setTextQuery("");
    setSelectQuery("");
    setDateFrom("");
    setDateTo("");
    setStageFilter("All");
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((a) => !a);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  function toggleRoadmap(e: React.MouseEvent, t: Ticket) {
    e.stopPropagation();
    if (readOnly) return;
    onUpdateTicket({
      ...t,
      isRoadmapActivity: !t.isRoadmapActivity,
    });
  }

  // Selection & Context Menu handlers
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRowContextMenu = (e: React.MouseEvent, ticket: Ticket) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 175);
    const y = Math.min(e.clientY, window.innerHeight - 150);
    setContextMenu({ x, y, ticket });
  };

  const handleContextMenuSelect = (ticket: Ticket) => {
    setIsSelectionActive(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ticket.id)) next.delete(ticket.id);
      else next.add(ticket.id);
      return next;
    });
    setContextMenu(null);
  };

  const handleContextMenuExport = (ticket: Ticket) => {
    if (!onExportSelected) return;
    let targetTickets: Ticket[];
    if (selectedIds.has(ticket.id) && selectedIds.size > 0) {
      targetTickets = tickets.filter((t) => selectedIds.has(t.id));
    } else {
      targetTickets = [ticket];
    }
    onExportSelected(targetTickets);
    setContextMenu(null);
  };

  const handleExitSelection = () => {
    setIsSelectionActive(false);
    setSelectedIds(new Set());
  };

  const handleConfirmBatchDelete = () => {
    if (onDeleteSelected && selectedIds.size > 0) {
      onDeleteSelected(Array.from(selectedIds));
      handleExitSelection();
      setShowBatchDeleteConfirm(false);
    }
  };

  function openRemarksModal(t: Ticket) {
    setEditingRemarksTicket(t);
    setModalRemarkEntries(parseRemarks(t.notes || ""));
    setAddingRemark(false);
    setEditingRemarkId(null);
    setNewRemarkDate(getTodayString());
    setNewRemarkText("");
  }

  function handleAddRemark() {
    if (readOnly || !newRemarkText.trim() || !editingRemarksTicket) return;
    const updated = [
      ...modalRemarkEntries,
      {
        id: newId(),
        date: newRemarkDate || getTodayString(),
        text: newRemarkText.trim(),
      },
    ];
    setModalRemarkEntries(updated);
    setNewRemarkText("");
    setAddingRemark(false);

    onUpdateTicket({
      ...editingRemarksTicket,
      notes: serializeRemarks(updated),
    });
  }

  function handleStartEditRemark(entry: RemarkEntry) {
    if (readOnly) return;
    setEditingRemarkId(entry.id);
    setEditRemarkDraft({ date: entry.date, text: entry.text });
    setAddingRemark(false);
  }

  function handleSaveEditRemark() {
    if (readOnly || !editingRemarkId || !editRemarkDraft.text.trim() || !editingRemarksTicket) return;
    const updated = modalRemarkEntries.map((r) =>
      r.id === editingRemarkId
        ? { ...r, date: editRemarkDraft.date, text: editRemarkDraft.text.trim() }
        : r
    );
    setModalRemarkEntries(updated);
    setEditingRemarkId(null);

    onUpdateTicket({
      ...editingRemarksTicket,
      notes: serializeRemarks(updated),
    });
  }

  function handleRemoveRemark(id: string) {
    if (!editingRemarksTicket) return;
    const updated = modalRemarkEntries.filter((r) => r.id !== id);
    setModalRemarkEntries(updated);
    if (editingRemarkId === id) setEditingRemarkId(null);

    onUpdateTicket({
      ...editingRemarksTicket,
      notes: serializeRemarks(updated),
    });
  }

  const selectedFieldConfig = useMemo(
    () => FILTER_FIELD_OPTIONS.find((f) => f.key === filterField) || FILTER_FIELD_OPTIONS[0],
    [filterField]
  );

  const roadmapOnly = useMemo(() => {
    return tickets.filter((t) => Boolean(t.isRoadmapActivity));
  }, [tickets]);

  const filtered = useMemo(() => {
    let list = [...roadmapOnly];

    if (stageFilter !== "All") {
      list = list.filter((t) => t.currentStage === stageFilter);
    }

    if (selectedFieldConfig.type === "text" && textQuery.trim()) {
      const q = textQuery.toLowerCase().trim();
      if (filterField === "all") {
        list = list.filter(
          (t) =>
            t.ticketId.toLowerCase().includes(q) ||
            t.title.toLowerCase().includes(q) ||
            (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q)) ||
            (t.notes && t.notes.toLowerCase().includes(q))
        );
      } else if (filterField === "ticketId") {
        list = list.filter((t) => t.ticketId.toLowerCase().includes(q));
      } else if (filterField === "title") {
        list = list.filter((t) => t.title.toLowerCase().includes(q));
      } else if (filterField === "functionalOwner") {
        list = list.filter((t) => Boolean(t.functionalOwner && t.functionalOwner.toLowerCase().includes(q)));
      } else if (filterField === "notes") {
        list = list.filter((t) => Boolean(t.notes && t.notes.toLowerCase().includes(q)));
      }
    } else if (selectedFieldConfig.type === "select" && selectQuery) {
      if (filterField === "responsibleParty") {
        list = list.filter((t) => (t.responsibleParty || "Nagad") === selectQuery);
      } else if (filterField === "commercialStatus") {
        list = list.filter((t) => {
          const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];
          return lastComm && lastComm.status === selectQuery;
        });
      }
    } else if (selectedFieldConfig.type === "date" && (dateFrom || dateTo)) {
      list = list.filter((t) => {
        let fieldDate = "";
        if (filterField === "projectedGoLive") {
          fieldDate = t.currentStage === "Projected to Go Live" ? t.goLiveDate || "" : "";
        } else if (filterField === "goLiveDate") {
          fieldDate = t.currentStage === "Live" ? t.goLiveDate || "" : "";
        } else {
          fieldDate = (t[filterField as keyof Ticket] as string) || "";
        }

        if (!fieldDate) return false;
        if (dateFrom && fieldDate < dateFrom) return false;
        if (dateTo && fieldDate > dateTo) return false;
        return true;
      });
    }

    return list.sort((a, b) => {
      let av = "";
      let bv = "";

      if (sortKey === "projectedGoLive") {
        av = a.currentStage === "Projected to Go Live" ? a.goLiveDate || "" : "";
        bv = b.currentStage === "Projected to Go Live" ? b.goLiveDate || "" : "";
      } else if (sortKey === "goLiveDate") {
        av = a.currentStage === "Live" ? a.goLiveDate || "" : "";
        bv = b.currentStage === "Live" ? b.goLiveDate || "" : "";
      } else {
        av = (a[sortKey as keyof Ticket] ?? "") as string;
        bv = (b[sortKey as keyof Ticket] ?? "") as string;
      }

      const cmp = String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });
  }, [
    roadmapOnly,
    sortKey,
    sortAsc,
    stageFilter,
    filterField,
    selectedFieldConfig,
    textQuery,
    selectQuery,
    dateFrom,
    dateTo,
  ]);

  const handleSelectAllFiltered = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((t) => t.id)));
    }
  };

  const stageCounts = useMemo(
    () =>
      STAGES.reduce<Record<string, number>>((acc, s) => {
        acc[s] = roadmapOnly.filter((t) => t.currentStage === s).length;
        return acc;
      }, {}),
    [roadmapOnly]
  );

  function SortTh({ col, label, width }: { col: SortKey; label: string; width: string }) {
    const active = sortKey === col;
    return (
      <th className={`text-left py-3 px-3 whitespace-nowrap font-medium ${width}`}>
        <button
          onClick={() => toggleSort(col)}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider transition-colors group cursor-pointer ${
            active
              ? "text-violet-600 dark:text-violet-400"
              : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
          }`}
        >
          <span>{label}</span>
          <span
            className={`text-[10px] transition-opacity ${
              active ? "opacity-100" : "opacity-0 group-hover:opacity-50"
            }`}
          >
            {active ? (sortAsc ? "↑" : "↓") : "↕"}
          </span>
        </button>
      </th>
    );
  }

  const isFilteringActive = Boolean(textQuery || selectQuery || dateFrom || dateTo || stageFilter !== "All");

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 dark:bg-zinc-950 relative">
      {/* Filter and control bar */}
      <div className="flex-shrink-0 border-b border-slate-200 dark:border-white/6 bg-white dark:bg-zinc-950 px-6 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 whitespace-nowrap">Filter by:</span>

            <div className="relative" ref={fieldDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setShowFieldDropdown((prev) => !prev);
                  setShowStageDropdown(false);
                }}
                className="flex items-center gap-2 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200/70 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white font-medium transition-colors shadow-2xs cursor-pointer select-none"
              >
                <span className="truncate max-w-[160px]">{selectedFieldConfig.label}</span>
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={`text-slate-400 transition-transform ${showFieldDropdown ? "rotate-180" : ""}`}
                >
                  <path d="M3 4.5L6 7.5L9 4.5" />
                </svg>
              </button>

              {showFieldDropdown && (
                <div className="absolute left-0 mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl py-1.5 z-40 animate-in fade-in zoom-in-95 duration-100 max-h-64 overflow-y-auto">
                  {FILTER_FIELD_OPTIONS.map((f) => {
                    const isSelected = filterField === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          handleFieldChange(f.key);
                          setShowFieldDropdown(false);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 font-bold"
                            : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/80 font-medium"
                        }`}
                      >
                        <span className="truncate">{f.label}</span>
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-orange-600 dark:bg-orange-400 ml-2" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedFieldConfig.type === "text" && (
              <div className="relative">
                <input
                  value={textQuery}
                  onChange={(e) => setTextQuery(e.target.value)}
                  placeholder={`Search ${selectedFieldConfig.label.toLowerCase()}…`}
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl pl-3 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors w-48 sm:w-60"
                />
                {textQuery && (
                  <button
                    onClick={() => setTextQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}

            {selectedFieldConfig.type === "select" && filterField === "responsibleParty" && (
              <select
                value={selectQuery}
                onChange={(e) => setSelectQuery(e.target.value)}
                className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500 transition-colors"
              >
                <option value="">All Parties</option>
                <option value="Nagad">Nagad</option>
                <option value="KonaSL">KonaSL</option>
              </select>
            )}

            {selectedFieldConfig.type === "select" && filterField === "commercialStatus" && (
              <select
                value={selectQuery}
                onChange={(e) => setSelectQuery(e.target.value)}
                className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500 transition-colors"
              >
                <option value="">All Statuses</option>
                {COMMERCIAL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}

            {selectedFieldConfig.type === "date" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl px-2.5 py-1 text-xs text-slate-800 dark:text-zinc-300 focus:outline-none focus:border-orange-500 transition-colors"
                  title="From Date"
                />
                <span className="text-slate-400 text-xs">→</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl px-2.5 py-1 text-xs text-slate-800 dark:text-zinc-300 focus:outline-none focus:border-orange-500 transition-colors"
                  title="To Date"
                />
              </div>
            )}

            <div className="h-4 w-px bg-slate-200 dark:bg-zinc-800 mx-1 hidden sm:block" />

            <div className="relative" ref={stageDropdownRef}>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 whitespace-nowrap">Stage:</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowStageDropdown((prev) => !prev);
                    setShowFieldDropdown(false);
                  }}
                  className="flex items-center gap-2 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200/70 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white font-medium transition-colors shadow-2xs cursor-pointer select-none"
                >
                  <span className="truncate max-w-[150px]">
                    {stageFilter === "All"
                      ? `All Stages (${roadmapOnly.length})`
                      : `${stageFilter} (${stageCounts[stageFilter] || 0})`}
                  </span>
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className={`text-slate-400 transition-transform ${showStageDropdown ? "rotate-180" : ""}`}
                  >
                    <path d="M3 4.5L6 7.5L9 4.5" />
                  </svg>
                </button>
              </div>

              {showStageDropdown && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-56 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl py-1.5 z-40 animate-in fade-in zoom-in-95 duration-100 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setStageFilter("All");
                      setShowStageDropdown(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                      stageFilter === "All"
                        ? "bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 font-bold"
                        : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/80 font-medium"
                    }`}
                  >
                    <span>All Stages</span>
                    <span className="font-mono text-[10.5px] opacity-75">{roadmapOnly.length}</span>
                  </button>

                  <div className="my-1 border-t border-slate-100 dark:border-white/5" />

                  <div className="max-h-60 overflow-y-auto">
                    {STAGES.map((s) => {
                      const count = stageCounts[s] || 0;
                      const isSelected = stageFilter === s;
                      const meta = STAGE_META[s];

                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            setStageFilter(s);
                            setShowStageDropdown(false);
                          }}
                          className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 font-bold"
                              : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/80 font-medium"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${meta.dotColor}`} />
                            <span className="truncate">{s}</span>
                          </div>
                          <span className="font-mono text-[10.5px] opacity-75 flex-shrink-0">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {isFilteringActive && (
              <button
                onClick={clearAllFilters}
                className="text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors font-medium cursor-pointer"
              >
                Clear Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Selection Toolbar */}
      {isSelectionActive && (
        <div className="flex-shrink-0 bg-orange-50 dark:bg-orange-950/40 border-b border-orange-200 dark:border-orange-900/50 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 shadow-xs animate-in slide-in-from-top-2 duration-150 z-20">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-orange-950 dark:text-orange-200">
              {selectedIds.size} of {filtered.length} selected
            </span>

            <button
              type="button"
              onClick={handleSelectAllFiltered}
              className="text-xs font-medium text-orange-700 dark:text-orange-300 underline hover:text-orange-900 dark:hover:text-orange-100 cursor-pointer ml-1"
            >
              {selectedIds.size === filtered.length ? "Deselect All" : "Select All"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {onExportSelected && (
              <button
                type="button"
                onClick={() => {
                  const toExport = tickets.filter((t) => selectedIds.has(t.id));
                  if (toExport.length > 0) onExportSelected(toExport);
                }}
                disabled={selectedIds.size === 0}
                className="px-2.5 py-1 bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-zinc-200 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/10 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Export ({selectedIds.size})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExitSelection}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {!readOnly && onDeleteSelected && (
              <button
                type="button"
                onClick={() => setShowBatchDeleteConfirm(true)}
                disabled={selectedIds.size === 0}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg shadow-xs shadow-rose-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
                <span>Delete Selected ({selectedIds.size})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Count Header */}
      <div className="flex-shrink-0 px-6 pt-3 pb-1">
        <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
          {filtered.length} roadmap {filtered.length === 1 ? "activity" : "activities"}
          {stageFilter !== "All" || isFilteringActive ? " — filtered" : ""}
        </span>
      </div>

      {/* Main Table */}
      {filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-zinc-500 text-sm p-6 text-center">
          <p className="font-semibold text-slate-700 dark:text-zinc-300 mb-1">
            {roadmapOnly.length === 0
              ? "No Roadmap Activities Selected"
              : "No records match the current filters"}
          </p>
          <p className="text-xs max-w-sm">
            {roadmapOnly.length === 0
              ? "Check the Roadmap column box on any ticket in the Records view to pin it here."
              : "Try clearing date or stage filters."}
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-auto px-6 pb-6">
          <table className="w-full text-sm border-collapse table-fixed min-w-[2420px]">
            <thead className="sticky top-0 bg-slate-50 dark:bg-zinc-950 z-10">
              <tr className="border-b border-slate-200 dark:border-white/8">
                <th className="text-left py-3 px-3 w-28 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    {isSelectionActive && (
                      <input
                        type="checkbox"
                        checked={selectedIds.size > 0 && selectedIds.size === filtered.length}
                        onChange={handleSelectAllFiltered}
                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-zinc-700 text-orange-600 focus:ring-orange-500 cursor-pointer accent-orange-600 flex-shrink-0"
                      />
                    )}
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Roadmap
                    </span>
                  </div>
                </th>
                <SortTh col="ticketId" label="ID" width="w-28" />
                <SortTh col="title" label="Title" width="w-64" />
                <SortTh col="responsibleParty" label="Responsible" width="w-32" />
                <SortTh col="functionalOwner" label="Functional Owner" width="w-56" />
                <SortTh col="currentStage" label="Stage" width="w-44" />
                <SortTh col="createdAt" label="Concept from Business" width="w-36" />
                <SortTh col="conceptNoteDate" label="CN to KSL" width="w-32" />
                <SortTh col="brdCreationDate" label="BRD Draft" width="w-28" />
                <SortTh col="brdApprovalDate" label="BRD Appr." width="w-28" />
                <th className="text-left py-3 px-3 w-36 whitespace-nowrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Commercial
                  </span>
                </th>
                <SortTh col="kslReleaseDate" label="Release KSL" width="w-28" />
                <SortTh col="stagingDate" label="Staging" width="w-28" />
                <SortTh col="qaStartDate" label="QA Start" width="w-28" />
                <SortTh col="qaDate" label="QA Completion" width="w-32" />
                <SortTh col="uatDate" label="UAT" width="w-28" />
                <SortTh col="projectedGoLive" label="Projected Go-Live" width="w-36" />
                <SortTh col="goLiveDate" label="Live" width="w-28" />
                <th className="text-left py-3 px-3 w-48 whitespace-nowrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Remarks
                  </span>
                </th>
                <th className="text-right py-3 px-3 w-24 whitespace-nowrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Actions
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const meta = STAGE_META[t.currentStage];
                const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

                const isProjected = t.currentStage === "Projected to Go Live";
                const isLive = t.currentStage === "Live";

                const projectedDate = isProjected ? t.goLiveDate : "";
                const liveDate = isLive ? t.goLiveDate : "";

                const parsedList = parseRemarks(t.notes || "");
                const latestRemark = parsedList[parsedList.length - 1];
                const isSelected = selectedIds.has(t.id);

                return (
                  <tr
                    key={t.id}
                    onClick={() => {
                      if (isSelectionActive) toggleSelect(t.id);
                      else onOpen(t);
                    }}
                    onContextMenu={(e) => handleRowContextMenu(e, t)}
                    className={`border-b border-slate-200/70 dark:border-white/5 cursor-pointer transition-colors group ${
                      isSelected
                        ? "bg-orange-50/70 dark:bg-orange-950/20"
                        : "hover:bg-slate-100/70 dark:hover:bg-white/[0.025]"
                    }`}
                  >
                    <td className="py-3 px-3 align-middle w-28" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        {isSelectionActive && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(t.id)}
                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-zinc-700 text-orange-600 focus:ring-orange-500 cursor-pointer accent-orange-600 flex-shrink-0"
                          />
                        )}
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={(e) => toggleRoadmap(e, t)}
                          title="Remove from Roadmap"
                          className={`flex items-center gap-1.5 group/chk text-left transition-colors ${
                            readOnly ? "cursor-default" : "cursor-pointer"
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                              t.isRoadmapActivity
                                ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                                : "border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 group-hover/chk:border-orange-500"
                            }`}
                          >
                            {t.isRoadmapActivity && (
                              <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                                <path
                                  d="M2.5 6L5 8.5L9.5 3.5"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap ${
                              t.isRoadmapActivity
                                ? "text-orange-600 dark:text-orange-400"
                                : "text-slate-400 dark:text-zinc-500"
                            }`}
                          >
                            Yes
                          </span>
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap">
                      <span className="font-mono text-xs text-slate-600 dark:text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 font-medium transition-colors">
                        {t.ticketId || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-middle w-64">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 line-clamp-2 block leading-snug">
                        {t.title || <span className="italic text-slate-400 dark:text-zinc-600 font-normal">Untitled</span>}
                      </span>
                    </td>

                    <td className="py-3 px-3 align-middle w-32 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                          t.responsibleParty === "KonaSL"
                            ? "bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800/40"
                            : "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/40"
                        }`}
                      >
                        {t.responsibleParty || "Nagad"}
                      </span>
                    </td>

                    <td className="py-3 px-3 align-middle w-56 whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 truncate block">
                        {t.functionalOwner || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </span>
                    </td>

                    <td className="py-3 px-3 align-middle w-44 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg}${meta.badgeText}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                        {t.currentStage}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.createdAt} /></td>
                    <td className="py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.conceptNoteDate} /></td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.brdCreationDate} /></td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.brdApprovalDate} /></td>
                    <td className="py-3 px-3 align-middle w-36 whitespace-nowrap">
                      {lastComm ? (
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${COMMERCIAL_STATUS_META[lastComm.status].bg}${COMMERCIAL_STATUS_META[lastComm.status].text}`}
                          >
                            {lastComm.status === "Returned for Revision" ? "Returned" : lastComm.status}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums font-medium whitespace-nowrap">
                            {formatDateShort(lastComm.date)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-zinc-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.kslReleaseDate} /></td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.stagingDate} /></td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.qaStartDate} /></td>
                    <td className="py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.qaDate} /></td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.uatDate} /></td>
                    <td className="py-3 px-3 align-middle w-36 whitespace-nowrap">
                      <DateCell value={projectedDate} colorScheme="cyan" />
                    </td>
                    <td className="py-3 px-3 align-middle w-28 whitespace-nowrap">
                      <DateCell value={liveDate} colorScheme="emerald" />
                    </td>

                    {/* Remarks column */}
                    <td className="py-3 px-3 align-middle w-48" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openRemarksModal(t)}
                        title="Click to view and edit date-stamped remarks"
                        className="text-left text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 block truncate transition-colors w-full cursor-pointer group/rem"
                      >
                        {latestRemark ? (
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="px-1.5 py-0.2 rounded-md bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 font-bold font-mono text-[9px] flex-shrink-0">
                              {parsedList.length}
                            </span>
                            <span className="truncate group-hover/rem:underline">
                              {latestRemark.date ? `[${formatDateShort(latestRemark.date)}] ` : ""}
                              {latestRemark.text}
                            </span>
                          </div>
                        ) : (
                          <span className="italic text-slate-300 dark:text-zinc-600 group-hover/rem:underline">
                            + Add remarks
                          </span>
                        )}
                      </button>
                    </td>

                    <td className="py-3 px-3 align-middle w-24 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onOpenGantt(t)}
                        title="View Gantt Chart"
                        className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors flex-shrink-0 cursor-pointer"
                      >
                        <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
                          <rect x="0" y="2" width="4" height="2" rx="0.5" fill="currentColor" opacity="0.6" />
                          <rect x="2" y="5" width="6" height="2" rx="0.5" fill="currentColor" />
                          <rect x="1" y="8" width="5" height="1.5" rx="0.5" fill="currentColor" opacity="0.7" />
                        </svg>
                        Gantt
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 min-w-[150px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/15 rounded-xl shadow-xl py-1 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 dark:text-zinc-500 border-b border-slate-100 dark:border-white/5 truncate">
            {contextMenu.ticket.ticketId}
          </div>

          <button
            type="button"
            onClick={() => handleContextMenuSelect(contextMenu.ticket)}
            className="w-full text-left px-3 py-2 text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-600 dark:hover:text-orange-400 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              {selectedIds.has(contextMenu.ticket.id) && <polyline points="9 11 12 14 22 4" />}
            </svg>
            <span>{selectedIds.has(contextMenu.ticket.id) ? "Deselect" : "Select"}</span>
          </button>

          {onExportSelected && (
            <button
              type="button"
              onClick={() => handleContextMenuExport(contextMenu.ticket)}
              className="w-full text-left px-3 py-1.5 text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-600 dark:hover:text-orange-400 flex items-center gap-2 cursor-pointer transition-colors"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>
                Export {selectedIds.has(contextMenu.ticket.id) && selectedIds.size > 1 ? `(${selectedIds.size})` : ""}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpen(contextMenu.ticket);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>Open Details</span>
          </button>
        </div>
      )}

      {/* Confirmation Modal for Deleting Selected Tickets */}
      {showBatchDeleteConfirm && (
        <div
          onClick={() => setShowBatchDeleteConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 overflow-hidden cursor-default"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 flex items-center justify-center text-rose-600 dark:text-rose-400 flex-shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete Selected Records?
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {selectedIds.size} record{selectedIds.size !== 1 ? "s" : ""} chosen
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-5 leading-relaxed">
              Are you sure you want to permanently delete these{" "}
              <b className="text-rose-600 dark:text-rose-400">{selectedIds.size} selected ticket{selectedIds.size !== 1 ? "s" : ""}</b>? This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowBatchDeleteConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors shadow-sm shadow-rose-600/25 active:scale-[0.98] cursor-pointer"
              >
                Delete Selected
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Blurry Pop-out Remarks Modal ---------------- */}
      {editingRemarksTicket && (
        <div
          onClick={() => setEditingRemarksTicket(null)}
          className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 sm:p-6 cursor-default animate-in zoom-in-95 duration-150 flex flex-col max-h-[85dvh]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/8 mb-3 sm:mb-4 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold text-sm">
                  ✎
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Remarks History
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                    {editingRemarksTicket.ticketId} · {modalRemarkEntries.length} recorded
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRemarksTicket(null)}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Scrollable List and Form */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {!addingRemark && !editingRemarkId && (
                <button
                  type="button"
                  onClick={() => {
                    setAddingRemark(true);
                    setNewRemarkDate(getTodayString());
                    setNewRemarkText("");
                  }}
                  className="w-full py-2 px-3 border border-dashed border-orange-400/60 hover:border-orange-500 bg-orange-50/40 hover:bg-orange-50 dark:bg-orange-950/20 dark:hover:bg-orange-950/30 text-orange-700 dark:text-orange-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>+ Add New Date-Stamped Remark</span>
                </button>
              )}

              {/* Add form */}
              {addingRemark && (
                <div className="bg-slate-50 dark:bg-zinc-800/80 border border-orange-500/40 rounded-xl p-3.5 space-y-2.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                      New Remark
                    </label>
                    <input
                      type="date"
                      min="1900-01-01"
                      max="2099-12-31"
                      className="bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500"
                      value={newRemarkDate}
                      onChange={(e) => setNewRemarkDate(e.target.value)}
                    />
                  </div>
                  <textarea
                    rows={3}
                    autoFocus
                    placeholder="Add meeting notes, blocker context, or operational updates…"
                    className="w-full bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/10 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-orange-500 resize-none leading-relaxed"
                    value={newRemarkText}
                    onChange={(e) => setNewRemarkText(e.target.value)}
                  />
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingRemark(false);
                        setNewRemarkText("");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newRemarkText.trim()}
                      onClick={handleAddRemark}
                      className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer shadow-xs"
                    >
                      Add Remark
                    </button>
                  </div>
                </div>
              )}

              {/* Items */}
              {modalRemarkEntries.length > 0 ? (
                <div className="space-y-2.5">
                  {modalRemarkEntries.map((entry, idx) => {
                    const isEditing = editingRemarkId === entry.id;

                    return (
                      <div key={entry.id} className="flex items-start gap-2.5 sm:gap-3 relative group">
                        {idx < modalRemarkEntries.length - 1 && (
                          <div className="absolute left-2.5 top-6 bottom-0 w-px bg-slate-200 dark:bg-white/8" />
                        )}
                        <div className="w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold mt-0.5 bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800/40">
                          <span>{idx + 1}</span>
                        </div>

                        {isEditing ? (
                          <div className="flex-1 bg-slate-50 dark:bg-zinc-800/90 border border-orange-500/40 rounded-xl p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                                Remark Date
                              </label>
                              <input
                                type="date"
                                min="1900-01-01"
                                max="2099-12-31"
                                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500"
                                value={editRemarkDraft.date}
                                onChange={(e) =>
                                  setEditRemarkDraft((prev) => ({ ...prev, date: e.target.value }))
                                }
                              />
                            </div>
                            <textarea
                              rows={3}
                              className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500 resize-none leading-relaxed"
                              value={editRemarkDraft.text}
                              onChange={(e) =>
                                setEditRemarkDraft((prev) => ({ ...prev, text: e.target.value }))
                              }
                            />
                            <div className="flex gap-2 pt-1 justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingRemarkId(null)}
                                className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveEditRemark}
                                disabled={!editRemarkDraft.text.trim()}
                                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex-1 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/8 rounded-xl p-3">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="text-xs font-mono font-bold text-orange-600 dark:text-orange-400">
                                {entry.date ? formatDate(entry.date) : "No date"}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditRemark(entry)}
                                  className="text-slate-400 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400 text-xs font-medium transition-colors cursor-pointer"
                                >
                                  edit
                                </button>
                                <span className="text-slate-300 dark:text-zinc-600">·</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRemark(entry.id)}
                                  className="text-slate-400 hover:text-red-500 dark:text-zinc-400 dark:hover:text-red-400 text-xs font-medium transition-colors cursor-pointer"
                                >
                                  remove
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                              {entry.text}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                !addingRemark && (
                  <div className="text-center py-10 text-slate-400 dark:text-zinc-500 text-xs">
                    No remarks recorded yet. Click above to add your first remark.
                  </div>
                )
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-white/8 mt-3 flex-shrink-0">
              <button
                type="button"
                onClick={() => setEditingRemarksTicket(null)}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-semibold text-white transition-all shadow-sm shadow-orange-600/30 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}