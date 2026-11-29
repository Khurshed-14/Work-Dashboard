import { useState, useMemo } from "react";
import { Ticket } from "@/shared/types";
import { formatDateShort } from "@/shared/utils";

interface Props {
  tickets: Ticket[];
  pointRate: number;
  readOnly?: boolean;
  yearPointsOverrides?: Record<number, number>;
  separateTicketIdsByYear?: Record<number, string[]>;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onExportSelected?: (tickets: Ticket[]) => void;
}

type ChartTab =
  | "golive-year-quarter"
  | "kpi-yearly"
  | "kpi-quarterly"
  | "total-yearly"
  | "live-vs-not-yearly"
  | "live-vs-not-quarterly";

const CHART_TABS: {
  id: ChartTab;
  label: string;
  subtitle: string;
}[] = [
  {
    id: "golive-year-quarter",
    label: "Year & Quarter Breakdown",
    subtitle:
      "Year-wise quarterly breakdown (Q1–Q4 & Separate) matching KPI View allocations",
  },
  {
    id: "kpi-yearly",
    label: "Year-Wise KPI",
    subtitle:
      "Annual KPI points and BDT valuation trajectory across fiscal years",
  },
  {
    id: "kpi-quarterly",
    label: "Quarter-Wise KPI",
    subtitle:
      "Quarterly KPI score and BDT valuation progression within a fiscal year",
  },
  {
    id: "total-yearly",
    label: "Total Items Year-Wise",
    subtitle: "Total KPI portfolio initiative volume per fiscal year",
  },
  {
    id: "live-vs-not-yearly",
    label: "Live vs Not Live (Year)",
    subtitle:
      "Annual comparison of initiatives that went Live versus remaining open",
  },
  {
    id: "live-vs-not-quarterly",
    label: "Live vs Not Live (Quarter)",
    subtitle: "Quarter-by-quarter comparison of Went Live vs. Did Not Go Live",
  },
];

const QUARTER_KEYS = ["Q1", "Q2", "Q3", "Q4", "UNSCHEDULED"] as const;
type QuarterBucketKey = (typeof QUARTER_KEYS)[number];

const QUARTER_META: Record<
  QuarterBucketKey,
  {
    shortLabel: string;
    fullLabel: string;
    months: string;
    barClass: string;
    badgeClass: string;
  }
> = {
  Q1: {
    shortLabel: "Q1",
    fullLabel: "Quarter 1",
    months: "Jan – Mar",
    barClass: "bg-indigo-600",
    badgeClass:
      "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60",
  },
  Q2: {
    shortLabel: "Q2",
    fullLabel: "Quarter 2",
    months: "Apr – Jun",
    barClass: "bg-blue-500",
    badgeClass:
      "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
  },
  Q3: {
    shortLabel: "Q3",
    fullLabel: "Quarter 3",
    months: "Jul – Sep",
    barClass: "bg-teal-500",
    badgeClass:
      "bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
  },
  Q4: {
    shortLabel: "Q4",
    fullLabel: "Quarter 4",
    months: "Oct – Dec",
    barClass: "bg-emerald-600",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
  },
  UNSCHEDULED: {
    shortLabel: "Sep.",
    fullLabel: "Separate / Unscheduled",
    months: "No Quarter",
    barClass: "bg-slate-500",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700",
  },
};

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

function getTicketQuarterBucket(t: Ticket): QuarterBucketKey {
  if (
    t.kpiQuarter === "Q1" ||
    t.kpiQuarter === "Q2" ||
    t.kpiQuarter === "Q3" ||
    t.kpiQuarter === "Q4"
  ) {
    return t.kpiQuarter;
  }
  return "UNSCHEDULED";
}

function formatDeltaBadge(current: number, previous: number | null) {
  if (previous === null) return null;
  const diff = current - previous;
  if (diff === 0) {
    return {
      text: "0% (No change)",
      className:
        "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400",
    };
  }
  const sign = diff > 0 ? "+" : "";
  const pct =
    previous > 0 ? ` (${sign}${Math.round((diff / previous) * 100)}%)` : "";
  return {
    text: `${sign}${diff.toLocaleString("en-BD")}${pct}`,
    className:
      diff > 0
        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
        : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300",
  };
}

