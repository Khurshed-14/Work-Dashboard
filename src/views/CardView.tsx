import { useState, useMemo, useEffect, useRef } from "react";
import { Ticket, Stage, STAGES, STAGE_META } from "./types";
import { formatDateShort, daysSince, parseRemarks } from "./utils";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onUpdateTicket?: (ticket: Ticket) => void;
  onDeleteAll?: () => void;
  onDeleteSelected?: (ids: string[]) => void;
  onExportMonth?: (tickets: Ticket[]) => void;
  onExportSelected?: (tickets: Ticket[]) => void;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function lastActivity(t: Ticket): string {
  const today = getTodayString();

  if (t.goLiveDate) {
    if (t.currentStage === "Projected to Go Live") {
      return `Target Live ${formatDateShort(t.goLiveDate)}`;
    }
    return `Live ${formatDateShort(t.goLiveDate)}`;
  }
  if (t.uatDate) {
    return t.uatDate > today
      ? `UAT target ${formatDateShort(t.uatDate)}`
      : `UAT ${formatDateShort(t.uatDate)}`;
  }
  if (t.qaDate) {
    return t.qaDate > today
      ? `QA target ${formatDateShort(t.qaDate)}`
      : `QA done ${formatDateShort(t.qaDate)}`;
  }
  if (t.qaStartDate) {
    return t.qaStartDate > today
      ? `QA starts ${formatDateShort(t.qaStartDate)}`
      : `QA started ${formatDateShort(t.qaStartDate)}`;
  }
  if (t.stagingDate) {
    return t.stagingDate > today
      ? `Staging target ${formatDateShort(t.stagingDate)}`
      : `Staged ${formatDateShort(t.stagingDate)}`;
  }
  if (t.kslReleaseDate) {
    return t.kslReleaseDate > today
      ? `KSL target ${formatDateShort(t.kslReleaseDate)}`
      : `KSL rel. ${formatDateShort(t.kslReleaseDate)}`;
  }

  const last = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];
  if (last) {
    return `Comm: ${last.status === "Returned for Revision" ? "Returned" : last.status}`;
  }
  if (t.brdApprovalDate) {
    return `BRD app. ${formatDateShort(t.brdApprovalDate)}`;
  }
  if (t.brdCreationDate) {
    return `BRD draft ${formatDateShort(t.brdCreationDate)}`;
  }
  if (t.conceptNoteDate && t.conceptNoteDate !== "N/A") {
    return `Concept ${formatDateShort(t.conceptNoteDate)}`;
  }
  if (t.createdAt && t.createdAt !== "N/A") {
    return `Created ${formatDateShort(t.createdAt)}`;
  }
  return "No activity yet";
}

