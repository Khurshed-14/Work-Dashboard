import { useState, useMemo, useEffect, useRef } from "react";
import { Ticket, Stage, STAGES, STAGE_META } from "./types";
import { formatDateShort, daysSince } from "./utils";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onDeleteAll?: () => void;
  onExportMonth?: (tickets: Ticket[]) => void;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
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
    return t.goLiveDate > today
      ? `Target Live ${formatDateShort(t.goLiveDate)}`
      : `Live ${formatDateShort(t.goLiveDate)}`;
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

function CompactTicketCard({
  t,
  scrollContainer,
  onOpen,
  onOpenGantt,
}: {
  t: Ticket;
  scrollContainer: HTMLDivElement | null;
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
      }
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

  return (
    <div
      ref={cardRef}
      onClick={onOpen}
      style={{
        transition: "opacity 380ms cubic-bezier(0.16, 1, 0.3, 1), transform 380ms cubic-bezier(0.16, 1, 0.3, 1)",
        willChange: "opacity, transform",
      }}
      className={`w-full text-left bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-xl overflow-hidden shadow-2xs hover:shadow-sm hover:border-slate-300 dark:hover:border-white/20 cursor-pointer group flex flex-col justify-between ${
        inView ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-5 scale-[0.97] pointer-events-none"
      }`}
    >
      <div className={`h-1 ${meta.dotColor}`} />

      <div className="p-3 flex-1 flex flex-col justify-between">
        <div>
          {/* Stage pill & Ticket ID */}
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span
              className={`inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
              <span className="truncate max-w-[110px]">{t.currentStage}</span>
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-500 flex-shrink-0 font-medium">
              {t.ticketId}
            </span>
          </div>

          {/* Title */}
          <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-snug line-clamp-2 min-h-[2rem] mb-1.5 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
            {t.title || (
              <span className="italic text-slate-400 dark:text-zinc-600 font-normal">
                Untitled ticket
              </span>
            )}
          </h3>

          {/* Ownership tags */}
          <div className="flex items-center gap-1 mb-2 flex-wrap">
            {t.responsibleParty && t.responsibleParty !== "Unassigned" && (
              <span
                className={`text-[8px] font-bold uppercase tracking-wider px-1 py-0.2 rounded border ${
                  t.responsibleParty === "KonaSL"
                    ? "bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800/40"
                    : "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/40"
                }`}
              >
                {t.responsibleParty}
              </span>
            )}
            {t.functionalOwner && (
              <span className="text-[8.5px] text-slate-500 dark:text-zinc-400 font-medium truncate max-w-[130px]">
                {t.functionalOwner}
              </span>
            )}
          </div>
        </div>

        {/* Footer date activity & Gantt */}
        <div>
          <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-100 dark:border-white/5">
            <span className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
              {activity}
            </span>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {age !== null && (
                <span className="text-[9px] text-slate-400 dark:text-zinc-500 tabular-nums">
                  {age === 0 ? "today" : `${age}d`}
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenGantt(t);
                }}
                title="View Gantt Chart"
                className="flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                Gantt
              </button>
            </div>
          </div>

          {t.notes && (
            <p className="mt-1.5 text-[9.5px] text-slate-400 dark:text-zinc-500 line-clamp-1 border-t border-slate-100 dark:border-white/5 pt-1">
              {t.notes}
            </p>
          )}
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
  onDeleteAll,
  onExportMonth,
}: Props) {
  const [selectedStage, setSelectedStage] = useState<Stage | "All">("All");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [scrollContainerNode, setScrollContainerNode] = useState<HTMLDivElement | null>(null);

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
        const dateA = a.conceptNoteDate && a.conceptNoteDate !== "N/A" ? a.conceptNoteDate : a.createdAt || "";
        const dateB = b.conceptNoteDate && b.conceptNoteDate !== "N/A" ? b.conceptNoteDate : b.createdAt || "";
        const dateCompare = dateB.localeCompare(dateA);
        if (dateCompare !== 0) return dateCompare;

        return b.ticketId.localeCompare(a.ticketId, undefined, { numeric: true });
      });

      return {
        key,
        label: map.get(key)!.label,
        tickets: sortedTickets,
      };
    });
  }, [stageFilteredTickets]);

  return (
    <div className="flex-1 flex h-full overflow-hidden bg-slate-50 dark:bg-zinc-950 relative">
      {/* Main card list area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        {/* Top bar */}
        <div className="flex-shrink-0 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200/80 dark:border-white/8 bg-white dark:bg-zinc-950 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-300">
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

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 dark:text-zinc-500 tabular-nums font-medium">
              {stageFilteredTickets.length} of {tickets.length} ticket{tickets.length !== 1 ? "s" : ""}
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

        {/* Scrollable Month-Grouped Cards View */}
        <div ref={setScrollContainerNode} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          {stageFilteredTickets.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400 dark:text-zinc-600 text-xs sm:text-sm">
              No tickets found for this stage.
            </div>
          ) : (
            <div className="space-y-6">
              {monthGroups.map(({ key, label, tickets: groupTickets }) => (
                <div key={key} className="space-y-2.5">
                  {/* Month group header */}
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/80 dark:border-white/10">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                        {label}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800/80 px-2 py-0.5 rounded-full">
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
                  </div>

                  {/* Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5">
                    {groupTickets.map((t) => (
                      <CompactTicketCard
                        key={t.id}
                        t={t}
                        scrollContainer={scrollContainerNode}
                        onOpen={() => onOpen(t)}
                        onOpenGantt={() => onOpenGantt(t)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Continuously Mounted Right Sidebar with Pure CSS Width & Content Animations */}
      <aside
        style={{
          transition: "width 300ms cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        className={`relative flex-shrink-0 h-full border-l border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-900/90 z-20 select-none ${
          isSidebarOpen ? "w-52 sm:w-60" : "w-10 hover:bg-slate-50 dark:hover:bg-zinc-850 cursor-pointer"
        }`}
        onClick={() => {
          if (!isSidebarOpen) setIsSidebarOpen(true);
        }}
      >
        {/* Protruding Ear Tab Button with rotating chevron */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsSidebarOpen((prev) => !prev);
          }}
          title={isSidebarOpen ? "Fold stage filter" : "Unfold stage filter"}
          className="absolute top-1/2 -left-6 -translate-y-1/2 z-30 w-6 h-12 rounded-l-xl flex items-center justify-center bg-white dark:bg-zinc-900 border-y border-l border-slate-300 dark:border-white/15 text-slate-500 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400 shadow-md hover:shadow-lg transition-colors cursor-pointer"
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
            style={{
              transition: "transform 300ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className={isSidebarOpen ? "rotate-0" : "rotate-180"}
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>

        {/* 1. Folded Strip View (Smoothly fades in/out based on isSidebarOpen) */}
        <div
          style={{
            transition: "opacity 200ms ease-out",
          }}
          className={`absolute inset-0 flex flex-col items-center justify-between py-4 select-none ${
            isSidebarOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <div className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition-colors">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
          </div>

          <div className="flex-1 flex items-center justify-center py-4">
            <div className="flex items-center gap-1.5 [writing-mode:vertical-rl] rotate-180 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              <span>Filter by Stage</span>
              {selectedStage !== "All" && (
                <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />
              )}
            </div>
          </div>
        </div>

        {/* 2. Expanded Sidebar Content (Fixed 240px inner wrapper with fade & slide transition) */}
        <div
          style={{
            transition: "opacity 250ms ease-out, transform 250ms ease-out",
          }}
          className={`w-52 sm:w-60 h-full flex flex-col overflow-hidden ${
            isSidebarOpen ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2 pointer-events-none"
          }`}
        >
          <div className="p-3 border-b border-slate-100 dark:border-white/8 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                Stages
              </span>
              <span className="text-[10px] text-slate-400 font-mono">({STAGES.length})</span>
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

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {/* All Stages */}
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
                className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums font-mono ${
                  selectedStage === "All"
                    ? "bg-white/20 text-white font-bold"
                    : "bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400"
                }`}
              >
                {tickets.length}
              </span>
            </button>

            <div className="my-1.5 border-t border-slate-100 dark:border-white/5" />

            {/* Individual Stages */}
            {STAGES.map((s) => {
              const isSelected = selectedStage === s;
              const count = stageCounts[s] || 0;
              const meta = STAGE_META[s];

              return (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSelectedStage(s)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer group ${
                    isSelected
                      ? "bg-orange-500 text-white font-bold shadow-xs"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate mr-1.5">
                    <span
                      className={`w-2 h-2 rounded-full flex-shrink-0 transition-transform ${
                        isSelected ? "bg-white ring-1 ring-white" : meta.dotColor
                      } group-hover:scale-110`}
                    />
                    <span className="truncate">{s}</span>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums font-mono flex-shrink-0 ${
                      isSelected
                        ? "bg-white/20 text-white font-bold"
                        : count > 0
                        ? "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300"
                        : "text-slate-400 dark:text-zinc-600"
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
    </div>
  );
}