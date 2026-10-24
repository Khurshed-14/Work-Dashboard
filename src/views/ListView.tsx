import { useState, useMemo, useEffect, type CSSProperties } from "react";
import {
  Ticket,
  Stage,
  ResponsibleParty,
  STAGES,
  STAGE_META,
  COMMERCIAL_STATUS_META,
  COMMERCIAL_STATUSES,
  RESPONSIBLE_PARTIES,
} from "@/types/types";
import { formatDateShort } from "@/features/tickets/utils/utils";
import { useScrollRevealGroup } from "@/hooks/useScrollRevealGroup";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onUpdateTicket: (ticket: Ticket) => void;
  onDeleteAll?: () => void;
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
  { key: "createdAt", label: "Concept Note Creation Date", type: "date" },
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

export default function ListView({ tickets, readOnly = false, onOpen, onOpenGantt, onUpdateTicket, onDeleteAll }: Props) {
  const revealRef = useScrollRevealGroup<HTMLDivElement>();
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [stageFilter, setStageFilter] = useState<Stage | "All">("All");

  const [filterField, setFilterField] = useState<FilterField>("all");
  const [textQuery, setTextQuery] = useState("");
  const [selectQuery, setSelectQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [editingRemarksTicket, setEditingRemarksTicket] = useState<Ticket | null>(null);
  const [remarksDraft, setRemarksDraft] = useState("");

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && editingRemarksTicket) {
        setEditingRemarksTicket(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingRemarksTicket]);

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

  function openRemarksModal(t: Ticket) {
    if (readOnly) {
      onOpen(t);
      return;
    }
    setEditingRemarksTicket(t);
    setRemarksDraft(t.notes || "");
  }

  function saveRemarks() {
    if (!editingRemarksTicket || readOnly) return;
    onUpdateTicket({
      ...editingRemarksTicket,
      notes: remarksDraft.trim() || undefined,
    });
    setEditingRemarksTicket(null);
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
      <th className={`text-left py-2.5 sm:py-3 px-3 align-bottom font-medium ${width}`}>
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

  const isFilteringActive = Boolean(textQuery || selectQuery || dateFrom || dateTo);

  return (
    <div ref={revealRef} className="flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-50 dark:bg-zinc-950">
      {/* Filter and control bar */}
      <div className="flex-shrink-0 border-b border-slate-200 dark:border-white/6 bg-white dark:bg-zinc-950 px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap flex-1 min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 whitespace-nowrap">Filter:</span>

            <select
              value={filterField}
              onChange={(e) => handleFieldChange(e.target.value as FilterField)}
              className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 sm:px-2.5 py-1 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-violet-500 transition-colors"
            >
              {FILTER_FIELD_OPTIONS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>

            {selectedFieldConfig.type === "text" && (
              <div className="relative flex-1 sm:flex-initial">
                <input
                  value={textQuery}
                  onChange={(e) => setTextQuery(e.target.value)}
                  placeholder={`Search ${selectedFieldConfig.label.toLowerCase()}…`}
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg pl-2.5 pr-6 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors w-full sm:w-48 md:w-56"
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
                className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 sm:px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 transition-colors"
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
                className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 sm:px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 transition-colors"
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
                className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 sm:px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 transition-colors"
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
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-zinc-300 focus:outline-none focus:border-violet-500 transition-colors"
                  title="From Date"
                />
                <span className="text-slate-400 text-xs">→</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-zinc-300 focus:outline-none focus:border-violet-500 transition-colors"
                  title="To Date"
                />
              </div>
            )}

            {isFilteringActive && (
              <button
                onClick={clearAllFilters}
                className="text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors font-medium cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Stage pills (horizontal scrollable on phones) */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5">
            <button
              onClick={() => setStageFilter("All")}
              className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors flex-shrink-0 cursor-pointer ${
                stageFilter === "All"
                  ? "bg-slate-900 text-white dark:bg-zinc-700 dark:text-white"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-slate-100 dark:bg-transparent"
              }`}
            >
              All <span className="opacity-60 ml-0.5">{tickets.length}</span>
            </button>
            {STAGES.map((s) => {
              const meta = STAGE_META[s];
              const active = stageFilter === s;
              return (
                <button
                  key={s}
                  onClick={() => setStageFilter(s)}
                  className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium transition-colors flex-shrink-0 cursor-pointer ${
                    active
                      ? `${meta.badgeBg}${meta.badgeText}`
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-slate-100 dark:bg-transparent"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? meta.dotColor : "bg-slate-400 dark:bg-zinc-700"
                    }`}
                  />
                  <span>{s}</span>
                  {stageCounts[s] > 0 && (
                    <span className={active ? "opacity-75" : "text-slate-500 dark:text-zinc-400"}>
                      {stageCounts[s]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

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

      {/* Main Table: Sticky ID (left-0) and Sticky Title (left-32) */}
      {filtered.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-zinc-500 text-sm">
          No records match the current filters.
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto pb-6">
          <table className="w-full text-xs sm:text-sm border-collapse table-fixed min-w-[2260px]">
            <thead className="sticky top-0 bg-slate-50 dark:bg-zinc-950 z-20">
              <tr className="border-b border-slate-200 dark:border-white/8">
                {/* 1. Locked Ticket ID Column (flush left edge) */}
                <th className="sticky left-0 bg-slate-50 dark:bg-zinc-950 z-30 text-left py-2.5 sm:py-3 pl-4 sm:pl-6 pr-3 w-32 align-bottom">
                  <button
                    onClick={() => toggleSort("ticketId")}
                    className="w-full flex items-end justify-between gap-1 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors pb-0.5"
                  >
                    <span>ID</span>
                    {sortKey === "ticketId" && <span className="mb-0.5">{sortAsc ? "↑" : "↓"}</span>}
                  </button>
                </th>

                {/* 2. Locked Title Column (adjacent to ID, with border & shadow to block horizontal scrolling bleed) */}
                <th className="sticky left-32 bg-slate-50 dark:bg-zinc-950 z-30 text-left py-2.5 sm:py-3 px-3 w-64 align-bottom shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_6px_-2px_rgba(0,0,0,0.4)] border-r border-slate-200/80 dark:border-white/8">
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
                <SortTh col="createdAt" label="Concept Creation" width="w-36" />
                <SortTh col="conceptNoteDate" label="Concept to KSL" width="w-36" />
                <SortTh col="brdCreationDate" label="BRD Creation" width="w-32" />
                <SortTh col="brdApprovalDate" label="BRD Approval" width="w-32" />
                <th className="text-left py-2.5 sm:py-3 px-3 w-36 align-bottom">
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
                <th className="text-left py-2.5 sm:py-3 px-3 w-48 align-bottom">
                  <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 leading-snug block pb-0.5">
                    Remarks
                  </span>
                </th>
                <th className="text-right py-2.5 sm:py-3 pl-3 pr-4 sm:pr-6 w-28 align-bottom">
                  <span className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 leading-snug block pb-0.5">
                    Actions
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t, i) => {
                const meta = STAGE_META[t.currentStage];
                const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

                const isProjected = t.currentStage === "Projected to Go Live";
                const isLive = t.currentStage === "Live";

                const projectedDate = isProjected ? t.goLiveDate : "";
                const liveDate = isLive ? t.goLiveDate : "";

                return (
                  <tr
                    key={t.id}
                    data-reveal="fade"
                    style={{ "--reveal-delay": `${Math.min(i, 12) * 18}ms` } as CSSProperties}
                    onClick={() => onOpen(t)}
                    className="border-b border-slate-200/70 dark:border-white/5 hover:bg-slate-100/70 dark:hover:bg-white/[0.025] cursor-pointer transition-colors group"
                  >
                    {/* 1. Locked ID: Solid background matching container */}
                    <td className="sticky left-0 bg-white dark:bg-zinc-950 group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-10 py-2.5 sm:py-3 pl-4 sm:pl-6 pr-3 align-middle w-32 whitespace-nowrap">
                      <span className="font-mono text-xs text-slate-700 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 font-semibold transition-colors">
                        {t.ticketId || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </span>
                    </td>

                    {/* 2. Locked Title: Solid background, right shadow & divider */}
                    <td className="sticky left-32 bg-white dark:bg-zinc-950 group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-10 py-2.5 sm:py-3 px-3 align-middle w-64 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_6px_-2px_rgba(0,0,0,0.4)] border-r border-slate-200/80 dark:border-white/8">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 line-clamp-2 block leading-snug">
                        {t.title || <span className="italic text-slate-400 dark:text-zinc-600 font-normal">Untitled</span>}
                      </span>
                    </td>

                    {/* 3. Roadmap Checkbox */}
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-24" onClick={(e) => e.stopPropagation()}>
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

                    <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap">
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

                    <td className="py-2.5 sm:py-3 px-3 align-middle w-48 whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 truncate block">
                        {t.functionalOwner || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </span>
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 align-middle w-40 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                        {t.currentStage}
                      </span>
                    </td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-36 whitespace-nowrap"><DateCell value={t.createdAt} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-36 whitespace-nowrap"><DateCell value={t.conceptNoteDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.brdCreationDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.brdApprovalDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-36 whitespace-nowrap">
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
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.kslReleaseDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.stagingDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.qaStartDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap"><DateCell value={t.qaDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap"><DateCell value={t.uatDate} /></td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-32 whitespace-nowrap">
                      <DateCell value={projectedDate} colorScheme="cyan" />
                    </td>
                    <td className="py-2.5 sm:py-3 px-3 align-middle w-28 whitespace-nowrap">
                      <DateCell value={liveDate} colorScheme="emerald" />
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 align-middle w-48" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openRemarksModal(t)}
                        title="Click to view and edit remarks"
                        className="text-left text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 block truncate underline decoration-dotted decoration-slate-300 dark:decoration-zinc-700 hover:decoration-slate-500 transition-colors w-full cursor-pointer"
                      >
                        {t.notes || <span className="italic text-slate-300 dark:text-zinc-600">+ Add remarks</span>}
                      </button>
                    </td>

                    <td className="py-2.5 sm:py-3 pl-3 pr-4 sm:pr-6 align-middle w-28 text-right" onClick={(e) => e.stopPropagation()}>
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

      {/* Editable Remarks Modal */}
      {editingRemarksTicket && (
        <div
          onClick={() => setEditingRemarksTicket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs cursor-pointer animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 sm:p-5 overflow-hidden cursor-default animate-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/8 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-orange-600 dark:text-orange-400">
                  {editingRemarksTicket.ticketId}
                </span>
                <span className="text-slate-400 dark:text-zinc-600">·</span>
                <h3 className="text-xs font-bold text-slate-800 dark:text-zinc-200 truncate max-w-[240px] sm:max-w-[280px]">
                  {editingRemarksTicket.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRemarksTicket(null)}
                className="w-6 h-6 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 flex items-center justify-center text-sm font-semibold transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1 mb-4">
              <label className="text-[10.5px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">
                Edit Remarks
              </label>
              <textarea
                rows={5}
                value={remarksDraft}
                onChange={(e) => setRemarksDraft(e.target.value)}
                placeholder="Enter remarks or notes for this ticket…"
                className="w-full bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-white/10 rounded-xl p-3 text-xs text-slate-800 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors resize-none leading-relaxed"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRemarksTicket(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveRemarks}
                className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white transition-colors shadow-xs cursor-pointer"
              >
                Save Remarks
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}