function getConceptNoteMonthMeta(dateStr?: string): {
  key: string;
  label: string;
} {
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

function CompactTicketCard({
  t,
  scrollContainer,
  isSelected,
  isSelectionActive,
  onContextMenu,
  onToggleSelect,
  onOpen,
  onOpenGantt,
}: {
  t: Ticket;
  scrollContainer: HTMLDivElement | null;
  isSelected: boolean;
  isSelectionActive: boolean;
  onContextMenu: (e: React.MouseEvent, ticket: Ticket) => void;
  onToggleSelect: (e: React.MouseEvent) => void;
  onOpen: () => void;
  onOpenGantt: (t: Ticket) => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = cardRef.current;
    if (!node || !scrollContainer) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
      },
      {
        root: scrollContainer,
        threshold: 0.05,
        rootMargin: "0px 0px -30px 0px",
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollContainer]);

  const meta = STAGE_META[t.currentStage];
  const age =
    t.conceptNoteDate && t.conceptNoteDate !== "N/A"
      ? daysSince(t.conceptNoteDate)
      : t.createdAt && t.createdAt !== "N/A"
        ? daysSince(t.createdAt)
        : null;
  const activity = lastActivity(t);

  const isUrgent = /^\[URGENT\]/i.test(t.title || "");
  const cleanTitle = (t.title || "").replace(/^\[URGENT\]\s*/i, "");

  const remarks = parseRemarks(t.notes || "").sort((a, b) =>
    (b.date || "").localeCompare(a.date || ""),
  );
  const latestText = remarks[0]?.text;

  return (
    <div
      ref={cardRef}
      onClick={() => {
        if (isSelectionActive) {
          onToggleSelect({ stopPropagation: () => {} } as any);
        } else {
          onOpen();
        }
      }}
      onContextMenu={(e) => onContextMenu(e, t)}
      style={{
        transition:
          "opacity 380ms cubic-bezier(0.16, 1, 0.3, 1), transform 380ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 200ms ease, border-color 200ms ease",
        willChange: "opacity, transform",
      }}
      className={`relative w-full text-left ${meta.badgeBg} border rounded-xl overflow-hidden shadow-2xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer group flex flex-col justify-between ${
        isSelected
          ? "border-orange-500 ring-2 ring-orange-500/20 dark:ring-orange-500/30"
          : "border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25"
      } ${
        inView
          ? "opacity-100 translate-y-0 scale-100"
          : "opacity-0 translate-y-5 scale-[0.97] pointer-events-none"
      }`}
    >
      <div className="p-4 flex-1 flex flex-col justify-between bg-gradient-to-br from-white/80 via-white/60 to-white/35 dark:from-zinc-900/85 dark:via-zinc-900/75 dark:to-zinc-900/60">
        {/* Top Section: Stage, Urgent Flag, ID, Title & Ownership */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {isSelectionActive && (
                <input
                  type="checkbox"
                  checked={isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(e);
                  }}
                  onChange={() => {}}
                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-zinc-700 text-orange-600 focus:ring-orange-500 cursor-pointer accent-orange-600 flex-shrink-0"
                />
              )}
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-md bg-white/90 dark:bg-zinc-800/90 border border-slate-200/60 dark:border-white/10 shadow-2xs ${meta.badgeText}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                <span className="truncate max-w-[110px]">{t.currentStage}</span>
              </span>

              {isUrgent && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 flex-shrink-0">
                  Urgent
                </span>
              )}
            </div>

            <span className="font-mono text-[11px] font-medium tracking-wider text-slate-400 dark:text-zinc-500 flex-shrink-0">
              {t.ticketId}
            </span>
          </div>

          {/* Title */}
          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug line-clamp-2 mb-2 group-hover:text-slate-950 dark:group-hover:text-white transition-colors">
            {cleanTitle || (
              <span className="italic text-slate-400 dark:text-zinc-500 font-normal">
                Untitled initiative
              </span>
            )}
          </h3>

          {/* Ownership Subtitle */}
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-zinc-400 min-w-0">
            {t.responsibleParty && t.responsibleParty !== "Unassigned" && (
              <span className="font-semibold text-slate-700 dark:text-zinc-200 flex-shrink-0">
                {t.responsibleParty}
              </span>
            )}
            {t.responsibleParty &&
              t.responsibleParty !== "Unassigned" &&
              t.functionalOwner && (
                <span className="text-slate-300 dark:text-zinc-600">·</span>
              )}
            {t.functionalOwner && (
              <span className="truncate text-slate-500 dark:text-zinc-400">
                {t.functionalOwner}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Section: Milestone & Latest Note */}
        <div className="mt-4 pt-2.5 border-t border-slate-900/6 dark:border-white/10">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 truncate">
              {activity}
            </span>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              {age !== null && (
                <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                  {age === 0 ? "Today" : `${age}d`}
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenGantt(t);
                }}
                title="View Timeline"
                className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white/95 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-zinc-700 hover:border-slate-300 transition-colors cursor-pointer shadow-2xs"
              >
                Timeline
              </button>
            </div>
          </div>

          {/* Latest Update Note */}
          <p
            className={`text-[11px] line-clamp-1 ${
              latestText
                ? "text-slate-600 dark:text-zinc-400"
                : "text-slate-400 dark:text-zinc-500 italic"
            }`}
          >
            {latestText || "No status updates logged"}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CardView({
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
  const [selectedStage, setSelectedStage] = useState<Stage | "All">("All");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [scrollContainerNode, setScrollContainerNode] =
    useState<HTMLDivElement | null>(null);

  // Selection & Right-click menu state
  const [isSelectionActive, setIsSelectionActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    ticket: Ticket;
  } | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  useEffect(() => {
    const handleCloseMenu = () => setContextMenu(null);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (contextMenu) {
          setContextMenu(null);
        } else if (showBatchDeleteConfirm) {
          setShowBatchDeleteConfirm(false);
        } else if (isSelectionActive) {
          handleExitSelection();
        }
      }
    };

    window.addEventListener("click", handleCloseMenu);
    window.addEventListener("scroll", handleCloseMenu, true);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("click", handleCloseMenu);
      window.removeEventListener("scroll", handleCloseMenu, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu, showBatchDeleteConfirm, isSelectionActive]);

  const stageCounts = useMemo(() => {
    return STAGES.reduce<Record<string, number>>((acc, s) => {
      acc[s] = tickets.filter((t) => t.currentStage === s).length;
      return acc;
    }, {});
  }, [tickets]);

  const stageFilteredTickets = useMemo(() => {
    if (selectedStage === "All") return tickets;
    return tickets.filter((t) => t.currentStage === selectedStage);
  }, [tickets, selectedStage]);

  const monthGroups = useMemo(() => {
    const map = new Map<string, { label: string; tickets: Ticket[] }>();

    stageFilteredTickets.forEach((t) => {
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

    return sortedKeys.map((key) => {
      const sortedTickets = [...map.get(key)!.tickets].sort((a, b) => {
        const dateA =
          a.conceptNoteDate && a.conceptNoteDate !== "N/A"
            ? a.conceptNoteDate
            : a.createdAt || "";
        const dateB =
          b.conceptNoteDate && b.conceptNoteDate !== "N/A"
            ? b.conceptNoteDate
            : b.createdAt || "";
        const dateCompare = dateB.localeCompare(dateA);
        if (dateCompare !== 0) return dateCompare;

        return b.ticketId.localeCompare(a.ticketId, undefined, {
          numeric: true,
        });
      });

      return {
        key,
        label: map.get(key)!.label,
        tickets: sortedTickets,
      };
    });
  }, [stageFilteredTickets]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCardContextMenu = (e: React.MouseEvent, ticket: Ticket) => {
    e.preventDefault();
    e.stopPropagation();

    const x = Math.min(e.clientX, window.innerWidth - 205);
    const y = Math.min(e.clientY, window.innerHeight - 190);

    setContextMenu({ x, y, ticket });
  };

  const handleContextMenuSelect = (ticket: Ticket) => {
    setIsSelectionActive(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ticket.id)) {
        next.delete(ticket.id);
      } else {
        next.add(ticket.id);
      }
      return next;
    });
    setContextMenu(null);
  };

  const handleContextMenuToggleRoadmap = (ticket: Ticket) => {
    if (readOnly || !onUpdateTicket) return;
    onUpdateTicket({
      ...ticket,
      isRoadmapActivity: !ticket.isRoadmapActivity,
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

  const handleSelectAllFiltered = () => {
    if (selectedIds.size === stageFilteredTickets.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(stageFilteredTickets.map((t) => t.id)));
    }
  };

  const handleConfirmBatchDelete = () => {
    if (onDeleteSelected && selectedIds.size > 0) {
      onDeleteSelected(Array.from(selectedIds));
      handleExitSelection();
      setShowBatchDeleteConfirm(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex h-full overflow-hidden bg-slate-50 dark:bg-zinc-950 relative">
      {/* Main card list area */}
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden min-w-0">
        {/* Top bar */}
        <div className="flex-shrink-0 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200/80 dark:border-white/8 bg-white dark:bg-zinc-950 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-200">
              Concept Note Schedule
            </span>
            {selectedStage !== "All" && (
              <button
                onClick={() => setSelectedStage("All")}
                className="text-[10px] text-orange-600 dark:text-orange-400 font-semibold px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/50 transition-colors cursor-pointer"
              >
                Filtered: {selectedStage} ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 pr-10">
            <span className="text-xs text-slate-500 dark:text-zinc-500 tabular-nums font-medium">
              {stageFilteredTickets.length} of {tickets.length} initiative
              {tickets.length !== 1 ? "s" : ""}
            </span>

            {!readOnly && onDeleteAll && tickets.length > 0 && (
              <button
                onClick={onDeleteAll}
                title="Delete all records"
                className="px-2 py-0.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors border border-rose-200 dark:border-rose-900/50 flex items-center gap-1 cursor-pointer"
              >
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
                <span>Delete All</span>
              </button>
            )}
          </div>
        </div>

        {/* Selection Toolbar */}
        {isSelectionActive && (
          <div className="flex-shrink-0 bg-orange-50 dark:bg-orange-950/40 border-b border-orange-200 dark:border-orange-900/50 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 shadow-xs animate-in slide-in-from-top-2 duration-150">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-orange-950 dark:text-orange-200">
                {selectedIds.size} of {stageFilteredTickets.length} selected
              </span>

              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="text-xs font-medium text-orange-700 dark:text-orange-300 underline hover:text-orange-900 dark:hover:text-orange-100 cursor-pointer ml-1"
              >
                {selectedIds.size === stageFilteredTickets.length
                  ? "Deselect All"
                  : "Select All"}
              </button>
            </div>

            <div className="flex items-center gap-2 pr-10">
              {onExportSelected && (
                <button
                  type="button"
                  onClick={() => {
                    const toExport = tickets.filter((t) =>
                      selectedIds.has(t.id),
                    );
                    if (toExport.length > 0) onExportSelected(toExport);
                  }}
                  disabled={selectedIds.size === 0}
                  className="px-2.5 py-1 bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-zinc-200 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/10 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <svg
                    width="12"
                    height="12"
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
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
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

        {/* Scrollable Month-Grouped Cards View */}
        <div
          ref={setScrollContainerNode}
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-6 pr-12 sm:pr-14"
        >
          {stageFilteredTickets.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400 dark:text-zinc-600 text-xs sm:text-sm">
              No initiatives found for this stage.
            </div>
          ) : (
            <div>
              {monthGroups.map(
                ({ key, label, tickets: groupTickets }, groupIdx) => (
                  <div key={key} className={groupIdx === 0 ? "mb-6" : "my-6"}>
                    {/* Sticky Month group header with Stage Breakdown */}
                    <div className="sticky top-0 z-10 bg-slate-50/95 dark:bg-zinc-950/95 backdrop-blur-md py-3 -mx-4 sm:-mx-6 px-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                          {label}
                        </h2>

                        {/* Stage distribution pills for quick CXO scanning */}
                        <div className="hidden md:flex items-center gap-1.5">
                          {STAGES.map((stage) => {
                            const count = groupTickets.filter(
                              (item) => item.currentStage === stage,
                            ).length;
                            if (count === 0) return null;
                            const sMeta = STAGE_META[stage];
                            return (
                              <span
                                key={stage}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-white/10 px-2 py-0.5 rounded-full"
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${sMeta.dotColor}`}
                                />
                                <span>
                                  {count} {stage}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-zinc-300 bg-slate-200/70 dark:bg-zinc-800 px-2.5 py-0.5 rounded-full">
                          {groupTickets.length}{" "}
                          {groupTickets.length === 1
                            ? "initiative"
                            : "initiatives"}
                        </span>

                        {onExportMonth && (
                          <button
                            type="button"
                            onClick={() => onExportMonth(groupTickets)}
                            title={`Export ${label} initiatives to Excel`}
                            className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 hover:text-orange-600 dark:hover:text-orange-400 bg-white dark:bg-zinc-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 border border-slate-200 dark:border-white/10 hover:border-orange-300 dark:hover:border-orange-800 px-2.5 py-0.5 rounded-lg transition-colors shadow-2xs cursor-pointer"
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
                    </div>

                    {/* Cards Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 pt-3.5">
                      {groupTickets.map((t) => (
                        <CompactTicketCard
                          key={t.id}
                          t={t}
                          scrollContainer={scrollContainerNode}
                          isSelected={selectedIds.has(t.id)}
                          isSelectionActive={isSelectionActive}
                          onContextMenu={handleCardContextMenu}
                          onToggleSelect={() => toggleSelect(t.id)}
                          onOpen={() => onOpen(t)}
                          onOpenGantt={() => onOpenGantt(t)}
                        />
                      ))}
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      </div>

      {/* Smooth Fade Stage Filter Drawer */}
      {/* Collapsed Slim Rail */}
      <div
        onClick={() => setIsSidebarOpen(true)}
        className={`absolute right-0 inset-y-0 z-20 w-10 border-l border-slate-200 dark:border-white/8 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xs flex flex-col items-center justify-between py-4 select-none cursor-pointer transition-opacity duration-200 ease-out ${
          isSidebarOpen
            ? "opacity-0 pointer-events-none"
            : "opacity-100 delay-100"
        }`}
      >
        <div className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition-colors">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
        </div>

        <div className="flex-1 flex items-center justify-center py-4">
          <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 whitespace-nowrap">
            Filter by Stage
          </span>
        </div>
      </div>

      {/* Collapsed Rail Toggle Handle */}
      <button
        type="button"
        onClick={() => setIsSidebarOpen(true)}
        title="Unfold stage filter"
        className={`absolute top-1/2 right-10 -translate-y-1/2 z-20 w-6 h-12 rounded-l-xl flex items-center justify-center bg-white dark:bg-zinc-900 border-y border-l border-slate-300 dark:border-white/15 text-slate-500 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400 shadow-md transition-opacity duration-200 ease-out cursor-pointer ${
          isSidebarOpen
            ? "opacity-0 pointer-events-none"
            : "opacity-100 delay-100"
        }`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="rotate-180"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>

      {/* Expanded Drawer Panel */}
      <aside
        aria-hidden={!isSidebarOpen}
        className={`absolute right-0 inset-y-0 z-30 w-56 sm:w-64 border-l border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-xl select-none transition-all duration-250 ease-out ${
          isSidebarOpen
            ? "opacity-100 translate-x-0 pointer-events-auto"
            : "opacity-0 translate-x-3 pointer-events-none"
        }`}
      >
        {/* Attached Toggle Tab Handle */}
        <button
          type="button"
          onClick={() => setIsSidebarOpen(false)}
          title="Fold stage filter"
          className="absolute top-1/2 -left-6 -translate-y-1/2 z-40 w-6 h-12 rounded-l-xl flex items-center justify-center bg-white dark:bg-zinc-900 border-y border-l border-slate-300 dark:border-white/15 text-slate-500 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400 shadow-md cursor-pointer"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>

        {/* Header & Stage list */}
        <div className="w-full h-full flex flex-col overflow-hidden">
          <div className="px-3 py-2.5 sm:py-3 border-b border-slate-200/80 dark:border-white/8 flex items-center justify-between flex-shrink-0 bg-white dark:bg-zinc-900">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                Stages
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                ({STAGES.length})
              </span>
            </div>

            {selectedStage !== "All" && (
              <button
                type="button"
                onClick={() => setSelectedStage("All")}
                className="text-[10px] text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            <button
              type="button"
              onClick={() => setSelectedStage("All")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                selectedStage === "All"
                  ? "bg-orange-500 text-white font-bold shadow-xs"
                  : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
              }`}
            >
              <span>All Stages</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full tabular-nums font-mono font-bold ${
                  selectedStage === "All"
                    ? "bg-white/25 text-white"
                    : "bg-slate-200 dark:bg-zinc-700 text-slate-800 dark:text-zinc-100 border border-slate-300/70 dark:border-white/10"
                }`}
              >
                {tickets.length}
              </span>
            </button>

            <div className="my-1.5 border-t border-slate-100 dark:border-white/5" />

            {STAGES.map((s) => {
              const isSelected = selectedStage === s;
              const count = stageCounts[s] || 0;
              const meta = STAGE_META[s];

              return (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSelectedStage(s)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer group ${
                    isSelected
                      ? "bg-orange-500 text-white font-bold shadow-xs"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 mr-1.5 flex-1">
                    <span
                      className={`w-2 h-2 rounded-full flex-shrink-0 ${
                        isSelected ? "bg-white" : meta.dotColor
                      }`}
                    />
                    <span className="truncate">{s}</span>
                  </div>
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums font-mono font-bold flex-shrink-0 ${
                      isSelected
                        ? "bg-white/25 text-white"
                        : count > 0
                          ? "bg-slate-200 dark:bg-zinc-700 text-slate-800 dark:text-zinc-100 border border-slate-300/70 dark:border-white/10"
                          : "bg-slate-100 dark:bg-zinc-800/60 text-slate-400 dark:text-zinc-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 min-w-[185px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/15 rounded-xl shadow-xl py-1 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 dark:text-zinc-500 border-b border-slate-100 dark:border-white/5 truncate">
            {contextMenu.ticket.ticketId}
          </div>

          <button
            type="button"
            onClick={() => handleContextMenuSelect(contextMenu.ticket)}
            className="w-full text-left px-3 py-2 text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-600 dark:hover:text-orange-400 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              {selectedIds.has(contextMenu.ticket.id) && (
                <polyline points="9 11 12 14 22 4" />
              )}
            </svg>
            <span>
              {selectedIds.has(contextMenu.ticket.id) ? "Deselect" : "Select"}
            </span>
          </button>

          {/* Add to / Remove from Roadmap option */}
          {!readOnly && onUpdateTicket && (
            <button
              type="button"
              onClick={() => handleContextMenuToggleRoadmap(contextMenu.ticket)}
              className="w-full text-left px-3 py-1.5 text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-600 dark:hover:text-orange-400 flex items-center gap-2 cursor-pointer transition-colors"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                <line x1="4" y1="22" x2="4" y2="15" />
              </svg>
              <span>
                {contextMenu.ticket.isRoadmapActivity
                  ? "Remove from Roadmap"
                  : "Add to Roadmap"}
              </span>
            </button>
          )}

          {/* Export via right-click option */}
          {onExportSelected && (
            <button
              type="button"
              onClick={() => handleContextMenuExport(contextMenu.ticket)}
              className="w-full text-left px-3 py-1.5 text-slate-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-600 dark:hover:text-orange-400 flex items-center gap-2 cursor-pointer transition-colors"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>
                Export{" "}
                {selectedIds.has(contextMenu.ticket.id) && selectedIds.size > 1
                  ? `(${selectedIds.size})`
                  : ""}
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
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>Open Details</span>
          </button>
        </div>
      )}

      {/* Confirmation Modal for Deleting Selected Cards */}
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
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete Selected Cards?
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {selectedIds.size} ticket{selectedIds.size !== 1 ? "s" : ""}{" "}
                  chosen
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-5 leading-relaxed">
              Are you sure you want to permanently delete these{" "}
              <b className="text-rose-600 dark:text-rose-400">
                {selectedIds.size} selected ticket
                {selectedIds.size !== 1 ? "s" : ""}
              </b>
              ? This action cannot be undone.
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
    </div>
  );
}