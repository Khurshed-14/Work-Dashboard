import { useState, useMemo, useEffect, useRef } from "react";
import { Ticket, KpiQuarter, STAGE_META } from "@/shared/types";
import { formatDateShort } from "@/shared/utils";

interface Props {
  tickets: Ticket[];
  pointRate: number;
  readOnly?: boolean;
  yearPointsOverrides?: Record<number, number>;
  separateTicketIdsByYear?: Record<number, string[]>;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt?: (ticket: Ticket) => void;
  onUpdateTicket: (ticket: Ticket) => void;
  onUpdatePointRate: (newRate: number) => Promise<void> | void;
  onUpdateYearPointsOverride?: (
    year: number,
    points: number | null,
  ) => Promise<void> | void;
  onUpdateSeparateTicketIdsByYear?: (
    mapping: Record<number, string[]>,
  ) => Promise<void> | void;
}

type AssignTarget = KpiQuarter | "SEPARATE";

const QUARTERS: {
  key: KpiQuarter;
  label: string;
  fullLabel: string;
  months: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  barFill: string;
  dotColor: string;
}[] = [
  {
    key: "Q1",
    label: "Q1",
    fullLabel: "Quarter 1",
    months: "Jan – Mar",
    accentBg: "bg-indigo-50 dark:bg-indigo-950/50",
    accentText: "text-indigo-700 dark:text-indigo-300",
    accentBorder: "border-indigo-200 dark:border-indigo-800/60",
    barFill: "bg-indigo-600 dark:bg-indigo-500",
    dotColor: "bg-indigo-600",
  },
  {
    key: "Q2",
    label: "Q2",
    fullLabel: "Quarter 2",
    months: "Apr – Jun",
    accentBg: "bg-blue-50 dark:bg-blue-950/50",
    accentText: "text-blue-700 dark:text-blue-300",
    accentBorder: "border-blue-200 dark:border-blue-800/60",
    barFill: "bg-blue-600 dark:bg-blue-500",
    dotColor: "bg-blue-600",
  },
  {
    key: "Q3",
    label: "Q3",
    fullLabel: "Quarter 3",
    months: "Jul – Sep",
    accentBg: "bg-teal-50 dark:bg-teal-950/50",
    accentText: "text-teal-700 dark:text-teal-300",
    accentBorder: "border-teal-200 dark:border-teal-800/60",
    barFill: "bg-teal-600 dark:bg-teal-500",
    dotColor: "bg-teal-600",
  },
  {
    key: "Q4",
    label: "Q4",
    fullLabel: "Quarter 4",
    months: "Oct – Dec",
    accentBg: "bg-slate-100 dark:bg-slate-800/70",
    accentText: "text-slate-700 dark:text-slate-300",
    accentBorder: "border-slate-300 dark:border-slate-700",
    barFill: "bg-slate-700 dark:bg-slate-500",
    dotColor: "bg-slate-600",
  },
];

const YEAR_OVERRIDES_STORAGE_KEY = "kpi_year_points_overrides_v1";
const SEPARATE_TICKET_IDS_STORAGE_KEY = "kpi_separate_ngn_ticket_ids_v1";

