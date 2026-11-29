import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Ticket,
  Stage,
  ResponsibleParty,
  RemarkEntry,
  STAGES,
  STAGE_META,
  COMMERCIAL_STATUS_META,
  COMMERCIAL_STATUSES,
  RESPONSIBLE_PARTIES,
} from "./types";
import { formatDate, formatDateShort, parseRemarks, serializeRemarks, newId } from "./utils";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onUpdateTicket: (ticket: Ticket) => void;
  onDeleteAll?: () => void;
  onDeleteSelected?: (ids: string[]) => void;
  onExportMonth?: (tickets: Ticket[]) => void;
  onExportSelected?: (tickets: Ticket[]) => void;
}

type SortKey =
  | "ticketId"
  | "title"
  | "isRoadmapActivity"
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
  | "isRoadmapActivity"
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
  { key: "isRoadmapActivity", label: "Roadmap Activity", type: "select" },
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

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function getConceptNoteMonthMeta(dateStr?: string): { key: string; label: string } {
  if (!dateStr || dateStr.trim() === "" || dateStr === "N/A") {
    return { key: "0000-00", label: "No Concept Note Date" };
  }

  const parts = dateStr.split("-");
  if (parts.length >= 2) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
      return {
        key: `${y}-${String(m).padStart(2, "0")}`,
        label: `${MONTH_NAMES[m - 1]} ${y}`,
      };
    }
  }

  return { key: "0000-00", label: "No Concept Note Date" };
}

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

export default function ListView({
  tickets,
  readOnly = false,
  onOpen,
  onOpenGantt,
  onUpdateTicket,
  onDeleteAll,
  onDeleteSelected,
  onExportMonth,
  onExportSelected,
}: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("conceptNoteDate");
  const [sortAsc, setSortAsc] = useState(false);
  const [stageFilter, setStageFilter] = useState<Stage | "All">("All");

  const [filterField, setFilterField] = useState<FilterField>("all");
  const [showFieldDropdown, setShowFieldDropdown] = useState(false);
  const [showStageDropdown, setShowStageDropdown] = useState(false);

  const fieldDropdownRef = useRef<HTMLDivElement>(null);
  const stageDropdownRef = useRef<HTMLDivElement>(null);
  const theadRef = useRef<HTMLTableSectionElement>(null);
  const [headerHeight, setHeaderHeight] = useState(48);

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

  // Calculate actual thead height for exact sticky positioning
  useEffect(() => {
    function updateHeaderHeight() {
      if (theadRef.current) {
        setHeaderHeight(theadRef.current.getBoundingClientRect().height);
      }
    }

    updateHeaderHeight();
    window.addEventListener("resize", updateHeaderHeight);
    return () => window.removeEventListener("resize", updateHeaderHeight);
  }, []);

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
    setModalRemarkEntries(
      parseRemarks(t.notes || "").sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    );
    setAddingRemark(false);
    setEditingRemarkId(null);
    setNewRemarkDate(getTodayString());
    setNewRemarkText("");
  }