export default function MasterDashboardView({
  tickets,
  pointRate,
  yearPointsOverrides,
  separateTicketIdsByYear,
  onOpen,
  onExportSelected,
}: Props) {
  const currentYear = new Date().getFullYear();

  const [activeTab, setActiveTab] = useState<ChartTab>("golive-year-quarter");
  const [highlightedQuarter, setHighlightedQuarter] =
    useState<QuarterBucketKey | null>(null);
  const [selectedYearForQuarterCharts, setSelectedYearForQuarterCharts] =
    useState<number>(currentYear);
  const [drilldownModal, setDrilldownModal] = useState<{
    title: string;
    subtitle: string;
    tickets: Ticket[];
  } | null>(null);

  const effectiveYearOverrides = useMemo<Record<number, number>>(() => {
    if (yearPointsOverrides) return yearPointsOverrides;
    try {
      const raw = localStorage.getItem(YEAR_OVERRIDES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, [yearPointsOverrides]);

  const effectiveSeparateIdsByYear = useMemo<Record<number, string[]>>(() => {
    if (separateTicketIdsByYear) return separateTicketIdsByYear;
    try {
      const raw = localStorage.getItem(SEPARATE_TICKET_IDS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, [separateTicketIdsByYear]);

  function getYearTicketSets(yr: number) {
    const quarterlyTickets = tickets.filter(
      (t) => t.kpiYear === yr && Boolean(t.kpiQuarter),
    );
    const quarterlyIdSet = new Set(quarterlyTickets.map((t) => t.id));
    const separateIdSet = new Set(effectiveSeparateIdsByYear[yr] || []);

    const separateTickets = tickets.filter(
      (t) =>
        !quarterlyIdSet.has(t.id) &&
        ((t.kpiYear === yr && !t.kpiQuarter) || separateIdSet.has(t.id)),
    );

    return {
      quarterlyTickets,
      separateTickets,
      allYearTickets: [...quarterlyTickets, ...separateTickets],
    };
  }

  const allYears = useMemo(() => {
    const yearSet = new Set<number>();
    const startYear = 2020;
    const endYear = Math.max(currentYear, 2026);
    for (let y = startYear; y <= endYear; y++) {
      yearSet.add(y);
    }
    tickets.forEach((t) => {
      if (t.kpiYear) yearSet.add(t.kpiYear);
    });
    Object.keys(effectiveYearOverrides).forEach((yrKey) => {
      const parsed = Number(yrKey);
      if (!isNaN(parsed)) yearSet.add(parsed);
    });
    Object.keys(effectiveSeparateIdsByYear).forEach((yrKey) => {
      const parsed = Number(yrKey);
      if (!isNaN(parsed)) yearSet.add(parsed);
    });

    const chronological = Array.from(yearSet).sort((a, b) => a - b);
    return {
      chronological,
      descending: [...chronological].reverse(),
    };
  }, [
    tickets,
    currentYear,
    effectiveYearOverrides,
    effectiveSeparateIdsByYear,
  ]);

  const activeQuarterYear = useMemo(() => {
    if (allYears.descending.includes(selectedYearForQuarterCharts)) {
      return selectedYearForQuarterCharts;
    }
    return allYears.descending[0] ?? currentYear;
  }, [allYears.descending, selectedYearForQuarterCharts, currentYear]);

  // =========================================================================
  // DATASET A: YEAR-WISE METRICS
  // =========================================================================
  const yearlyData = useMemo(() => {
    const years = allYears.chronological;

    return years.map((yr, idx) => {
      const { allYearTickets: items } = getYearTicketSets(yr);
      const liveItems = items.filter((t) => t.currentStage === "Live");
      const notLiveItems = items.filter((t) => t.currentStage !== "Live");

      const itemsByQuarter = QUARTER_KEYS.reduce(
        (acc, qKey) => {
          acc[qKey] = items.filter((t) => getTicketQuarterBucket(t) === qKey);
          return acc;
        },
        {} as Record<QuarterBucketKey, Ticket[]>,
      );

      const liveByQuarter = QUARTER_KEYS.reduce(
        (acc, qKey) => {
          acc[qKey] = liveItems.filter(
            (t) => getTicketQuarterBucket(t) === qKey,
          );
          return acc;
        },
        {} as Record<QuarterBucketKey, Ticket[]>,
      );

      const itemizedPoints = items.reduce(
        (s, t) => s + (Number(t.kpiPoints) || 0),
        0,
      );
      const itemizedLivePoints = liveItems.reduce(
        (s, t) => s + (Number(t.kpiPoints) || 0),
        0,
      );

      const overrideVal = effectiveYearOverrides[yr];
      const hasOverride = overrideVal !== undefined && overrideVal !== null;
      const totalPoints = hasOverride ? Number(overrideVal) : itemizedPoints;
      const livePoints =
        hasOverride && items.length === 0 ? totalPoints : itemizedLivePoints;
      const pipelinePoints = Math.max(0, totalPoints - livePoints);

      const prevYr = idx > 0 ? years[idx - 1] : null;
      let prevPoints: number | null = null;
      if (prevYr !== null) {
        const prevOverride = effectiveYearOverrides[prevYr];
        if (prevOverride !== undefined && prevOverride !== null) {
          prevPoints = Number(prevOverride);
        } else {
          const { allYearTickets: prevItems } = getYearTicketSets(prevYr);
          prevPoints = prevItems.reduce(
            (s, t) => s + (Number(t.kpiPoints) || 0),
            0,
          );
        }
      }

      return {
        year: yr,
        items,
        liveItems,
        notLiveItems,
        totalCount: items.length,
        liveCount: liveItems.length,
        notLiveCount: notLiveItems.length,
        liveRatePct:
          items.length > 0
            ? Math.round((liveItems.length / items.length) * 100)
            : 0,
        itemsByQuarter,
        liveByQuarter,
        hasOverride,
        totalPoints,
        livePoints,
        pipelinePoints,
        totalAmount: totalPoints * pointRate,
        liveAmount: livePoints * pointRate,
        pipelineAmount: pipelinePoints * pointRate,
        ptsDelta: formatDeltaBadge(totalPoints, prevPoints),
        amtDelta: formatDeltaBadge(
          totalPoints * pointRate,
          prevPoints !== null ? prevPoints * pointRate : null,
        ),
      };
    });
  }, [
    allYears.chronological,
    tickets,
    pointRate,
    effectiveYearOverrides,
    effectiveSeparateIdsByYear,
  ]);

  const globalMetrics = useMemo(() => {
    const allAllocated = yearlyData.flatMap((y) => y.items);
    const total = allAllocated.length;
    const live = allAllocated.filter((t) => t.currentStage === "Live");
    const totalPts = yearlyData.reduce((s, y) => s + y.totalPoints, 0);
    const livePts = yearlyData.reduce((s, y) => s + y.livePoints, 0);

    return {
      allAllocatedTickets: allAllocated,
      totalCount: total,
      liveCount: live.length,
      notLiveCount: total - live.length,
      totalPoints: totalPts,
      livePoints: livePts,
      totalValuation: totalPts * pointRate,
      liveValuation: livePts * pointRate,
    };
  }, [yearlyData, pointRate]);

  // Top 4 cards switch to selected year metrics on Quarter-Wise KPI, Live vs Not Live (Year), and Live vs Not Live (Quarter)
  const isYearScopedSummary =
    activeTab === "kpi-quarterly" ||
    activeTab === "live-vs-not-yearly" ||
    activeTab === "live-vs-not-quarterly";

  const summaryMetrics = useMemo(() => {
    if (!isYearScopedSummary) {
      return {
        scopeLabel: null as string | null,
        totalCount: globalMetrics.totalCount,
        liveCount: globalMetrics.liveCount,
        notLiveCount: globalMetrics.notLiveCount,
        totalPoints: globalMetrics.totalPoints,
        livePoints: globalMetrics.livePoints,
        totalValuation: globalMetrics.totalValuation,
        liveValuation: globalMetrics.liveValuation,
      };
    }

    const yrEntry = yearlyData.find((y) => y.year === activeQuarterYear);
    if (!yrEntry) {
      return {
        scopeLabel: `FY ${activeQuarterYear}`,
        totalCount: 0,
        liveCount: 0,
        notLiveCount: 0,
        totalPoints: 0,
        livePoints: 0,
        totalValuation: 0,
        liveValuation: 0,
      };
    }

    return {
      scopeLabel: `FY ${activeQuarterYear}`,
      totalCount: yrEntry.totalCount,
      liveCount: yrEntry.liveCount,
      notLiveCount: yrEntry.notLiveCount,
      totalPoints: yrEntry.totalPoints,
      livePoints: yrEntry.livePoints,
      totalValuation: yrEntry.totalAmount,
      liveValuation: yrEntry.liveAmount,
    };
  }, [isYearScopedSummary, globalMetrics, yearlyData, activeQuarterYear]);

  // =========================================================================
  // DATASET B: QUARTER-WISE METRICS FOR `activeQuarterYear`
  // =========================================================================
  const quarterlyData = useMemo(() => {
    const { allYearTickets: yrItems } = getYearTicketSets(activeQuarterYear);

    return QUARTER_KEYS.map((qKey, idx) => {
      const items = yrItems.filter((t) => getTicketQuarterBucket(t) === qKey);
      const liveItems = items.filter((t) => t.currentStage === "Live");
      const notLiveItems = items.filter((t) => t.currentStage !== "Live");

      const totalPoints = items.reduce(
        (s, t) => s + (Number(t.kpiPoints) || 0),
        0,
      );
      const livePoints = liveItems.reduce(
        (s, t) => s + (Number(t.kpiPoints) || 0),
        0,
      );
      const pipelinePoints = Math.max(0, totalPoints - livePoints);

      const prevQKey = idx > 0 && idx < 4 ? QUARTER_KEYS[idx - 1] : null;
      const prevItems = prevQKey
        ? yrItems.filter((t) => getTicketQuarterBucket(t) === prevQKey)
        : null;
      const prevPoints =
        prevItems !== null
          ? prevItems.reduce((s, t) => s + (Number(t.kpiPoints) || 0), 0)
          : null;

      return {
        key: qKey,
        meta: QUARTER_META[qKey],
        items,
        liveItems,
        notLiveItems,
        totalCount: items.length,
        liveCount: liveItems.length,
        notLiveCount: notLiveItems.length,
        liveRatePct:
          items.length > 0
            ? Math.round((liveItems.length / items.length) * 100)
            : 0,
        totalPoints,
        livePoints,
        pipelinePoints,
        totalAmount: totalPoints * pointRate,
        liveAmount: livePoints * pointRate,
        ptsDelta: formatDeltaBadge(totalPoints, prevPoints),
      };
    });
  }, [tickets, activeQuarterYear, pointRate, effectiveSeparateIdsByYear]);

  const currentTabMeta =
    CHART_TABS.find((t) => t.id === activeTab) || CHART_TABS[0];

  const CHART_HEIGHT_PX = 340;
  const MIN_SEGMENT_PX = 20;

  const renderQuarterYearSelector = () => (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
        Fiscal Year:
      </span>
      {allYears.descending.map((yr) => (
        <button
          key={yr}
          type="button"
          onClick={() => setSelectedYearForQuarterCharts(yr)}
          className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
            activeQuarterYear === yr
              ? "bg-slate-900 dark:bg-indigo-600 text-white"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          FY {yr}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full h-full overflow-hidden bg-slate-50/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* ================================================================
          CORPORATE HEADER
         ================================================================ */}
      <header className="flex-shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 sm:px-7 py-3.5 z-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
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
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                Master Executive Analytics
              </h1>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                Switch between annual and quarterly Go-Live, KPI score, and BDT valuation charts
              </p>
            </div>
          </div>

          {onExportSelected &&
            globalMetrics.allAllocatedTickets.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onExportSelected(globalMetrics.allAllocatedTickets)
                }
                className="h-7 px-3 rounded-md bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Export ({globalMetrics.allAllocatedTickets.length})
              </button>
            )}
        </div>

        {/* ==============================================================
            GRAPH SWITCHER TABS
           ============================================================== */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {CHART_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs whitespace-nowrap transition-colors cursor-pointer border ${
                  isActive
                    ? "bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600 font-semibold shadow-2xs"
                    : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* ================================================================
          MAIN SINGLE-VIEW GRAPH STAGE
         ================================================================ */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 space-y-5">
        {/* Compact 4-KPI Summary Strip (Year-scoped on Quarter-Wise KPI & Live vs Not Live tabs) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                KPI Initiatives
                {summaryMetrics.scopeLabel ? ` · ${summaryMetrics.scopeLabel}` : ""}
              </span>
              <span className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                {summaryMetrics.totalCount}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {summaryMetrics.liveCount} Live · {summaryMetrics.notLiveCount} Open
            </span>
          </div>

          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Go-Live Rate
                {summaryMetrics.scopeLabel ? ` · ${summaryMetrics.scopeLabel}` : ""}
              </span>
              <span className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                {summaryMetrics.totalCount > 0
                  ? Math.round(
                      (summaryMetrics.liveCount / summaryMetrics.totalCount) *
                        100,
                    )
                  : 0}
                %
              </span>
            </div>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
              {summaryMetrics.liveCount} went Live
            </span>
          </div>

          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Total KPI Score
                {summaryMetrics.scopeLabel ? ` · ${summaryMetrics.scopeLabel}` : ""}
              </span>
              <span className="text-lg font-bold font-mono text-indigo-700 dark:text-indigo-400 tabular-nums">
                {summaryMetrics.totalPoints} pts
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {summaryMetrics.livePoints} pts realized
            </span>
          </div>

          <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Total Valuation
                {summaryMetrics.scopeLabel ? ` · ${summaryMetrics.scopeLabel}` : ""}
              </span>
              <span className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                {formatBDT(summaryMetrics.totalValuation, true)}
              </span>
            </div>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
              {formatBDT(summaryMetrics.liveValuation, true)} live
            </span>
          </div>
        </section>

        {/* ==============================================================
            CHART 1: YEAR-WISE QUARTER BREAKDOWN (CLICKABLE PER QUARTER)
           ============================================================== */}
        {activeTab === "golive-year-quarter" && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Portfolio Distribution · Click any quarter segment to inspect
                </span>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentTabMeta.subtitle}
                </h2>
              </div>

              {/* Interactive Quarter Legend */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                {QUARTER_KEYS.map((qKey) => {
                  const isHighlighted = highlightedQuarter === qKey;
                  return (
                    <button
                      key={qKey}
                      type="button"
                      onClick={() =>
                        setHighlightedQuarter((prev) =>
                          prev === qKey ? null : qKey,
                        )
                      }
                      title={`Highlight ${QUARTER_META[qKey].fullLabel}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border transition-all cursor-pointer ${
                        isHighlighted
                          ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 font-semibold"
                          : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-xs ${QUARTER_META[qKey].barClass}`}
                      />
                      {QUARTER_META[qKey].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {(() => {
              const maxItems = Math.max(
                ...yearlyData.map((y) => y.totalCount),
                1,
              );

              return (
                <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-6 overflow-x-auto">
                  <div className="min-w-[680px]">
                    <div className="grid grid-flow-col auto-cols-fr gap-4 items-end pt-8 px-3 border-b border-slate-200 dark:border-slate-800">
                      {yearlyData.map((yr) => {
                        const activeSegments = QUARTER_KEYS.filter(
                          (qKey) => yr.itemsByQuarter[qKey].length > 0,
                        );
                        const stackedTopToBottom = [...activeSegments].reverse();
                        const isManualOnly =
                          yr.hasOverride && yr.totalCount === 0;

                        return (
                          <div
                            key={yr.year}
                            className="flex flex-col items-center justify-end"
                          >
                            {/* Top label opens all items in that fiscal year */}
                            <div
                              role={yr.totalCount > 0 ? "button" : undefined}
                              tabIndex={yr.totalCount > 0 ? 0 : undefined}
                              onClick={() => {
                                if (yr.totalCount > 0) {
                                  setDrilldownModal({
                                    title: `FY ${yr.year} — All Allocated Items`,
                                    subtitle: `${yr.totalCount} total items · ${yr.liveCount} went Live`,
                                    tickets: yr.items,
                                  });
                                }
                              }}
                              title={
                                yr.totalCount > 0
                                  ? `View all ${yr.totalCount} items in FY ${yr.year}`
                                  : isManualOnly
                                    ? `FY ${yr.year} manual annual override: ${yr.totalPoints} pts`
                                    : undefined
                              }
                              className={`text-center mb-2.5 ${
                                yr.totalCount > 0
                                  ? "cursor-pointer hover:opacity-75 transition-opacity"
                                  : ""
                              }`}
                            >
                              <div className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                {isManualOnly
                                  ? `${yr.totalPoints} pts`
                                  : `${yr.totalCount} items`}
                              </div>
                              {!isManualOnly && (
                                <div className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-400">
                                  {yr.liveCount} live
                                </div>
                              )}
                            </div>

                            {stackedTopToBottom.length > 0 ? (
                              <div className="w-16 sm:w-20 flex flex-col gap-[2px]">
                                {stackedTopToBottom.map((qKey) => {
                                  const quarterTickets =
                                    yr.itemsByQuarter[qKey];
                                  const count = quarterTickets.length;
                                  const liveInQ = quarterTickets.filter(
                                    (t) => t.currentStage === "Live",
                                  ).length;
                                  const segmentPx = Math.max(
                                    Math.round(
                                      (count / maxItems) * CHART_HEIGHT_PX,
                                    ),
                                    MIN_SEGMENT_PX,
                                  );
                                  const isDimmed =
                                    highlightedQuarter !== null &&
                                    highlightedQuarter !== qKey;

                                  return (
                                    <div
                                      key={qKey}
                                      role="button"
                                      tabIndex={0}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDrilldownModal({
                                          title: `FY ${yr.year} · ${QUARTER_META[qKey].fullLabel}`,
                                          subtitle: `${count} initiative${count === 1 ? "" : "s"} (${liveInQ} went Live)`,
                                          tickets: quarterTickets,
                                        });
                                      }}
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === "Enter" ||
                                          e.key === " "
                                        ) {
                                          e.preventDefault();
                                          setDrilldownModal({
                                            title: `FY ${yr.year} · ${QUARTER_META[qKey].fullLabel}`,
                                            subtitle: `${count} initiative${count === 1 ? "" : "s"} (${liveInQ} went Live)`,
                                            tickets: quarterTickets,
                                          });
                                        }
                                      }}
                                      style={{ height: `${segmentPx}px` }}
                                      title={`Click to open FY ${yr.year} ${QUARTER_META[qKey].fullLabel} (${count} items, ${liveInQ} live)`}
                                      className={`w-full ${QUARTER_META[qKey].barClass} first:rounded-t last:rounded-b-xs flex items-center justify-center text-[10.5px] font-mono font-bold text-white leading-none select-none cursor-pointer transition-all hover:scale-[1.04] hover:brightness-110 hover:ring-2 hover:ring-slate-900/30 dark:hover:ring-white/50 hover:z-10 ${
                                        isDimmed ? "opacity-25" : "opacity-100"
                                      }`}
                                    >
                                      {count}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : isManualOnly ? (
                              <div
                                title={`FY ${yr.year} Manual KPI Override (${yr.totalPoints} pts)`}
                                className="w-16 sm:w-20 h-4 rounded-t bg-indigo-500/80 dark:bg-indigo-500/70 flex items-center justify-center text-[9px] font-mono font-bold text-white"
                              >
                                {yr.totalPoints}p
                              </div>
                            ) : (
                              <div className="w-16 sm:w-20 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* X-Axis */}
                    <div className="grid grid-flow-col auto-cols-fr gap-4 pt-3.5 px-3">
                      {yearlyData.map((yr) => {
                        const isManualOnly =
                          yr.hasOverride && yr.totalCount === 0;
                        return (
                          <div key={yr.year} className="text-center">
                            <span className="text-xs font-bold text-slate-900 dark:text-white block">
                              FY {yr.year}
                            </span>
                            <span className="text-[10.5px] text-slate-500">
                              {isManualOnly
                                ? formatBDT(yr.totalAmount, true)
                                : `${yr.liveRatePct}% live rate`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Compact Quarter-by-Year Matrix */}
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Fiscal Year</th>
                    {QUARTER_KEYS.map((qKey) => (
                      <th key={qKey} className="py-2.5 px-3 text-right">
                        {QUARTER_META[qKey].shortLabel}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right">KPI Points</th>
                    <th className="py-2.5 px-4 text-right">Live / Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {[...yearlyData].reverse().map((yr) => {
                    const isManualOnly =
                      yr.hasOverride && yr.totalCount === 0;

                    return (
                      <tr
                        key={yr.year}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>FY {yr.year}</span>
                          {yr.hasOverride && (
                            <span className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                              Manual
                            </span>
                          )}
                        </td>
                        {QUARTER_KEYS.map((qKey) => {
                          const list = yr.itemsByQuarter[qKey];
                          const liveInQ = list.filter(
                            (t) => t.currentStage === "Live",
                          ).length;
                          return (
                            <td
                              key={qKey}
                              onClick={() =>
                                list.length > 0 &&
                                setDrilldownModal({
                                  title: `FY ${yr.year} · ${QUARTER_META[qKey].fullLabel}`,
                                  subtitle: `${list.length} initiatives (${liveInQ} went Live)`,
                                  tickets: list,
                                })
                              }
                              className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                list.length > 0
                                  ? "font-semibold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                                  : "text-slate-400"
                              }`}
                            >
                              {isManualOnly ? "—" : list.length}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                          {yr.totalPoints} pts
                        </td>
                        <td
                          onClick={() =>
                            yr.totalCount > 0 &&
                            setDrilldownModal({
                              title: `FY ${yr.year} — All Allocated Items`,
                              subtitle: `${yr.liveCount} of ${yr.totalCount} went Live`,
                              tickets: yr.items,
                            })
                          }
                          className={`py-2.5 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums ${
                            yr.totalCount > 0
                              ? "hover:underline cursor-pointer"
                              : ""
                          }`}
                        >
                          {isManualOnly
                            ? "Manual Total"
                            : `${yr.liveCount} / ${yr.totalCount}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==============================================================
            CHART 2: YEAR-WISE KPI & AMOUNT GRAPHS
           ============================================================== */}
        {activeTab === "kpi-yearly" && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Annual KPI & Valuation Trajectory
                </span>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentTabMeta.subtitle}
                </h2>
              </div>

              <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Total KPI Valuation
                </span>
              </div>
            </div>

            {(() => {
              const maxPts = Math.max(
                ...yearlyData.map((y) => y.totalPoints),
                1,
              );

              return (
                <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-6 overflow-x-auto">
                  <div className="min-w-[680px]">
                    <div className="grid grid-flow-col auto-cols-fr gap-4 items-end pt-8 px-3 border-b border-slate-200 dark:border-slate-800">
                      {yearlyData.map((yr) => {
                        const barPx =
                          yr.totalPoints > 0
                            ? Math.max(
                                Math.round(
                                  (yr.totalPoints / maxPts) * CHART_HEIGHT_PX,
                                ),
                                20,
                              )
                            : 0;

                        return (
                          <div
                            key={yr.year}
                            onClick={() =>
                              yr.totalCount > 0 &&
                              setDrilldownModal({
                                title: `FY ${yr.year} — KPI Breakdown`,
                                subtitle: `${yr.totalPoints} total pts · ${formatBDT(yr.totalAmount)}`,
                                tickets: yr.items,
                              })
                            }
                            className={`flex flex-col items-center justify-end group ${
                              yr.totalCount > 0 ? "cursor-pointer" : ""
                            }`}
                          >
                            <div className="text-center mb-2.5 space-y-0.5">
                              <div className="text-xs font-mono font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                                {yr.totalPoints} pts
                              </div>
                              <div className="text-[10.5px] font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                {formatBDT(yr.totalAmount, true)}
                              </div>
                              {yr.ptsDelta && (
                                <span
                                  className={`inline-block text-[9.5px] font-mono font-semibold px-1.5 py-0.2 rounded ${yr.ptsDelta.className}`}
                                >
                                  {yr.ptsDelta.text}
                                </span>
                              )}
                            </div>

                            {barPx > 0 ? (
                              <div
                                style={{ height: `${barPx}px` }}
                                className="w-16 sm:w-20 rounded-t bg-emerald-600 group-hover:ring-2 group-hover:ring-emerald-500/40 transition-all"
                              />
                            ) : (
                              <div className="w-16 sm:w-20 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-flow-col auto-cols-fr gap-4 pt-3.5 px-3">
                      {yearlyData.map((yr) => (
                        <div key={yr.year} className="text-center">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            FY {yr.year}
                          </span>
                          <span className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-400">
                            {formatBDT(yr.liveAmount, true)} live
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* ==============================================================
            CHART 3: QUARTER-WISE KPI & AMOUNT GRAPHS
           ============================================================== */}
        {activeTab === "kpi-quarterly" && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  FY {activeQuarterYear} Quarterly KPI & Valuation
                </span>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentTabMeta.subtitle}
                </h2>
              </div>

              {renderQuarterYearSelector()}
            </div>

            {(() => {
              const maxPts = Math.max(
                ...quarterlyData.map((q) => q.totalPoints),
                1,
              );

              return (
                <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-6 overflow-x-auto">
                  <div className="min-w-[540px]">
                    <div className="grid grid-cols-5 gap-5 items-end pt-8 px-4 border-b border-slate-200 dark:border-slate-800">
                      {quarterlyData.map((q) => {
                        const barPx =
                          q.totalPoints > 0
                            ? Math.max(
                                Math.round(
                                  (q.totalPoints / maxPts) * CHART_HEIGHT_PX,
                                ),
                                20,
                              )
                            : 0;

                        return (
                          <div
                            key={q.key}
                            onClick={() =>
                              q.totalCount > 0 &&
                              setDrilldownModal({
                                title: `FY ${activeQuarterYear} · ${q.meta.fullLabel}`,
                                subtitle: `${q.totalPoints} pts · ${formatBDT(q.totalAmount)}`,
                                tickets: q.items,
                              })
                            }
                            className={`flex flex-col items-center justify-end group ${
                              q.totalCount > 0 ? "cursor-pointer" : ""
                            }`}
                          >
                            <div className="text-center mb-2.5 space-y-0.5">
                              <div className="text-xs font-mono font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                                {q.totalPoints} pts
                              </div>
                              <div className="text-[10.5px] font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                {formatBDT(q.totalAmount, true)}
                              </div>
                              {q.ptsDelta && (
                                <span
                                  className={`inline-block text-[9.5px] font-mono font-semibold px-1.5 py-0.2 rounded ${q.ptsDelta.className}`}
                                >
                                  QoQ {q.ptsDelta.text}
                                </span>
                              )}
                            </div>

                            {barPx > 0 ? (
                              <div
                                style={{ height: `${barPx}px` }}
                                className="w-20 sm:w-24 rounded-t bg-emerald-600 group-hover:ring-2 group-hover:ring-emerald-500/40 transition-all"
                              />
                            ) : (
                              <div className="w-20 sm:w-24 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-5 gap-5 pt-3.5 px-4">
                      {quarterlyData.map((q) => (
                        <div key={q.key} className="text-center">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            {q.meta.shortLabel}
                          </span>
                          <span className="text-[10.5px] text-slate-500">
                            {q.meta.months}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* ==============================================================
            CHART 4: TOTAL ITEMS YEAR-WISE GRAPHS
           ============================================================== */}
        {activeTab === "total-yearly" && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Annual Portfolio Volume
                </span>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentTabMeta.subtitle}
                </h2>
              </div>

              <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
                Total: {globalMetrics.totalCount} initiatives across{" "}
                {yearlyData.length} years
              </span>
            </div>

            {(() => {
              const maxCount = Math.max(
                ...yearlyData.map((y) => y.totalCount),
                1,
              );

              return (
                <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-6 overflow-x-auto">
                  <div className="min-w-[680px]">
                    <div className="grid grid-flow-col auto-cols-fr gap-4 items-end pt-8 px-3 border-b border-slate-200 dark:border-slate-800">
                      {yearlyData.map((yr, idx) => {
                        const prevCount =
                          idx > 0 ? yearlyData[idx - 1].totalCount : null;
                        const delta = formatDeltaBadge(
                          yr.totalCount,
                          prevCount,
                        );
                        const barPx =
                          yr.totalCount > 0
                            ? Math.max(
                                Math.round(
                                  (yr.totalCount / maxCount) * CHART_HEIGHT_PX,
                                ),
                                20,
                              )
                            : 0;

                        return (
                          <div
                            key={yr.year}
                            onClick={() =>
                              yr.totalCount > 0 &&
                              setDrilldownModal({
                                title: `FY ${yr.year} — All Initiatives`,
                                subtitle: `${yr.totalCount} total items`,
                                tickets: yr.items,
                              })
                            }
                            className={`flex flex-col items-center justify-end group ${
                              yr.totalCount > 0 ? "cursor-pointer" : ""
                            }`}
                          >
                            <div className="text-center mb-2.5 space-y-0.5">
                              <div className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                {yr.totalCount} items
                              </div>
                              {delta && (
                                <span
                                  className={`inline-block text-[9.5px] font-mono font-semibold px-1.5 py-0.2 rounded ${delta.className}`}
                                >
                                  {delta.text}
                                </span>
                              )}
                            </div>

                            {barPx > 0 ? (
                              <div
                                style={{ height: `${barPx}px` }}
                                className="w-16 sm:w-20 rounded-t bg-slate-800 dark:bg-indigo-600 group-hover:bg-indigo-600 dark:group-hover:bg-indigo-500 transition-colors"
                              />
                            ) : (
                              <div className="w-16 sm:w-20 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-flow-col auto-cols-fr gap-4 pt-3.5 px-3">
                      {yearlyData.map((yr) => (
                        <div key={yr.year} className="text-center">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            FY {yr.year}
                          </span>
                          <span className="text-[10.5px] font-mono text-slate-500">
                            {yr.totalPoints} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* ==============================================================
            CHART 5: TOTAL ITEMS WENT LIVE VS NOT LIVE PER YEAR
           ============================================================== */}
        {activeTab === "live-vs-not-yearly" && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Annual Delivery Conversion
                </span>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentTabMeta.subtitle}
                </h2>
              </div>

              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    Went Live
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                    Did Not Go Live
                  </span>
                </div>
                {renderQuarterYearSelector()}
              </div>
            </div>

            {(() => {
              const maxSideVal = Math.max(
                ...yearlyData.flatMap((y) => [y.liveCount, y.notLiveCount]),
                1,
              );

              return (
                <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-6 overflow-x-auto">
                  <div className="min-w-[680px]">
                    <div className="grid grid-flow-col auto-cols-fr gap-4 items-end pt-8 px-3 border-b border-slate-200 dark:border-slate-800">
                      {yearlyData.map((yr) => {
                        const isSelectedYear = yr.year === activeQuarterYear;
                        const livePx =
                          yr.liveCount > 0
                            ? Math.max(
                                Math.round(
                                  (yr.liveCount / maxSideVal) * CHART_HEIGHT_PX,
                                ),
                                16,
                              )
                            : 0;
                        const notLivePx =
                          yr.notLiveCount > 0
                            ? Math.max(
                                Math.round(
                                  (yr.notLiveCount / maxSideVal) *
                                    CHART_HEIGHT_PX,
                                ),
                                16,
                              )
                            : 0;

                        return (
                          <div
                            key={yr.year}
                            onClick={() => setSelectedYearForQuarterCharts(yr.year)}
                            className={`flex flex-col items-center justify-end cursor-pointer rounded-t-md pt-2 px-1 transition-colors ${
                              isSelectedYear
                                ? "bg-slate-200/60 dark:bg-slate-800/50"
                                : "hover:bg-slate-100/80 dark:hover:bg-slate-900/50"
                            }`}
                          >
                            <div className="flex items-end gap-1.5">
                              {/* Bar 1: Went Live */}
                              <div
                                onClick={(e) => {
                                  if (yr.liveCount > 0) {
                                    e.stopPropagation();
                                    setSelectedYearForQuarterCharts(yr.year);
                                    setDrilldownModal({
                                      title: `FY ${yr.year} — Went Live`,
                                      subtitle: `${yr.liveCount} initiatives went Live`,
                                      tickets: yr.liveItems,
                                    });
                                  }
                                }}
                                className={`flex flex-col items-center ${
                                  yr.liveCount > 0 ? "cursor-pointer group" : ""
                                }`}
                              >
                                <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-1.5 tabular-nums">
                                  {yr.liveCount}
                                </span>
                                {livePx > 0 ? (
                                  <div
                                    style={{ height: `${livePx}px` }}
                                    className="w-8 sm:w-9 rounded-t bg-emerald-600 group-hover:bg-emerald-500 transition-colors"
                                  />
                                ) : (
                                  <div className="w-8 sm:w-9 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                                )}
                              </div>

                              {/* Bar 2: Did Not Go Live */}
                              <div
                                onClick={(e) => {
                                  if (yr.notLiveCount > 0) {
                                    e.stopPropagation();
                                    setSelectedYearForQuarterCharts(yr.year);
                                    setDrilldownModal({
                                      title: `FY ${yr.year} — Did Not Go Live`,
                                      subtitle: `${yr.notLiveCount} initiatives open / not live`,
                                      tickets: yr.notLiveItems,
                                    });
                                  }
                                }}
                                className={`flex flex-col items-center ${
                                  yr.notLiveCount > 0
                                    ? "cursor-pointer group"
                                    : ""
                                }`}
                              >
                                <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400 mb-1.5 tabular-nums">
                                  {yr.notLiveCount}
                                </span>
                                {notLivePx > 0 ? (
                                  <div
                                    style={{ height: `${notLivePx}px` }}
                                    className="w-8 sm:w-9 rounded-t bg-amber-500 group-hover:bg-amber-400 transition-colors"
                                  />
                                ) : (
                                  <div className="w-8 sm:w-9 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-flow-col auto-cols-fr gap-4 pt-3.5 px-3">
                      {yearlyData.map((yr) => {
                        const isSelectedYear = yr.year === activeQuarterYear;
                        return (
                          <div
                            key={yr.year}
                            onClick={() => setSelectedYearForQuarterCharts(yr.year)}
                            className="text-center cursor-pointer"
                          >
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-xs font-bold ${
                                isSelectedYear
                                  ? "bg-slate-900 dark:bg-indigo-600 text-white"
                                  : "text-slate-900 dark:text-white"
                              }`}
                            >
                              FY {yr.year}
                            </span>
                            <span className="block text-[10.5px] font-mono text-slate-500 mt-0.5">
                              {yr.liveRatePct}% went live
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* ==============================================================
            CHART 6: TOTAL ITEMS WENT LIVE VS NOT LIVE PER QUARTER
           ============================================================== */}
        {activeTab === "live-vs-not-quarterly" && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  FY {activeQuarterYear} Quarterly Conversion
                </span>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentTabMeta.subtitle}
                </h2>
              </div>

              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    Went Live
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                    Did Not Go Live
                  </span>
                </div>
                {renderQuarterYearSelector()}
              </div>
            </div>

            {(() => {
              const maxSideVal = Math.max(
                ...quarterlyData.flatMap((q) => [q.liveCount, q.notLiveCount]),
                1,
              );

              return (
                <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-6 overflow-x-auto">
                  <div className="min-w-[540px]">
                    <div className="grid grid-cols-5 gap-5 items-end pt-8 px-4 border-b border-slate-200 dark:border-slate-800">
                      {quarterlyData.map((q) => {
                        const livePx =
                          q.liveCount > 0
                            ? Math.max(
                                Math.round(
                                  (q.liveCount / maxSideVal) * CHART_HEIGHT_PX,
                                ),
                                16,
                              )
                            : 0;
                        const notLivePx =
                          q.notLiveCount > 0
                            ? Math.max(
                                Math.round(
                                  (q.notLiveCount / maxSideVal) *
                                    CHART_HEIGHT_PX,
                                ),
                                16,
                              )
                            : 0;

                        return (
                          <div
                            key={q.key}
                            className="flex flex-col items-center justify-end"
                          >
                            <div className="flex items-end gap-2">
                              {/* Bar 1: Went Live */}
                              <div
                                onClick={() =>
                                  q.liveCount > 0 &&
                                  setDrilldownModal({
                                    title: `FY ${activeQuarterYear} · ${q.meta.fullLabel} — Went Live`,
                                    subtitle: `${q.liveCount} initiatives went Live`,
                                    tickets: q.liveItems,
                                  })
                                }
                                className={`flex flex-col items-center ${
                                  q.liveCount > 0 ? "cursor-pointer group" : ""
                                }`}
                              >
                                <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-1.5 tabular-nums">
                                  {q.liveCount}
                                </span>
                                {livePx > 0 ? (
                                  <div
                                    style={{ height: `${livePx}px` }}
                                    className="w-10 sm:w-11 rounded-t bg-emerald-600 group-hover:bg-emerald-500 transition-colors"
                                  />
                                ) : (
                                  <div className="w-10 sm:w-11 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                                )}
                              </div>

                              {/* Bar 2: Did Not Go Live */}
                              <div
                                onClick={() =>
                                  q.notLiveCount > 0 &&
                                  setDrilldownModal({
                                    title: `FY ${activeQuarterYear} · ${q.meta.fullLabel} — Did Not Go Live`,
                                    subtitle: `${q.notLiveCount} initiatives open / not live`,
                                    tickets: q.notLiveItems,
                                  })
                                }
                                className={`flex flex-col items-center ${
                                  q.notLiveCount > 0
                                    ? "cursor-pointer group"
                                    : ""
                                }`}
                              >
                                <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400 mb-1.5 tabular-nums">
                                  {q.notLiveCount}
                                </span>
                                {notLivePx > 0 ? (
                                  <div
                                    style={{ height: `${notLivePx}px` }}
                                    className="w-10 sm:w-11 rounded-t bg-amber-500 group-hover:bg-amber-400 transition-colors"
                                  />
                                ) : (
                                  <div className="w-10 sm:w-11 h-1.5 rounded-t bg-slate-300 dark:bg-slate-700" />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-5 gap-5 pt-3.5 px-4">
                      {quarterlyData.map((q) => (
                        <div key={q.key} className="text-center">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            {q.meta.shortLabel}
                          </span>
                          <span className="text-[10.5px] font-mono text-slate-500">
                            {q.liveRatePct}% went live
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}
      </div>

      {/* ================================================================
          BAR DRILL-DOWN MODAL (CLICK ANY BAR TO INSPECT TICKETS)
         ================================================================ */}
      {drilldownModal && (
        <div
          onClick={() => setDrilldownModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-2xs cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-5 overflow-hidden cursor-default max-h-[82dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3 flex-shrink-0">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {drilldownModal.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {drilldownModal.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldownModal(null)}
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
              {drilldownModal.tickets.map((t) => {
                const pts = Number(t.kpiPoints) || 0;
                const cleanTitle = (t.title || "").replace(
                  /^\[URGENT\]\s*/i,
                  "",
                );
                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      setDrilldownModal(null);
                      onOpen(t);
                    }}
                    className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-400">
                          {t.ticketId}
                        </span>
                        <span className="text-[10.5px] font-medium text-slate-500">
                          {t.currentStage}
                        </span>
                        {t.goLiveDate && (
                          <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                            {formatDateShort(t.goLiveDate)}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 truncate">
                        {cleanTitle || "Untitled"}
                      </p>
                    </div>

                    <div className="text-right font-mono flex-shrink-0">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {formatBDT(pts * pointRate, true)}
                      </div>
                      <div className="text-[10.5px] text-indigo-600 dark:text-indigo-400">
                        {pts} pts
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}