function formatBDT(amount: number, compact = false): string {
  if (compact && Math.abs(amount) >= 100000) {
    const lakhs = amount / 100000;
    return `৳ ${lakhs.toFixed(lakhs >= 10 ? 1 : 2)}L`;
  }
  return `৳ ${amount.toLocaleString("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function FiscalYearDropdown({
  value,
  years,
  onChange,
}: {
  value: number;
  years: number[];
  onChange: (nextYear: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const minYear = years[years.length - 1];
  const maxYear = years[0];

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <div
        className={`flex items-center bg-slate-50 dark:bg-slate-950 p-1 rounded-full border transition-colors ${
          open
            ? "border-indigo-500 ring-2 ring-indigo-500/15"
            : "border-slate-200 dark:border-slate-700"
        }`}
      >
        <button
          type="button"
          disabled={value <= minYear}
          onClick={() => onChange(Math.max(minYear, value - 1))}
          className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer select-none"
          title="Previous Fiscal Year"
        >
          ‹
        </button>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold text-slate-900 dark:text-white hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer select-none"
        >
          <span>FY {value}</span>
          <svg
            width="11"
            height="11"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            className={`text-slate-500 dark:text-slate-400 transition-transform duration-150 ${
              open ? "rotate-180 text-indigo-600 dark:text-indigo-400" : ""
            }`}
          >
            <path d="M3 4.5L6 7.5L9 4.5" />
          </svg>
        </button>

        <button
          type="button"
          disabled={value >= maxYear}
          onClick={() => onChange(Math.min(maxYear, value + 1))}
          className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer select-none"
          title="Next Fiscal Year"
        >
          ›
        </button>
      </div>

      {open && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-40">
          {years.map((yr) => {
            const isSelected = yr === value;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (!isSelected) onChange(yr);
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer select-none ${
                  isSelected
                    ? "bg-indigo-600 text-white font-semibold shadow-2xs"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                }`}
              >
                <span>FY {yr}</span>
                {isSelected && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-white"
                  >
                    <path d="M2.5 6.2L5 8.7L9.5 3.5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function QuarterDropdown({
  value,
  disabled,
  onChange,
}: {
  value?: KpiQuarter | null;
  disabled: boolean;
  onChange: (nextQuarter: KpiQuarter) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        title={value ? "Reassign quarter" : "Assign to a quarter"}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold transition-colors cursor-pointer select-none ${
          open
            ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-600 text-indigo-700 dark:text-indigo-300"
            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 text-slate-700 dark:text-slate-300"
        }`}
      >
        <span>{value || "No Qtr"}</span>
        <svg
          width="9"
          height="9"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className={`text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180 text-indigo-600" : ""
          }`}
        >
          <path d="M3 4.5L6 7.5L9 4.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 w-32 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg p-1 z-30">
          {QUARTERS.map((opt) => {
            const isSelected = opt.key === value;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (!isSelected) onChange(opt.key);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-[11px] transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-slate-900 dark:bg-indigo-600 text-white font-semibold"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`text-[9.5px] ${
                    isSelected
                      ? "text-slate-300 dark:text-indigo-100"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {opt.months}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function KpiPointsInput({
  value,
  disabled,
  onCommit,
}: {
  value: number;
  disabled: boolean;
  onCommit: (nextValue: number) => void;
}) {
  const [draft, setDraft] = useState<string>(value ? String(value) : "");
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(value ? String(value) : "");
    }
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    if (raw === "" || /^\d*\.?\d*$/.test(raw)) {
      setDraft(raw);
      const parsed = raw === "" || raw === "." ? 0 : Number(raw);
      if (!isNaN(parsed)) {
        onCommit(parsed);
      }
    }
  }

  function handleCommitAndClose() {
    setIsEditing(false);
    const parsed =
      draft === "" || draft === "." ? 0 : Math.max(0, Number(draft));
    const finalVal = isNaN(parsed) ? 0 : parsed;
    setDraft(finalVal ? String(finalVal) : "");
    onCommit(finalVal);
  }

  if (!isEditing) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setDraft(value ? String(value) : "");
            setIsEditing(true);
          }
        }}
        title={disabled ? "KPI Points" : "Click to edit KPI points"}
        className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 border transition-colors select-none ${
          disabled
            ? "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 cursor-default"
            : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 cursor-pointer group/kpi"
        }`}
      >
        <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 group-hover/kpi:text-indigo-600 dark:group-hover/kpi:text-indigo-400 transition-colors">
          PTS
        </span>
        <span className="min-w-[2rem] text-right text-[11.5px] font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
          {value || 0}
        </span>
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-950 border border-indigo-600 ring-2 ring-indigo-600/15 rounded px-2 py-0.5">
      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 select-none">
        PTS
      </span>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={draft}
        placeholder="0"
        onChange={handleChange}
        onBlur={handleCommitAndClose}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            handleCommitAndClose();
          } else if (e.key === "Escape") {
            setDraft(value ? String(value) : "");
            setIsEditing(false);
          }
        }}
        className="w-12 bg-transparent text-right text-[11.5px] font-mono font-semibold text-slate-900 dark:text-white focus:outline-none tabular-nums"
      />
    </div>
  );
}

export default function KpiView({
  tickets,
  pointRate,
  readOnly = false,
  yearPointsOverrides,
  separateTicketIdsByYear,
  onOpen,
  onOpenGantt,
  onUpdateTicket,
  onUpdatePointRate,
  onUpdateYearPointsOverride,
  onUpdateSeparateTicketIdsByYear,
}: Props) {
  const currentYear = new Date().getFullYear();

  const availableYears = useMemo(() => {
    const startYear = 2020;
    const endYear = Math.max(currentYear + 1, 2026);
    const list: number[] = [];
    for (let y = endYear; y >= startYear; y--) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [activeSection, setActiveSection] = useState<
    "all" | "analytics" | "allocation"
  >("all");
  const [laneFilter, setLaneFilter] = useState<"all" | "live" | "in-progress">(
    "all",
  );

  // Local + external manual annual KPI point overrides
  const [localYearOverrides, setLocalYearOverrides] = useState<
    Record<number, number>
  >(() => {
    try {
      const raw = localStorage.getItem(YEAR_OVERRIDES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const effectiveYearOverrides = yearPointsOverrides ?? localYearOverrides;

  // Local + external mapping of NGN ticket IDs assigned to a year without a quarter
  const [localSeparateIdsByYear, setLocalSeparateIdsByYear] = useState<
    Record<number, string[]>
  >(() => {
    try {
      const raw = localStorage.getItem(SEPARATE_TICKET_IDS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const effectiveSeparateIdsByYear =
    separateTicketIdsByYear ?? localSeparateIdsByYear;

  const [editingYearTotal, setEditingYearTotal] = useState<number | null>(null);
  const [yearTotalDraft, setYearTotalDraft] = useState<string>("");

  // Editable BDT rate per KPI point
  const [isEditingRate, setIsEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState<string>(String(pointRate));
  const [isSavingRate, setIsSavingRate] = useState(false);

  // Drag & Drop between quarters
  const [draggedTicketId, setDraggedTicketId] = useState<string | null>(null);
  const [dragOverQuarter, setDragOverQuarter] = useState<KpiQuarter | null>(
    null,
  );

  // Assign NGN Ticket Modal state (for Q1–Q4 or SEPARATE)
  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
  const [assignSearch, setAssignSearch] = useState("");
  const [selectedToAssign, setSelectedToAssign] = useState<Set<string>>(
    new Set(),
  );

  useEffect(() => {
    if (!isEditingRate) {
      setRateDraft(String(pointRate));
    }
  }, [pointRate, isEditingRate]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (assignTarget) setAssignTarget(null);
        if (editingYearTotal !== null) setEditingYearTotal(null);
        if (isEditingRate) {
          setRateDraft(String(pointRate));
          setIsEditingRate(false);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [assignTarget, editingYearTotal, isEditingRate, pointRate]);

  async function persistSeparateIdsByYear(nextMap: Record<number, string[]>) {
    if (onUpdateSeparateTicketIdsByYear) {
      await onUpdateSeparateTicketIdsByYear(nextMap);
    }
    setLocalSeparateIdsByYear(nextMap);
    try {
      localStorage.setItem(
        SEPARATE_TICKET_IDS_STORAGE_KEY,
        JSON.stringify(nextMap),
      );
    } catch {
      // ignore storage errors
    }
  }

  function removeTicketIdFromAllSeparateYears(
    map: Record<number, string[]>,
    ticketId: string,
  ): Record<number, string[]> {
    const next: Record<number, string[]> = {};
    for (const [yrKey, ids] of Object.entries(map)) {
      const filtered = (ids || []).filter((id) => id !== ticketId);
      if (filtered.length > 0) {
        next[Number(yrKey)] = filtered;
      }
    }
    return next;
  }

  async function handleSaveRate() {
    const numeric = Number(rateDraft);
    if (!isNaN(numeric) && numeric >= 0) {
      setIsSavingRate(true);
      try {
        await onUpdatePointRate(numeric);
      } finally {
        setIsSavingRate(false);
      }
    } else {
      setRateDraft(String(pointRate));
    }
    setIsEditingRate(false);
  }

  function startEditYearOverride(year: number, currentVal?: number) {
    if (readOnly) return;
    setEditingYearTotal(year);
    setYearTotalDraft(currentVal !== undefined ? String(currentVal) : "");
  }

  async function commitYearOverride(year: number) {
    const trimmed = yearTotalDraft.trim();
    const parsed = trimmed === "" ? null : Number(trimmed);
    setEditingYearTotal(null);

    if (parsed !== null && (isNaN(parsed) || parsed < 0)) {
      return;
    }

    if (onUpdateYearPointsOverride) {
      await onUpdateYearPointsOverride(year, parsed);
    }

    setLocalYearOverrides((prev) => {
      const next = { ...prev };
      if (parsed === null) {
        delete next[year];
      } else {
        next[year] = parsed;
      }
      try {
        localStorage.setItem(YEAR_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  // Helper to get quarterly vs separate NGN tickets for any given year
  function getYearTicketSets(yr: number) {
    const quarterlyTickets = tickets.filter(
      (t) => t.kpiYear === yr && Boolean(t.kpiQuarter),
    );
    const quarterlyIdSet = new Set(quarterlyTickets.map((t) => t.id));
    const separateIdSet = new Set(effectiveSeparateIdsByYear[yr] || []);

    const separateTickets = tickets
      .filter(
        (t) =>
          !quarterlyIdSet.has(t.id) &&
          ((t.kpiYear === yr && !t.kpiQuarter) || separateIdSet.has(t.id)),
      )
      .sort((a, b) =>
        (b.ticketId || "").localeCompare(a.ticketId || "", undefined, {
          numeric: true,
        }),
      );

    return { quarterlyTickets, separateTickets };
  }

  const {
    quarterlyTickets: yearQuarterlyTickets,
    separateTickets: yearSeparateTickets,
  } = useMemo(
    () => getYearTicketSets(selectedYear),
    [tickets, selectedYear, effectiveSeparateIdsByYear],
  );

  const visibleSeparateTickets = useMemo(() => {
    return yearSeparateTickets.filter((t) => {
      if (laneFilter === "live") return t.currentStage === "Live";
      if (laneFilter === "in-progress") return t.currentStage !== "Live";
      return true;
    });
  }, [yearSeparateTickets, laneFilter]);

  const selectedYearOverride = effectiveYearOverrides[selectedYear];
  const hasSelectedYearOverride =
    selectedYearOverride !== undefined && selectedYearOverride !== null;

  const quarterSummaries = useMemo(() => {
    return QUARTERS.map((q) => {
      const allItems = yearQuarterlyTickets
        .filter((t) => t.kpiQuarter === q.key)
        .sort((a, b) =>
          (b.ticketId || "").localeCompare(a.ticketId || "", undefined, {
            numeric: true,
          }),
        );

      const visibleItems = allItems.filter((t) => {
        if (laneFilter === "live") return t.currentStage === "Live";
        if (laneFilter === "in-progress") return t.currentStage !== "Live";
        return true;
      });

      const totalPoints = allItems.reduce(
        (sum, t) => sum + (Number(t.kpiPoints) || 0),
        0,
      );
      const livePoints = allItems
        .filter((t) => t.currentStage === "Live")
        .reduce((sum, t) => sum + (Number(t.kpiPoints) || 0), 0);
      const pipelinePoints = totalPoints - livePoints;

      return {
        ...q,
        tickets: allItems,
        visibleTickets: visibleItems,
        totalPoints,
        totalAmount: totalPoints * pointRate,
        livePoints,
        liveAmount: livePoints * pointRate,
        pipelinePoints,
        pipelineAmount: pipelinePoints * pointRate,
        liveCount: allItems.filter((t) => t.currentStage === "Live").length,
      };
    });
  }, [yearQuarterlyTickets, pointRate, laneFilter]);

  const separateStats = useMemo(() => {
    const totalPoints = yearSeparateTickets.reduce(
      (sum, t) => sum + (Number(t.kpiPoints) || 0),
      0,
    );
    const livePoints = yearSeparateTickets
      .filter((t) => t.currentStage === "Live")
      .reduce((sum, t) => sum + (Number(t.kpiPoints) || 0), 0);
    const liveCount = yearSeparateTickets.filter(
      (t) => t.currentStage === "Live",
    ).length;
    return {
      count: yearSeparateTickets.length,
      liveCount,
      totalPoints,
      livePoints,
      totalAmount: totalPoints * pointRate,
    };
  }, [yearSeparateTickets, pointRate]);

  const annualStats = useMemo(() => {
    const itemizedQuarterPoints = quarterSummaries.reduce(
      (sum, q) => sum + q.totalPoints,
      0,
    );
    const itemizedQuarterLivePoints = quarterSummaries.reduce(
      (sum, q) => sum + q.livePoints,
      0,
    );

    const combinedItemizedPoints =
      itemizedQuarterPoints + separateStats.totalPoints;
    const combinedItemizedLivePoints =
      itemizedQuarterLivePoints + separateStats.livePoints;

    const totalItemCount =
      yearQuarterlyTickets.length + yearSeparateTickets.length;

    const isManualAnnualOnly =
      hasSelectedYearOverride && totalItemCount === 0;
    const totalPoints = hasSelectedYearOverride
      ? Number(selectedYearOverride)
      : combinedItemizedPoints;

    const livePoints = isManualAnnualOnly
      ? totalPoints
      : combinedItemizedLivePoints;
    const pipelinePoints = Math.max(0, totalPoints - livePoints);

    const totalAmount = totalPoints * pointRate;
    const liveAmount = livePoints * pointRate;
    const pipelineAmount = pipelinePoints * pointRate;

    const maxQuarterPoints = Math.max(
      ...quarterSummaries.map((q) => q.totalPoints),
      0,
    );
    const topQuarter =
      quarterSummaries.reduce((best, q) =>
        q.totalPoints > best.totalPoints ? q : best,
      ) || quarterSummaries[0];

    const liveTicketCount =
      yearQuarterlyTickets.filter((t) => t.currentStage === "Live").length +
      separateStats.liveCount;

    const realizationRate =
      totalPoints > 0 ? Math.round((livePoints / totalPoints) * 100) : 0;

    return {
      isManualAnnualOnly,
      totalTickets: totalItemCount,
      liveTicketCount,
      totalPoints,
      livePoints,
      pipelinePoints,
      totalAmount,
      liveAmount,
      pipelineAmount,
      realizationRate,
      maxQuarterPoints,
      topQuarter,
      avgPointsPerTicket:
        totalItemCount > 0 ? totalPoints / totalItemCount : 0,
    };
  }, [
    quarterSummaries,
    yearQuarterlyTickets,
    yearSeparateTickets,
    separateStats,
    pointRate,
    hasSelectedYearOverride,
    selectedYearOverride,
  ]);

  // Stage breakdown for the selected year (combined quarterly + separate NGN tickets)
  const yearStageBreakdown = useMemo(() => {
    const map = new Map<
      Ticket["currentStage"],
      { count: number; points: number }
    >();
    [...yearQuarterlyTickets, ...yearSeparateTickets].forEach((t) => {
      const prev = map.get(t.currentStage) || { count: 0, points: 0 };
      map.set(t.currentStage, {
        count: prev.count + 1,
        points: prev.points + (Number(t.kpiPoints) || 0),
      });
    });
    return Array.from(map.entries())
      .map(([stage, stats]) => ({
        stage,
        ...stats,
        amount: stats.points * pointRate,
        meta: STAGE_META[stage],
      }))
      .sort((a, b) => b.points - a.points || b.count - a.count);
  }, [yearQuarterlyTickets, yearSeparateTickets, pointRate]);

  // Master All-Year Visualization Data
  const allYearSummaries = useMemo(() => {
    const yearsChronological = [...availableYears].reverse();
    return yearsChronological.map((yr) => {
      const { quarterlyTickets, separateTickets } = getYearTicketSets(yr);

      const byQuarter = QUARTERS.map((q) => {
        const pts = quarterlyTickets
          .filter((t) => t.kpiQuarter === q.key)
          .reduce((s, t) => s + (Number(t.kpiPoints) || 0), 0);
        return {
          key: q.key,
          points: pts,
          amount: pts * pointRate,
        };
      });

      const quarterPoints = byQuarter.reduce((s, q) => s + q.points, 0);
      const separatePoints = separateTickets.reduce(
        (s, t) => s + (Number(t.kpiPoints) || 0),
        0,
      );
      const itemizedPoints = quarterPoints + separatePoints;

      const overrideVal = effectiveYearOverrides[yr];
      const hasOverride = overrideVal !== undefined && overrideVal !== null;
      const totalPoints = hasOverride ? Number(overrideVal) : itemizedPoints;

      const allYrTickets = [...quarterlyTickets, ...separateTickets];
      const itemizedLivePoints = allYrTickets
        .filter((t) => t.currentStage === "Live")
        .reduce((s, t) => s + (Number(t.kpiPoints) || 0), 0);

      const totalCount = allYrTickets.length;
      const liveCount = allYrTickets.filter(
        (t) => t.currentStage === "Live",
      ).length;

      const livePoints =
        hasOverride && totalCount === 0 ? totalPoints : itemizedLivePoints;

      return {
        year: yr,
        ticketCount: totalCount,
        liveCount,
        separateCount: separateTickets.length,
        separatePoints,
        hasOverride,
        overridePoints: hasOverride ? Number(overrideVal) : undefined,
        totalPoints,
        livePoints,
        totalAmount: totalPoints * pointRate,
        liveAmount: livePoints * pointRate,
        byQuarter,
      };
    });
  }, [
    availableYears,
    tickets,
    effectiveSeparateIdsByYear,
    pointRate,
    effectiveYearOverrides,
  ]);

  const masterStats = useMemo(() => {
    const totalPoints = allYearSummaries.reduce(
      (sum, y) => sum + y.totalPoints,
      0,
    );
    const livePoints = allYearSummaries.reduce(
      (sum, y) => sum + y.livePoints,
      0,
    );
    const totalAmount = totalPoints * pointRate;
    const totalTickets = allYearSummaries.reduce(
      (sum, y) => sum + y.ticketCount,
      0,
    );
    const maxYearPoints = Math.max(
      ...allYearSummaries.map((y) => y.totalPoints),
      0,
    );
    const peakYear = allYearSummaries.reduce((best, y) =>
      y.totalPoints > best.totalPoints ? y : best,
    );

    return {
      totalPoints,
      livePoints,
      totalAmount,
      totalTickets,
      maxYearPoints,
      peakYear,
    };
  }, [allYearSummaries, pointRate]);

  function handlePointsCommit(t: Ticket, nextPoints: number) {
    if (readOnly) return;
    if ((t.kpiPoints ?? 0) === nextPoints) return;

    onUpdateTicket({
      ...t,
      kpiPoints: nextPoints,
    });
  }

  async function handleMoveQuarter(t: Ticket, newQuarter: KpiQuarter) {
    if (readOnly || t.kpiQuarter === newQuarter) return;

    // Ensure it's removed from any separate (unscheduled) year list
    const cleanedMap = removeTicketIdFromAllSeparateYears(
      effectiveSeparateIdsByYear,
      t.id,
    );
    await persistSeparateIdsByYear(cleanedMap);

    onUpdateTicket({
      ...t,
      kpiYear: selectedYear,
      kpiQuarter: newQuarter,
    });
  }

  async function handleRemoveFromKpi(t: Ticket) {
    if (readOnly) return;

    const cleanedMap = removeTicketIdFromAllSeparateYears(
      effectiveSeparateIdsByYear,
      t.id,
    );
    await persistSeparateIdsByYear(cleanedMap);

    onUpdateTicket({
      ...t,
      kpiYear: null,
      kpiQuarter: null,
    });
  }

  function handleDropOnQuarter(e: React.DragEvent, targetQuarter: KpiQuarter) {
    if (readOnly) return;
    e.preventDefault();
    setDragOverQuarter(null);
    const id = e.dataTransfer.getData("text/plain") || draggedTicketId;
    setDraggedTicketId(null);
    if (!id) return;

    const ticket = tickets.find((t) => t.id === id);
    if (ticket && ticket.kpiQuarter !== targetQuarter) {
      handleMoveQuarter(ticket, targetQuarter);
    }
  }

  function openAssignModal(target: AssignTarget) {
    if (readOnly) return;
    setAssignTarget(target);
    setAssignSearch("");
    setSelectedToAssign(new Set());
  }

  async function handleConfirmAssign() {
    if (readOnly || !assignTarget || selectedToAssign.size === 0) return;

    let nextSeparateMap = { ...effectiveSeparateIdsByYear };

    selectedToAssign.forEach((id) => {
      nextSeparateMap = removeTicketIdFromAllSeparateYears(nextSeparateMap, id);
      if (assignTarget === "SEPARATE") {
        const existing = nextSeparateMap[selectedYear] || [];
        nextSeparateMap[selectedYear] = Array.from(new Set([...existing, id]));
      }
    });

    await persistSeparateIdsByYear(nextSeparateMap);

    tickets.forEach((t) => {
      if (selectedToAssign.has(t.id)) {
        onUpdateTicket({
          ...t,
          kpiYear: selectedYear,
          kpiQuarter: assignTarget === "SEPARATE" ? null : assignTarget,
          kpiPoints: t.kpiPoints ?? 0,
        });
      }
    });

    setAssignTarget(null);
    setSelectedToAssign(new Set());
  }

  const candidateTickets = useMemo(() => {
    const q = assignSearch.toLowerCase().trim();
    const currentSeparateSet = new Set(yearSeparateTickets.map((t) => t.id));

    return tickets.filter((t) => {
      if (assignTarget === "SEPARATE") {
        if (currentSeparateSet.has(t.id)) return false;
      } else if (
        t.kpiYear === selectedYear &&
        t.kpiQuarter === assignTarget
      ) {
        return false;
      }

      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q))
      );
    });
  }, [
    tickets,
    selectedYear,
    assignTarget,
    assignSearch,
    yearSeparateTickets,
  ]);

  // Helper to get human-readable existing assignment label for candidate tickets
  function getExistingAssignmentLabel(t: Ticket): string | null {
    if (t.kpiYear && t.kpiQuarter) {
      return `${t.kpiQuarter} ${t.kpiYear}`;
    }
    if (t.kpiYear && !t.kpiQuarter) {
      return `Separate (${t.kpiYear})`;
    }
    for (const [yrKey, ids] of Object.entries(effectiveSeparateIdsByYear)) {
      if ((ids || []).includes(t.id)) {
        return `Separate (${yrKey})`;
      }
    }
    return null;
  }

  const QUARTER_CHART_MAX_PX = 160;
  const YEAR_CHART_MAX_PX = 168;

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full h-full overflow-hidden bg-slate-50/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* ================================================================
          CORPORATE HEADER & GLOBAL CONTROLS
         ================================================================ */}
      <header className="flex-shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 sm:px-7 py-3.5 z-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Left: Title + Fiscal Year Selector */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                    KPI Performance & Valuation
                  </h1>
                  <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    Executive Report
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  Quarterly deliverable scoring, realization tracking, and BDT valuation
                </p>
              </div>
            </div>

            <div className="h-7 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

            {/* Rounded Custom Fiscal Year Switcher */}
            <FiscalYearDropdown
              value={selectedYear}
              years={availableYears}
              onChange={setSelectedYear}
            />
          </div>

          {/* Right: View Mode Switcher + Point Valuation Rate */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Section Segmented Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-md border border-slate-200 dark:border-slate-800 text-[11px] font-medium">
              {(
                [
                  { id: "all", label: "Overview" },
                  { id: "analytics", label: "Analytics" },
                  { id: "allocation", label: "Quarter Board" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                    activeSection === tab.id
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Editable Point Rate Pill */}
            <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Unit Rate:
              </span>

              {isEditingRate && !readOnly ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    ৳
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    disabled={isSavingRate}
                    value={rateDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "" || /^\d*\.?\d*$/.test(val)) {
                        setRateDraft(val);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveRate();
                      if (e.key === "Escape") {
                        setRateDraft(String(pointRate));
                        setIsEditingRate(false);
                      }
                    }}
                    className="w-24 bg-white dark:bg-slate-900 border border-indigo-600 rounded px-2 py-0.5 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isSavingRate}
                    onClick={handleSaveRate}
                    className="px-2.5 py-0.5 rounded bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 disabled:opacity-50 text-white text-[10.5px] font-semibold cursor-pointer"
                  >
                    {isSavingRate ? "Saving…" : "Save"}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatBDT(pointRate)}
                    <span className="text-[10px] font-normal text-slate-400">
                      {" "}
                      / pt
                    </span>
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setRateDraft(String(pointRate));
                        setIsEditingRate(true);
                      }}
                      title="Edit BDT value per KPI point"
                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ================================================================
          MAIN SCROLLABLE DASHBOARD BODY
         ================================================================ */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 space-y-6">
        {/* --------------------------------------------------------------
            EXECUTIVE KPI SCORECARD STRIP (FY {selectedYear})
           -------------------------------------------------------------- */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Card 1: Total FY Valuation */}
          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-2 border-t-slate-900 dark:border-t-indigo-500 p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  FY {selectedYear} Total Valuation
                </span>
                <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tracking-tight mt-1 tabular-nums">
                  {formatBDT(annualStats.totalAmount)}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[10.5px] font-mono font-semibold">
                {annualStats.totalPoints} pts
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              {annualStats.isManualAnnualOnly ? (
                <>
                  <span>Manual annual total</span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        startEditYearOverride(
                          selectedYear,
                          selectedYearOverride,
                        )
                      }
                      className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Edit pts
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span>
                    {annualStats.totalTickets} allocated{" "}
                    {annualStats.totalTickets === 1
                      ? "initiative"
                      : "initiatives"}
                  </span>
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                    Avg {annualStats.avgPointsPerTicket.toFixed(1)} pts/item
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Card 2: Realized (Live) Value */}
          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-2 border-t-emerald-600 p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Realized Value (Live)
                </span>
                <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tracking-tight mt-1 tabular-nums">
                  {formatBDT(annualStats.liveAmount)}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[10.5px] font-mono font-semibold">
                {annualStats.realizationRate}%
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {annualStats.isManualAnnualOnly
                  ? "Historical annual record"
                  : `${annualStats.liveTicketCount} of ${annualStats.totalTickets} live`}
              </span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {annualStats.livePoints} pts delivered
              </span>
            </div>
          </div>

          {/* Card 3: In-Pipeline Value */}
          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-2 border-t-indigo-600 p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  In-Pipeline Valuation
                </span>
                <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tracking-tight mt-1 tabular-nums">
                  {formatBDT(annualStats.pipelineAmount)}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-[10.5px] font-mono font-semibold">
                {annualStats.pipelinePoints} pts
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {annualStats.isManualAnnualOnly
                  ? "No active pipeline"
                  : `${annualStats.totalTickets - annualStats.liveTicketCount} initiatives active`}
              </span>
              <span className="font-mono font-medium">
                {100 -
                  (annualStats.totalPoints > 0
                    ? annualStats.realizationRate
                    : 100)}
                % remaining
              </span>
            </div>
          </div>

          {/* Card 4: Peak Quarter */}
          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-2 border-t-slate-400 dark:border-t-slate-600 p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Peak Performing Quarter
                </span>
                <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tracking-tight mt-1 tabular-nums">
                  {annualStats.maxQuarterPoints > 0
                    ? `${annualStats.topQuarter.label} · ${annualStats.topQuarter.totalPoints} pts`
                    : "No Quarter Split"}
                </div>
              </div>
              {annualStats.maxQuarterPoints > 0 &&
                annualStats.totalPoints > 0 && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10.5px] font-mono font-semibold">
                    {Math.round(
                      (annualStats.topQuarter.totalPoints /
                        annualStats.totalPoints) *
                        100,
                    )}
                    % share
                  </span>
                )}
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {annualStats.maxQuarterPoints > 0
                  ? `${annualStats.topQuarter.months} ${selectedYear}`
                  : `FY ${selectedYear}`}
              </span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {annualStats.maxQuarterPoints > 0
                  ? formatBDT(annualStats.topQuarter.totalAmount)
                  : "—"}
              </span>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------------
            QUARTERLY ALLOCATION BOARD (4 QUARTER LANES) + SEPARATE ITEMS
           -------------------------------------------------------------- */}
        {(activeSection === "all" || activeSection === "allocation") && (
          <section className="space-y-4">
            {/* Section Sub-Header & Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
                  FY {selectedYear} Quarterly Allocation Board
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  {readOnly
                    ? "Inspect quarterly KPI point allocations and delivery milestones"
                    : "Drag cards between quarters, click PTS to adjust score, or assign separate NGN tickets"}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => openAssignModal("SEPARATE")}
                    className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    + Assign Separate NGN
                  </button>
                )}

                {!readOnly && annualStats.totalTickets === 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      startEditYearOverride(selectedYear, selectedYearOverride)
                    }
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
                  >
                    {hasSelectedYearOverride
                      ? `Annual Override: ${selectedYearOverride} pts (Edit)`
                      : `+ Set Overall FY ${selectedYear} Points`}
                  </button>
                )}

                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-md border border-slate-200 dark:border-slate-800 text-[11px] font-medium">
                  {(
                    [
                      { key: "all", label: `All (${annualStats.totalTickets})` },
                      {
                        key: "live",
                        label: `Live (${annualStats.liveTicketCount})`,
                      },
                      {
                        key: "in-progress",
                        label: `In Progress (${annualStats.totalTickets - annualStats.liveTicketCount})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setLaneFilter(f.key)}
                      className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                        laneFilter === f.key
                          ? "bg-slate-900 dark:bg-indigo-600 text-white font-semibold"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Notice when viewing a year with manual overall KPI points */}
            {hasSelectedYearOverride && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-md bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-semibold uppercase tracking-wider">
                    Annual Override
                  </span>
                  <span>
                    FY {selectedYear} uses an overall manual KPI total of{" "}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedYearOverride} pts
                    </strong>{" "}
                    ({formatBDT(Number(selectedYearOverride) * pointRate)}) without
                    itemized quarterly tickets.
                  </span>
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        startEditYearOverride(
                          selectedYear,
                          selectedYearOverride,
                        )
                      }
                      className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      Edit Total
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">|</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (onUpdateYearPointsOverride) {
                          await onUpdateYearPointsOverride(selectedYear, null);
                        }
                        setLocalYearOverrides((prev) => {
                          const next = { ...prev };
                          delete next[selectedYear];
                          try {
                            localStorage.setItem(
                              YEAR_OVERRIDES_STORAGE_KEY,
                              JSON.stringify(next),
                            );
                          } catch {}
                          return next;
                        });
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4 Quarter Columns */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {quarterSummaries.map((q) => {
                const isDropTarget = dragOverQuarter === q.key;

                return (
                  <div
                    key={q.key}
                    onDragOver={
                      !readOnly
                        ? (e) => {
                            e.preventDefault();
                            if (dragOverQuarter !== q.key)
                              setDragOverQuarter(q.key);
                          }
                        : undefined
                    }
                    onDragLeave={
                      !readOnly
                        ? (e) => {
                            if (
                              !e.currentTarget.contains(
                                e.relatedTarget as Node | null,
                              )
                            ) {
                              setDragOverQuarter(null);
                            }
                          }
                        : undefined
                    }
                    onDrop={
                      !readOnly
                        ? (e) => handleDropOnQuarter(e, q.key)
                        : undefined
                    }
                    className={`flex flex-col min-h-[360px] xl:h-[520px] rounded-lg border transition-colors overflow-hidden ${
                      isDropTarget
                        ? "bg-indigo-50/60 dark:bg-indigo-950/30 border-dashed border-indigo-500 ring-2 ring-indigo-500/15"
                        : "bg-slate-100/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {/* Quarter Column Header */}
                    <div className="flex-shrink-0 px-3.5 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-bold tracking-wide ${q.accentBg} ${q.accentText} ${q.accentBorder}`}
                          >
                            {q.label}
                          </span>
                          <div>
                            <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                              {q.months} {selectedYear}
                            </h3>
                            <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                              {q.tickets.length}{" "}
                              {q.tickets.length === 1 ? "item" : "items"} ·{" "}
                              {q.liveCount} live
                            </span>
                          </div>
                        </div>

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => openAssignModal(q.key)}
                            className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 hover:bg-slate-900 dark:hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-indigo-600 text-[10.5px] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <span>+ Assign</span>
                          </button>
                        )}
                      </div>

                      {/* Compact Valuation & Score Summary */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                        <span className="text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                          {formatBDT(q.totalAmount)}
                        </span>
                        <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {q.totalPoints} pts
                        </span>
                      </div>
                    </div>

                    {/* Quarter Cards List */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
                      {q.visibleTickets.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center p-4 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 text-xs">
                          <p className="mb-1 font-medium text-[11px]">
                            {q.tickets.length === 0
                              ? `No initiatives in ${q.label}`
                              : `No ${laneFilter} initiatives in ${q.label}`}
                          </p>
                          {!readOnly && q.tickets.length === 0 && (
                            <button
                              type="button"
                              onClick={() => openAssignModal(q.key)}
                              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              + Assign tickets to {q.label}
                            </button>
                          )}
                        </div>
                      ) : (
                        q.visibleTickets.map((t) => {
                          const meta = STAGE_META[t.currentStage];
                          const pts = Number(t.kpiPoints) || 0;
                          const itemValue = pts * pointRate;
                          const cleanTitle = (t.title || "").replace(
                            /^\[URGENT\]\s*/i,
                            "",
                          );

                          return (
                            <div
                              key={t.id}
                              draggable={!readOnly}
                              onDragStart={
                                !readOnly
                                  ? (e) => {
                                      setDraggedTicketId(t.id);
                                      e.dataTransfer.setData(
                                        "text/plain",
                                        t.id,
                                      );
                                      e.dataTransfer.effectAllowed = "move";
                                    }
                                  : undefined
                              }
                              onClick={() => onOpen(t)}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-md shadow-2xs hover:shadow-sm transition-all cursor-pointer group"
                            >
                              <div className="px-3 pt-2.5 pb-2">
                                {/* Top Row: ID + Stage */}
                                <div className="flex items-center justify-between gap-1.5 mb-1">
                                  <span className="font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 tracking-tight">
                                    {t.ticketId}
                                  </span>

                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-medium ${meta.badgeBg} ${meta.badgeText}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`}
                                    />
                                    <span className="truncate max-w-[105px]">
                                      {t.currentStage}
                                    </span>
                                  </span>
                                </div>

                                {/* Initiative Title */}
                                <h4
                                  className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug mb-2 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors"
                                  title={cleanTitle}
                                >
                                  {cleanTitle || (
                                    <span className="italic text-slate-400 font-normal">
                                      Untitled initiative
                                    </span>
                                  )}
                                </h4>

                                {/* Milestones & Individual BDT Value */}
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  <div className="flex items-center gap-1.5 truncate">
                                    <span>
                                      Rel:{" "}
                                      <b className="font-semibold text-slate-700 dark:text-slate-300">
                                        {t.kslReleaseDate
                                          ? formatDateShort(t.kslReleaseDate)
                                          : "—"}
                                      </b>
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">
                                      ·
                                    </span>
                                    <span>
                                      Live:{" "}
                                      <b className="font-semibold text-slate-700 dark:text-slate-300">
                                        {t.goLiveDate
                                          ? formatDateShort(t.goLiveDate)
                                          : "—"}
                                      </b>
                                    </span>
                                  </div>
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex-shrink-0">
                                    {formatBDT(itemValue, true)}
                                  </span>
                                </div>
                              </div>

                              {/* Bottom Controls */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800/80 rounded-b-md flex items-center justify-between gap-2"
                              >
                                {!readOnly ? (
                                  <div className="flex items-center gap-1.5">
                                    <QuarterDropdown
                                      value={t.kpiQuarter || q.key}
                                      disabled={readOnly}
                                      onChange={(nextQ) =>
                                        handleMoveQuarter(t, nextQ)
                                      }
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFromKpi(t)}
                                      title="Unassign from KPI"
                                      className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] font-semibold text-slate-400">
                                    {q.label}
                                  </span>
                                )}

                                <KpiPointsInput
                                  value={pts}
                                  disabled={readOnly}
                                  onCommit={(val) => handlePointsCommit(t, val)}
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ----------------------------------------------------------
                SEPARATE / NON-QUARTERLY NGN TICKETS SECTION
               ---------------------------------------------------------- */}
            {(yearSeparateTickets.length > 0 || !readOnly) && (
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10.5px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Separate
                    </span>
                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        FY {selectedYear} Separate / Non-Quarterly NGN Items
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        NGN tickets counted toward FY {selectedYear} KPI totals
                        without being assigned to Q1–Q4
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {yearSeparateTickets.length > 0 && (
                      <div className="text-right font-mono">
                        <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatBDT(separateStats.totalAmount)}
                        </span>
                        <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 ml-2 tabular-nums">
                          ({separateStats.totalPoints} pts)
                        </span>
                      </div>
                    )}

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => openAssignModal("SEPARATE")}
                        className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 hover:bg-slate-900 dark:hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-indigo-600 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        + Assign NGN
                      </button>
                    )}
                  </div>
                </div>

                {visibleSeparateTickets.length === 0 ? (
                  <div className="py-5 px-4 text-center rounded-md border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
                    {yearSeparateTickets.length === 0
                      ? `No separate non-quarterly NGN tickets assigned for FY ${selectedYear}.`
                      : `No ${laneFilter} separate NGN tickets in FY ${selectedYear}.`}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {visibleSeparateTickets.map((t) => {
                      const meta = STAGE_META[t.currentStage];
                      const pts = Number(t.kpiPoints) || 0;
                      const itemValue = pts * pointRate;
                      const cleanTitle = (t.title || "").replace(
                        /^\[URGENT\]\s*/i,
                        "",
                      );

                      return (
                        <div
                          key={t.id}
                          draggable={!readOnly}
                          onDragStart={
                            !readOnly
                              ? (e) => {
                                  setDraggedTicketId(t.id);
                                  e.dataTransfer.setData("text/plain", t.id);
                                  e.dataTransfer.effectAllowed = "move";
                                }
                              : undefined
                          }
                          onClick={() => onOpen(t)}
                          className="bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-md shadow-2xs hover:shadow-sm transition-all cursor-pointer group flex flex-col justify-between"
                        >
                          <div className="px-3 pt-2.5 pb-2">
                            <div className="flex items-center justify-between gap-1.5 mb-1">
                              <span className="font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 tracking-tight">
                                {t.ticketId}
                              </span>

                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-medium ${meta.badgeBg} ${meta.badgeText}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`}
                                />
                                <span className="truncate max-w-[105px]">
                                  {t.currentStage}
                                </span>
                              </span>
                            </div>

                            <h4
                              className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug mb-2 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors"
                              title={cleanTitle}
                            >
                              {cleanTitle || (
                                <span className="italic text-slate-400 font-normal">
                                  Untitled initiative
                                </span>
                              )}
                            </h4>

                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              <div className="flex items-center gap-1.5 truncate">
                                <span>
                                  Rel:{" "}
                                  <b className="font-semibold text-slate-700 dark:text-slate-300">
                                    {t.kslReleaseDate
                                      ? formatDateShort(t.kslReleaseDate)
                                      : "—"}
                                  </b>
                                </span>
                                <span className="text-slate-300 dark:text-slate-700">
                                  ·
                                </span>
                                <span>
                                  Live:{" "}
                                  <b className="font-semibold text-slate-700 dark:text-slate-300">
                                    {t.goLiveDate
                                      ? formatDateShort(t.goLiveDate)
                                      : "—"}
                                  </b>
                                </span>
                              </div>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex-shrink-0">
                                {formatBDT(itemValue, true)}
                              </span>
                            </div>
                          </div>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="px-3 py-1.5 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 rounded-b-md flex items-center justify-between gap-2"
                          >
                            {!readOnly ? (
                              <div className="flex items-center gap-1.5">
                                <QuarterDropdown
                                  value={null}
                                  disabled={readOnly}
                                  onChange={(nextQ) =>
                                    handleMoveQuarter(t, nextQ)
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFromKpi(t)}
                                  title="Unassign from KPI"
                                  className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] font-semibold text-slate-400">
                                No Qtr
                              </span>
                            )}

                            <KpiPointsInput
                              value={pts}
                              disabled={readOnly}
                              onCommit={(val) => handlePointsCommit(t, val)}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* --------------------------------------------------------------
            VISUAL ANALYTICS & MULTI-YEAR PERFORMANCE
           -------------------------------------------------------------- */}
        {(activeSection === "all" || activeSection === "analytics") && (
          <div className="space-y-6">
            {/* 1. Quarterly Distribution & Stage Realization */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Quarterly Performance Breakdown
                  </span>
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    FY {selectedYear} Quarter-Wise Score & Realization Analysis
                  </h2>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    Realized (Live)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600" />
                    In-Pipeline
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* Stacked Quarter Column Chart */}
                <div className="lg:col-span-6 bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
                  <div className="relative grid grid-cols-4 gap-4 items-end pt-6 px-3 border-b border-slate-200 dark:border-slate-800">
                    {/* Horizontal reference gridlines */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 flex flex-col justify-between pointer-events-none"
                      style={{ height: `${QUARTER_CHART_MAX_PX}px` }}
                    >
                      <div className="border-t border-dashed border-slate-200 dark:border-slate-800 w-full" />
                      <div className="border-t border-dashed border-slate-200 dark:border-slate-800 w-full" />
                      <div className="border-t border-dashed border-slate-200 dark:border-slate-800 w-full" />
                    </div>

                    {quarterSummaries.map((q) => {
                      const totalBarPx =
                        annualStats.maxQuarterPoints > 0 && q.totalPoints > 0
                          ? Math.max(
                              Math.round(
                                (q.totalPoints / annualStats.maxQuarterPoints) *
                                  QUARTER_CHART_MAX_PX,
                              ),
                              12,
                            )
                          : 0;

                      const liveShareWithinBar =
                        q.totalPoints > 0
                          ? (q.livePoints / q.totalPoints) * 100
                          : 0;

                      const yearSharePct =
                        annualStats.totalPoints > 0
                          ? Math.round(
                              (q.totalPoints / annualStats.totalPoints) * 100,
                            )
                          : 0;

                      return (
                        <div
                          key={q.key}
                          className="relative z-10 flex flex-col items-center justify-end"
                        >
                          <div className="text-center mb-2">
                            <div className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                              {q.totalPoints} pts
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {yearSharePct}% of FY
                            </div>
                          </div>

                          {totalBarPx > 0 ? (
                            <div
                              style={{ height: `${totalBarPx}px` }}
                              title={`${q.label}: ${q.totalPoints} total pts (${q.livePoints} live, ${q.pipelinePoints} pipeline)`}
                              className="w-12 sm:w-14 rounded-t bg-indigo-600 overflow-hidden flex flex-col justify-end transition-all duration-500"
                            >
                              <div
                                style={{ height: `${liveShareWithinBar}%` }}
                                className="w-full bg-emerald-600 transition-all duration-500"
                              />
                            </div>
                          ) : (
                            <div className="w-12 sm:w-14 h-1 rounded-t bg-slate-300 dark:bg-slate-700" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* X-Axis Quarter Labels */}
                  <div className="grid grid-cols-4 gap-4 pt-3 px-3">
                    {quarterSummaries.map((q) => (
                      <div key={q.key} className="text-center">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                          {q.label}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {q.months}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quarter Financial & Share Breakdown */}
                <div className="lg:col-span-6 space-y-2.5">
                  {quarterSummaries.map((q) => {
                    const sharePct =
                      annualStats.totalPoints > 0
                        ? (q.totalPoints / annualStats.totalPoints) * 100
                        : 0;

                    return (
                      <div
                        key={q.key}
                        className="p-3.5 rounded-md bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${q.accentBg} ${q.accentText} ${q.accentBorder}`}
                            >
                              {q.label}
                            </span>
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {q.months}
                            </span>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              · {q.tickets.length}{" "}
                              {q.tickets.length === 1 ? "item" : "items"}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatBDT(q.totalAmount)}
                            </span>
                            <span className="text-[10.5px] font-mono text-slate-500 ml-1.5">
                              ({q.totalPoints}p)
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${sharePct}%` }}
                            className={`h-full rounded-full ${q.barFill} transition-all duration-500`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 2. Stage-Wise Distribution & Annual Composition */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Annual Composition Card */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 shadow-2xs flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Portfolio Mix
                  </span>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white mb-1">
                    FY {selectedYear} Quarter Contribution
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Proportional share of total annual KPI points across quarters
                  </p>

                  {/* Segmented Horizontal Bar */}
                  <div className="w-full h-5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden flex p-0.5 gap-0.5 mb-4">
                    {annualStats.totalPoints === 0 ||
                    annualStats.isManualAnnualOnly ? (
                      <div className="w-full h-full flex items-center justify-center text-[10.5px] text-slate-400">
                        {annualStats.isManualAnnualOnly
                          ? `Overall annual total (${annualStats.totalPoints} pts) — no quarter breakdown`
                          : `No points allocated in FY ${selectedYear}`}
                      </div>
                    ) : (
                      quarterSummaries.map((q) => {
                        const widthPct =
                          (q.totalPoints / annualStats.totalPoints) * 100;
                        if (widthPct <= 0) return null;
                        return (
                          <div
                            key={q.key}
                            style={{ width: `${widthPct}%` }}
                            title={`${q.label}: ${q.totalPoints} pts (${formatBDT(q.totalAmount)})`}
                            className={`h-full first:rounded-l-xs last:rounded-r-xs transition-all duration-500 ${q.dotColor}`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {quarterSummaries.map((q) => {
                    const pct =
                      annualStats.totalPoints > 0
                        ? Math.round(
                            (q.totalPoints / annualStats.totalPoints) * 100,
                          )
                        : 0;
                    return (
                      <div
                        key={q.key}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-xs ${q.dotColor}`}
                          />
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {q.label}
                          </span>
                        </div>
                        <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          {q.totalPoints}p ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Stage Distribution Card */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-3.5">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Delivery Maturity
                    </span>
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                      FY {selectedYear} Valuation by Lifecycle Stage
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-medium text-slate-600 dark:text-slate-300">
                    {yearStageBreakdown.length} active{" "}
                    {yearStageBreakdown.length === 1 ? "stage" : "stages"}
                  </span>
                </div>

                {yearStageBreakdown.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                    {annualStats.isManualAnnualOnly
                      ? `FY ${selectedYear} uses a manual overall score (${annualStats.totalPoints} pts) without stage-level item breakdown.`
                      : `Assign NGN tickets in FY ${selectedYear} to inspect lifecycle stage distribution.`}
                  </div>
                ) : (
                  <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
                    {yearStageBreakdown.map((item) => {
                      const pct =
                        annualStats.totalPoints > 0
                          ? (item.points / annualStats.totalPoints) * 100
                          : 0;
                      return (
                        <div key={item.stage} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                              <span
                                className={`w-2 h-2 rounded-full ${item.meta.dotColor}`}
                              />
                              {item.stage}
                              <span className="text-[11px] text-slate-400 font-normal">
                                ({item.count}{" "}
                                {item.count === 1 ? "item" : "items"})
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                              {item.points} pts ·{" "}
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {formatBDT(item.amount)}
                              </span>
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full ${item.meta.dotColor} transition-all duration-500`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* 3. Multi-Year Master Historical Comparison */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Historical Trajectory (2020 – {availableYears[0]})
                  </span>
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    Multi-Year KPI Score & Valuation Trend
                  </h2>
                  {!readOnly && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Click any year&apos;s Total Points cell in the table below
                      to set an overall annual KPI score when item-level data is
                      unavailable.
                    </p>
                  )}
                </div>

                {/* Cumulative All-Time Executive Summary Bar */}
                <div className="flex flex-wrap items-center gap-4 px-4 py-2 rounded-md bg-slate-900 dark:bg-slate-950 text-white border border-slate-800">
                  <div>
                    <span className="text-[9.5px] uppercase tracking-wider text-slate-400 block">
                      All-Time Valuation
                    </span>
                    <span className="text-xs sm:text-sm font-bold font-mono text-emerald-400 tabular-nums">
                      {formatBDT(masterStats.totalAmount)}
                    </span>
                  </div>
                  <span className="h-6 w-px bg-slate-700" />
                  <div>
                    <span className="text-[9.5px] uppercase tracking-wider text-slate-400 block">
                      Cumulative Points
                    </span>
                    <span className="text-xs sm:text-sm font-bold font-mono text-indigo-300 tabular-nums">
                      {masterStats.totalPoints} pts
                    </span>
                  </div>
                  <span className="h-6 w-px bg-slate-700" />
                  <div>
                    <span className="text-[9.5px] uppercase tracking-wider text-slate-400 block">
                      Peak Fiscal Year
                    </span>
                    <span className="text-xs sm:text-sm font-bold font-mono text-white tabular-nums">
                      {masterStats.totalPoints > 0
                        ? `FY ${masterStats.peakYear.year}`
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Multi-Year Bar Chart */}
              <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5 mb-5 overflow-x-auto">
                <div className="min-w-[560px]">
                  <div className="grid grid-flow-col auto-cols-fr gap-3 sm:gap-4 items-end pt-5 px-2 border-b border-slate-200 dark:border-slate-800">
                    {allYearSummaries.map((yrData) => {
                      const isSelected = yrData.year === selectedYear;
                      const barHeightPx =
                        masterStats.maxYearPoints > 0 && yrData.totalPoints > 0
                          ? Math.max(
                              Math.round(
                                (yrData.totalPoints /
                                  masterStats.maxYearPoints) *
                                  YEAR_CHART_MAX_PX,
                              ),
                              12,
                            )
                          : 0;

                      return (
                        <button
                          key={yrData.year}
                          type="button"
                          onClick={() => setSelectedYear(yrData.year)}
                          title={`Select FY ${yrData.year}: ${yrData.totalPoints} pts (${formatBDT(yrData.totalAmount)})`}
                          className="flex flex-col items-center justify-end group cursor-pointer focus:outline-none"
                        >
                          <div className="text-center mb-2">
                            <div
                              className={`text-xs font-mono font-semibold tabular-nums ${
                                isSelected
                                  ? "text-indigo-700 dark:text-indigo-400"
                                  : "text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              {yrData.totalPoints} pts
                            </div>
                            <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums truncate max-w-[95px]">
                              {formatBDT(yrData.totalAmount, true)}
                            </div>
                          </div>

                          {barHeightPx > 0 ? (
                            <div
                              style={{ height: `${barHeightPx}px` }}
                              className={`w-12 sm:w-14 rounded-t transition-all duration-500 ease-out ${
                                isSelected
                                  ? "bg-indigo-600 ring-2 ring-indigo-600/25"
                                  : "bg-slate-400 dark:bg-slate-600 group-hover:bg-indigo-500"
                              }`}
                            />
                          ) : (
                            <div
                              className={`w-12 sm:w-14 h-1 rounded-t transition-colors ${
                                isSelected
                                  ? "bg-indigo-600"
                                  : "bg-slate-300 dark:bg-slate-700 group-hover:bg-indigo-400"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Year X-Axis */}
                  <div className="grid grid-flow-col auto-cols-fr gap-3 sm:gap-4 pt-3 px-2">
                    {allYearSummaries.map((yrData) => {
                      const isSelected = yrData.year === selectedYear;
                      return (
                        <button
                          key={yrData.year}
                          type="button"
                          onClick={() => setSelectedYear(yrData.year)}
                          className="text-center cursor-pointer focus:outline-none group"
                        >
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                              isSelected
                                ? "bg-slate-900 dark:bg-indigo-600 text-white"
                                : "text-slate-700 dark:text-slate-300 group-hover:bg-slate-200 dark:group-hover:bg-slate-800"
                            }`}
                          >
                            FY {yrData.year}
                          </span>
                          <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {yrData.hasOverride && yrData.ticketCount === 0
                              ? "Annual total"
                              : `${yrData.ticketCount} ${yrData.ticketCount === 1 ? "item" : "items"}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Multi-Year Financial & Score Matrix */}
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Fiscal Year</th>
                      <th className="py-2.5 px-3 text-right">Q1</th>
                      <th className="py-2.5 px-3 text-right">Q2</th>
                      <th className="py-2.5 px-3 text-right">Q3</th>
                      <th className="py-2.5 px-3 text-right">Q4</th>
                      <th className="py-2.5 px-3 text-right">Separate</th>
                      <th className="py-2.5 px-3 text-right">Live / Total</th>
                      <th className="py-2.5 px-3 text-right">Total Points</th>
                      <th className="py-2.5 px-4 text-right">
                        Total Valuation
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {allYearSummaries.map((yrData) => {
                      const isSelected = yrData.year === selectedYear;
                      const isEditingThisYear =
                        editingYearTotal === yrData.year;
                      const isManualOnly =
                        yrData.hasOverride && yrData.ticketCount === 0;

                      return (
                        <tr
                          key={yrData.year}
                          onClick={() => setSelectedYear(yrData.year)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-indigo-50/60 dark:bg-indigo-950/30 font-semibold"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>FY {yrData.year}</span>
                            {isSelected && (
                              <span className="text-[9.5px] font-semibold uppercase tracking-wider px-1.5 py-0.2 rounded bg-slate-900 dark:bg-indigo-600 text-white">
                                Selected
                              </span>
                            )}
                            {yrData.hasOverride && (
                              <span className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                Manual
                              </span>
                            )}
                          </td>
                          {yrData.byQuarter.map((q) => (
                            <td
                              key={q.key}
                              className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums"
                            >
                              {isManualOnly ? "—" : `${q.points} pts`}
                            </td>
                          ))}
                          <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                            {isManualOnly
                              ? "—"
                              : yrData.separatePoints > 0
                                ? `${yrData.separatePoints} pts`
                                : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                            {isManualOnly
                              ? "—"
                              : `${yrData.liveCount}/${yrData.ticketCount}`}
                          </td>
                          <td
                            onClick={(e) => {
                              if (!readOnly) {
                                e.stopPropagation();
                                if (!isEditingThisYear) {
                                  startEditYearOverride(
                                    yrData.year,
                                    yrData.hasOverride
                                      ? yrData.overridePoints
                                      : yrData.totalPoints || undefined,
                                  );
                                }
                              }
                            }}
                            className="py-2 px-3 text-right font-mono font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums"
                          >
                            {isEditingThisYear && !readOnly ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  autoFocus
                                  placeholder="Auto"
                                  value={yearTotalDraft}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === "" || /^\d*\.?\d*$/.test(val)) {
                                      setYearTotalDraft(val);
                                    }
                                  }}
                                  onBlur={() => commitYearOverride(yrData.year)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      commitYearOverride(yrData.year);
                                    } else if (e.key === "Escape") {
                                      setEditingYearTotal(null);
                                    }
                                  }}
                                  className="w-20 bg-white dark:bg-slate-950 border border-indigo-600 rounded px-1.5 py-0.5 text-right text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                            ) : (
                              <span
                                title={
                                  readOnly
                                    ? undefined
                                    : "Click to set or edit overall annual KPI points"
                                }
                                className={
                                  !readOnly
                                    ? "inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-indigo-100/70 dark:hover:bg-indigo-950/60 transition-colors"
                                    : ""
                                }
                              >
                                <span>{yrData.totalPoints} pts</span>
                                {!readOnly && (
                                  <span className="text-[10px] font-normal text-slate-400">
                                    ✎
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatBDT(yrData.totalAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* ================================================================
          ASSIGN NGN TICKETS MODAL (QUARTER OR SEPARATE)
         ================================================================ */}
      {assignTarget && !readOnly && (
        <div
          onClick={() => setAssignTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-2xs cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-5 overflow-hidden cursor-default max-h-[85dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3 flex-shrink-0">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {assignTarget === "SEPARATE"
                    ? `Assign Separate NGN Initiatives (FY ${selectedYear})`
                    : `Assign Initiatives to ${assignTarget} (FY ${selectedYear})`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {assignTarget === "SEPARATE"
                    ? `Select NGN tickets to include in FY ${selectedYear} without assigning to any quarter.`
                    : `Select NGN tickets to include in ${assignTarget} of FY ${selectedYear}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            <input
              type="text"
              autoFocus
              placeholder="Search by Ticket ID, title, or owner…"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 mb-3 flex-shrink-0"
            />

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900">
              {candidateTickets.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                  No matching tickets available.
                </div>
              ) : (
                candidateTickets.map((t) => {
                  const checked = selectedToAssign.has(t.id);
                  const currentAssignment = getExistingAssignmentLabel(t);

                  return (
                    <label
                      key={t.id}
                      className={`flex items-center gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${
                        checked ? "bg-indigo-50/50 dark:bg-indigo-950/30" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedToAssign((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(t.id);
                            else next.delete(t.id);
                            return next;
                          });
                        }}
                        className="accent-indigo-600 rounded w-4 h-4 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-200">
                            {t.ticketId}
                          </span>
                          {currentAssignment && (
                            <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              Currently in {currentAssignment}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {t.title}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800 mt-3 flex-shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {selectedToAssign.size} ticket
                {selectedToAssign.size !== 1 ? "s" : ""} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="px-3 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedToAssign.size === 0}
                  onClick={handleConfirmAssign}
                  className="px-4 py-1.5 rounded-md bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  {assignTarget === "SEPARATE"
                    ? `Add to FY ${selectedYear} Separate`
                    : `Add to ${assignTarget}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}