function handleAddRemark() {
    if (readOnly || !newRemarkText.trim() || !editingRemarksTicket) return;
    const updated = [
      {
        id: newId(),
        date: newRemarkDate || getTodayString(),
        text: newRemarkText.trim(),
      },
      ...modalRemarkEntries,
    ].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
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
    const updated = modalRemarkEntries
      .map((r) =>
        r.id === editingRemarkId
          ? { ...r, date: editRemarkDraft.date, text: editRemarkDraft.text.trim() }
          : r
      )
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    setModalRemarkEntries(updated);
    setEditingRemarkId(null);

    onUpdateTicket({
      ...editingRemarksTicket,
      notes: serializeRemarks(updated),
    });
  }

  function handleRemoveRemark(id: string) {
    if (readOnly || !editingRemarksTicket) return;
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

  const filtered = useMemo(() => {
    let list = [...tickets];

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
      if (filterField === "isRoadmapActivity") {
        const boolVal = selectQuery === "yes";
        list = list.filter((t) => Boolean(t.isRoadmapActivity) === boolVal);
      } else if (filterField === "responsibleParty") {
        list = list.filter((t) => {
          const party = t.responsibleParty || "Unassigned";
          return party === selectQuery;
        });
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
      if (sortKey === "isRoadmapActivity") {
        const av = a.isRoadmapActivity ? 1 : 0;
        const bv = b.isRoadmapActivity ? 1 : 0;
        return sortAsc ? av - bv : bv - av;
      }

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
    tickets,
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

  const monthGroups = useMemo(() => {
    const map = new Map<string, { label: string; tickets: Ticket[] }>();

    filtered.forEach((t) => {
      const { key, label } = getConceptNoteMonthMeta(t.conceptNoteDate);
      if (!map.has(key)) {
        map.set(key, { label, tickets: [] });
      }
      map.get(key)!.tickets.push(t);
    });

    const sortedKeys = Array.from(map.keys()).sort((a, b) => {
      if (a === "0000-00") return 1;
      if (b === "0000-00") return -1;
      return b.localeCompare(a);
    });

    return sortedKeys.map((key) => ({
      key,
      label: map.get(key)!.label,
      tickets: map.get(key)!.tickets,
    }));
  }, [filtered]);

  const stageCounts = useMemo(
    () =>
      STAGES.reduce<Record<string, number>>((acc, s) => {
        acc[s] = tickets.filter((t) => t.currentStage === s).length;
        return acc;
      }, {}),
    [tickets]
  );

  function SortTh({ col, label, width }: { col: SortKey; label: string; width: string }) {
    const active = sortKey === col;
    return (
      <th className={`text-left py-2.5 sm:py-3 px-3 align-bottom font-medium ${width} bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-white/8`}>
        <button
          onClick={() => toggleSort(col)}
          className={`w-full flex items-end justify-between gap-1 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider transition-colors group cursor-pointer text-left leading-snug pb-0.5 ${
            active
              ? "text-violet-600 dark:text-violet-400"
              : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
          }`}
        >
          <span className="break-words flex-1 min-w-0">{label}</span>
          <span
            className={`text-[10px] mb-0.5 flex-shrink-0 transition-opacity ${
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
      <div className="flex-shrink-0 border-b border-slate-200 dark:border-white/6 bg-white dark:bg-zinc-950 px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 whitespace-nowrap">Filter:</span>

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
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-orange-600 dark:orange-400 ml-2" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedFieldConfig.type === "text" && (
              <div className="relative flex-1 sm:flex-initial">
                <input
                  value={textQuery}
                  onChange={(e) => setTextQuery(e.target.value)}
                  placeholder={`Search ${selectedFieldConfig.label.toLowerCase()}…`}
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl pl-3 pr-6 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors w-full sm:w-48 md:w-56"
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
                {RESPONSIBLE_PARTIES.map((party) => (
                  <option key={party} value={party}>
                    {party}
                  </option>
                ))}
              </select>
            )}

            {selectedFieldConfig.type === "select" && filterField === "isRoadmapActivity" && (
              <select
                value={selectQuery}
                onChange={(e) => setSelectQuery(e.target.value)}
                className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500 transition-colors"
              >
                <option value="">All</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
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
              <div className="flex items-center gap-1">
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
                      ? `All Stages (${tickets.length})`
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
                    <span className="font-mono text-[10.5px] opacity-75">{tickets.length}</span>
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
                Clear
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

      {/* Record Count Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 pt-2 sm:pt-3 pb-1 flex items-center justify-between">
        <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
          {filtered.length} record{filtered.length !== 1 ? "s" : ""}
          {stageFilter !== "All" || isFilteringActive ? " — filtered" : ""}
        </span>

        {!readOnly && onDeleteAll && tickets.length > 0 && (
          <button
            onClick={onDeleteAll}
            title="Permanently delete all records"
            className="px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors border border-rose-200 dark:border-rose-900/50 flex items-center gap-1.5 cursor-pointer"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18" />
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              <line x1="10" y1="11" x2="10" y2="17" />
              <line x1="14" y1="11" x2="14" y2="17" />
            </svg>
            <span>Delete All Records</span>
          </button>
        )}
      </div>

      {/* Main Table */}
      {filtered.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-zinc-500 text-sm">
          No records match the current filters.
        </div>
      ) : (
        <div className="flex-1 overflow-auto pb-6">
          <table className="w-full text-xs sm:text-sm border-separate border-spacing-0 table-fixed min-w-[2300px]">
            <thead ref={theadRef} className="sticky top-0 bg-slate-50 dark:bg-zinc-950 z-30">
              <tr>
                <th className="sticky left-0 bg-slate-50 dark:bg-zinc-950 z-40 text-left py-2.5 sm:py-3 pl-4 sm:pl-6 pr-3 w-36 align-bottom border-b border-slate-200 dark:border-white/8">
                  <div className="flex items-center gap-2">
                    {isSelectionActive && (
                      <input
                        type="checkbox"
                        checked={selectedIds.size > 0 && selectedIds.size === filtered.length}
                        onChange={handleSelectAllFiltered}
                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-zinc-700 text-orange-600 focus:ring-orange-500 cursor-pointer accent-orange-600 flex-shrink-0"
                      />
                    )}
                    <button
                      onClick={() => toggleSort("ticketId")}
                      className="w-full flex items-end justify-between gap-1 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors pb-0.5"
                    >
                      <span>ID</span>
                      {sortKey === "ticketId" && <span className="mb-0.5">{sortAsc ? "↑" : "↓"}</span>}
                    </button>
                  </div>
                </th>

                <th className="sticky left-36 bg-slate-50 dark:bg-zinc-950 z-40 text-left py-2.5 sm:py-3 px-3 w-64 align-bottom shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_6px_-2px_rgba(0,0,0,0.4)] border-r border-b border-slate-200/80 dark:border-white/8">
                  <button
                    onClick={() => toggleSort("title")}
                    className="w-full flex items-end justify-between gap-1 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors pb-0.5"
                  >
                    <span>Title</span>
                    {sortKey === "title" && <span className="mb-0.5">{sortAsc ? "↑" : "↓"}</span>}
                  </button>
                </th>

                <SortTh col="isRoadmapActivity" label="Roadmap" width="w-24" />
                <SortTh col="responsibleParty" label="Currently Responsible" width="w-32" />
                <SortTh col="functionalOwner" label="Functional Owner" width="w-48" />
                <SortTh col="currentStage" label="Stage" width="w-40" />
                <SortTh col="createdAt" label="Concept from Business" width="w-36" />
                <SortTh col="conceptNoteDate" label="Concept to KSL" width="w-36" />
                <SortTh col="brdCreationDate" label="BRD Creation" width="w-32" />
                <SortTh col="brdApprovalDate" label="BRD Approval" width="w-32" />
                <th className="text-left py-2.5 sm:py-3 px-3 w-36 align-bottom bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-white/8">
                  <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 leading-snug block pb-0.5">
                    Commercial Status
                  </span>
                </th>
                <SortTh col="kslReleaseDate" label="Release from KSL" width="w-32" />
                <SortTh col="stagingDate" label="Staging" width="w-28" />
                <SortTh col="qaStartDate" label="QA Start" width="w-28" />
                <SortTh col="qaDate" label="QA Completion" width="w-32" />
                <SortTh col="uatDate" label="UAT" width="w-28" />
                <SortTh col="projectedGoLive" label="Projected Go-Live" width="w-32" />
                <SortTh col="goLiveDate" label="Go-Live" width="w-28" />
                <th className="text-left py-2.5 sm:py-3 px-3 w-48 align-bottom bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-white/8">
                  <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 leading-snug block pb-0.5">
                    Remarks
                  </span>
                </th>
                <th className="text-right py-2.5 sm:py-3 pl-3 pr-4 sm:pr-6 w-28 align-bottom bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-white/8">
                  <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 leading-snug block pb-0.5">
                    Actions
                  </span>
                </th>
              </tr>
            </thead>

            {monthGroups.map(({ key, label, tickets: groupTickets }) => (
              <tbody key={key}>
                {/* Sticky Month Section Header Row */}
                <tr>
                  <td
                    colSpan={20}
                    style={{ top: `${headerHeight}px` }}
                    className="sticky z-20 bg-slate-100/95 dark:bg-zinc-900/95 backdrop-blur-md border-y border-slate-200 dark:border-white/10 py-2.5 pl-4 sm:pl-6 pr-4 shadow-2xs"
                  >
                    <div className="sticky left-4 sm:left-6 inline-flex items-center gap-2.5">
                      <span className="text-xs font-bold text-red-800 dark:text-red-400">
                        {label}
                      </span>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400">
                        {groupTickets.length} {groupTickets.length === 1 ? "ticket" : "tickets"}
                      </span>

                      {onExportMonth && (
                        <button
                          type="button"
                          onClick={() => onExportMonth(groupTickets)}
                          title={`Export ${label} tickets to Excel`}
                          className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 hover:text-orange-600 dark:hover:text-orange-400 bg-white dark:bg-zinc-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 border border-slate-200 dark:border-white/10 hover:border-orange-300 dark:hover:border-orange-800 px-2 py-0.5 rounded-lg transition-colors shadow-2xs cursor-pointer ml-1"
                        >
                          <svg
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          <span>Export</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>

                {/* Individual Ticket Rows */}
                {groupTickets.map((t) => {
                  const meta = STAGE_META[t.currentStage];
                  const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

                  const isProjected = t.currentStage === "Projected to Go Live";
                  const isLive = t.currentStage === "Live";

                  const projectedDate = isProjected ? t.goLiveDate : "";
                  const liveDate = isLive ? t.goLiveDate : "";

const parsedList = parseRemarks(t.notes || "").sort((a, b) =>
                    (b.date || "").localeCompare(a.date || "")
                  );
                  const latestRemark = parsedList[0];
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
                      <td className={`sticky left-0 ${isSelected ? "bg-orange-50 dark:bg-orange-950/30" : "bg-white dark:bg-zinc-950"} group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-10 py-2.5 sm:py-3 pl-4 sm:pl-6 pr-3 align-middle w-36 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5`}>
                        <div className="flex items-center gap-2">
                          {isSelectionActive && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleSelect(t.id)}
                              className="w-3.5 h-3.5 rounded border-slate-300 dark:border-zinc-700 text-orange-600 focus:ring-orange-500 cursor-pointer accent-orange-600 flex-shrink-0"
                            />
                          )}
                          <span className="font-mono text-xs text-slate-700 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 font-semibold transition-colors">
                            {t.ticketId || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                          </span>
                        </div>
                      </td>

                      <td className={`sticky left-36 ${isSelected ? "bg-orange-50 dark:bg-orange-950/30" : "bg-white dark:bg-zinc-950"} group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-10 py-2.5 sm:py-3 px-3 align-middle w-64 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_6px_-2px_rgba(0,0,0,0.4)] border-r border-b border-slate-200/80 dark:border-white/8`}>
                        <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 line-clamp-2 block leading-snug">
                          {t.title || <span className="italic text-slate-400 dark:text-zinc-600 font-normal">Untitled</span>}
                        </span>
                      </td>

                      <td className="py-2.5 sm:py-3 px-3 align-middle w-24 border-b border-slate-200/70 dark:border-white/5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={(e) => toggleRoadmap(e, t)}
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
                            {t.isRoadmapActivity ? "Yes" : "No"}
                          </span>
                        </button>
                      </td>

                      <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                            t.responsibleParty === "KonaSL"
                              ? "bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800/40"
                              : t.responsibleParty === "Nagad"
                              ? "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/40"
                              : "bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border-slate-200 dark:border-white/10"
                          }`}
                        >
                          {t.responsibleParty || "Unassigned"}
                        </span>
                      </td>

                      <td className="py-2.5 sm:py-3 px-3 align-middle w-48 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5">
                        <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 truncate block">
                          {t.functionalOwner || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                        </span>
                      </td>

                      <td className="py-2.5 sm:py-3 px-3 align-middle w-40 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                          {t.currentStage}
                        </span>
                      </td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-36 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.createdAt} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-36 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.conceptNoteDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.brdCreationDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.brdApprovalDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-36 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5">
                        {lastComm ? (
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${COMMERCIAL_STATUS_META[lastComm.status].bg} ${COMMERCIAL_STATUS_META[lastComm.status].text}`}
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
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.kslReleaseDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.stagingDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.qaStartDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.qaDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5"><DateCell value={t.uatDate} /></td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5">
                        <DateCell value={projectedDate} colorScheme="cyan" />
                      </td>
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap border-b border-slate-200/70 dark:border-white/5">
                        <DateCell value={liveDate} colorScheme="emerald" />
                      </td>

                      {/* Remarks column */}
                      <td className="py-2.5 sm:py-3 px-3 align-middle w-48 border-b border-slate-200/70 dark:border-white/5" onClick={(e) => e.stopPropagation()}>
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

                      <td className="py-2.5 sm:py-3 pl-3 pr-4 sm:pr-6 align-middle w-28 text-right border-b border-slate-200/70 dark:border-white/5" onClick={(e) => e.stopPropagation()}>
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
            ))}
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
              {!readOnly && !addingRemark && !editingRemarkId && (
                <button
                  type="button"
                  onClick={() => {
                    setAddingRemark(true);
                    setNewRemarkDate(getTodayString());
                    setNewRemarkText("");
                  }}
                  className="w-full py-2 px-3 border border-dashed border-orange-400/60 hover:border-orange-500 bg-orange-50/40 hover:bg-orange-50 dark:bg-orange-950/20 dark:hover:bg-orange-950/30 text-orange-700 dark:text-orange-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>+ Add New Remark</span>
                </button>
              )}

              {/* Add form */}
              {!readOnly && addingRemark && (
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
                              {!readOnly && (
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
                              )}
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