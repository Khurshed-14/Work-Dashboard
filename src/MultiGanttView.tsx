import { useState, useMemo, useEffect, useRef } from "react";
import { Ticket, STAGE_META, Stage } from "./types";

interface Props {
  tickets: Ticket[];
  onOpenTicket: (ticket: Ticket) => void;
  onOpenSoloGantt: (ticket: Ticket) => void;
}

interface MilestonePoint {
  stage: Stage;
  label: string;
  dateStr: string;
  date: Date;
  borderClass: string;
  bgClass: string;
  textClass: string;
}

interface PhaseSegment {
  stage: Stage;
  label: string;
  startDate: Date;
  endDate: Date;
  startDateStr: string;
  endDateStr: string;
  durationDays: number;
  leftPct: number;
  widthPct: number;
  borderClass: string;
  bgClass: string;
  textClass: string;
  isOngoing?: boolean;
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function parseLocalDate(str: string): Date {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}

function formatDateShort(d: Date): string {
  const day = d.getDate();
  const mon = MONTH_NAMES[d.getMonth()];
  const yr = String(d.getFullYear()).slice(-2);
  return `${day} ${mon} '${yr}`;
}

function getToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// Exact colors matching STAGE_META in types.ts
const STAGE_STYLE_MAP: Record<Stage, { border: string; bg: string; text: string; label: string }> = {
  Concept: {
    border: "#92400e", // amber-800
    bg: "#fef3c7",     // amber-100
    text: "#78350f",    // amber-900
    label: "Concept",
  },
  "BRD Drafting": {
    border: "#3b82f6", // blue-500
    bg: "#dbeafe",     // blue-100
    text: "#1e40af",    // blue-800
    label: "BRD Draft",
  },
  "BRD Approval": {
    border: "#6366f1", // indigo-500
    bg: "#e0e7ff",     // indigo-100
    text: "#3730a3",    // indigo-800
    label: "BRD Approval",
  },
  "Commercial Approval": {
    border: "#f59e0b", // amber-500
    bg: "#fef3c7",     // amber-100
    text: "#92400e",    // amber-800
    label: "Commercial",
  },
  "Release from KSL": {
    border: "#c026d3", // fuchsia-600
    bg: "#fae8ff",     // fuchsia-100
    text: "#701a75",    // fuchsia-900
    label: "KSL Release",
  },
  Staging: {
    border: "#8b5cf6", // violet-500
    bg: "#ede9fe",     // violet-100
    text: "#5b21b6",    // violet-800
    label: "Staging",
  },
  "QA Start": {
    border: "#06b6d4", // cyan-500
    bg: "#cffafe",     // cyan-100
    text: "#155e75",    // cyan-800
    label: "QA Start",
  },
  "QA Completion": {
    border: "#0284c7", // sky-500
    bg: "#e0f2fe",     // sky-100
    text: "#075985",    // sky-800
    label: "QA Done",
  },
  UAT: {
    border: "#14b8a6", // teal-500
    bg: "#ccfbf1",     // teal-100
    text: "#115e59",    // teal-800
    label: "UAT",
  },
  "Projected to Go Live": {
    border: "#0891b2", // cyan-600
    bg: "#cffafe",     // cyan-100
    text: "#164e63",
    label: "Projected Live",
  },
  Live: {
    border: "#059669", // emerald-600
    bg: "#d1fae5",     // emerald-100
    text: "#065f46",    // emerald-800
    label: "Live",
  },
};

const ORDERED_STAGES: Stage[] = [
  "Concept",
  "BRD Drafting",
  "BRD Approval",
  "Commercial Approval",
  "Release from KSL",
  "Staging",
  "QA Start",
  "QA Completion",
  "UAT",
  "Live",
];

export default function MultiGanttView({
  tickets,
  onOpenTicket,
  onOpenSoloGantt,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    return tickets
      .filter((t) => t.conceptNoteDate || t.brdCreationDate || t.kslReleaseDate || t.goLiveDate)
      .slice(0, 6)
      .map((t) => t.id);
  });

  const [showSelectModal, setShowSelectModal] = useState(false);
  const [modalSearch, setModalSearch] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const ganttContainerRef = useRef<HTMLDivElement>(null);
  const today = getToday();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && showSelectModal) {
        setShowSelectModal(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSelectModal]);

  function getTicketMilestonePoints(t: Ticket): MilestonePoint[] {
    const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

    const chain: { stage: Stage; label: string; dateStr?: string }[] = [
      { stage: "Concept", label: "Concept", dateStr: t.conceptNoteDate },
      { stage: "BRD Drafting", label: "BRD Draft", dateStr: t.brdCreationDate },
      { stage: "BRD Approval", label: "BRD Approval", dateStr: t.brdApprovalDate },
      { stage: "Commercial Approval", label: "Commercial", dateStr: lastComm?.date },
      { stage: "Release from KSL", label: "KSL Release", dateStr: t.kslReleaseDate },
      { stage: "Staging", label: "Staging", dateStr: t.stagingDate },
      { stage: "QA Start", label: "QA Start", dateStr: t.qaStartDate },
      { stage: "QA Completion", label: "QA Done", dateStr: t.qaDate },
      { stage: "UAT", label: "UAT", dateStr: t.uatDate },
      { stage: "Live", label: "Go-Live", dateStr: t.goLiveDate },
    ];

    return chain
      .filter((p) => Boolean(p.dateStr && p.dateStr.trim()))
      .map((p) => {
        const meta = STAGE_META[p.stage];
        const borderClass = meta.dotColor.replace("bg-", "border-");
        return {
          stage: p.stage,
          label: p.label,
          dateStr: p.dateStr!,
          date: parseLocalDate(p.dateStr!),
          borderClass,
          bgClass: meta.badgeBg,
          textClass: meta.badgeText,
        };
      });
  }

  const activeTickets = useMemo(() => {
    return tickets.filter((t) => selectedIds.includes(t.id));
  }, [tickets, selectedIds]);

  const { minDate, maxDate, totalDurationMs, scaleTicks } = useMemo(() => {
    const allTimestamps: number[] = [];

    activeTickets.forEach((t) => {
      const pts = getTicketMilestonePoints(t);
      pts.forEach((p) => allTimestamps.push(p.date.getTime()));

      const isCompleted = t.currentStage === "Live";
      if (!isCompleted && pts.length > 0) {
        allTimestamps.push(today.getTime());
      }
    });

    if (allTimestamps.length === 0) {
      const fallbackStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const fallbackEnd = new Date(today.getFullYear(), today.getMonth() + 2, 1);
      return {
        minDate: fallbackStart,
        maxDate: fallbackEnd,
        totalDurationMs: fallbackEnd.getTime() - fallbackStart.getTime(),
        scaleTicks: [],
      };
    }

    const minTs = Math.min(...allTimestamps);
    const maxTs = Math.max(...allTimestamps);

    const rawSpan = Math.max(maxTs - minTs, 86400000 * 14);
    const buffer = rawSpan * 0.04;
    const boundedStart = new Date(minTs - buffer);
    const boundedEnd = new Date(maxTs + buffer);
    const totalDuration = boundedEnd.getTime() - boundedStart.getTime();

    const ticks: { label: string; pct: number }[] = [];
    const cur = new Date(boundedStart.getFullYear(), boundedStart.getMonth(), 1);

    while (cur <= boundedEnd) {
      const curTs = cur.getTime();
      if (curTs >= boundedStart.getTime() && curTs <= boundedEnd.getTime()) {
        const pct = ((curTs - boundedStart.getTime()) / totalDuration) * 100;
        ticks.push({
          label: `${MONTH_NAMES[cur.getMonth()]} '${String(cur.getFullYear()).slice(-2)}`,
          pct,
        });
      }
      cur.setMonth(cur.getMonth() + 1);
    }

    return {
      minDate: boundedStart,
      maxDate: boundedEnd,
      totalDurationMs: totalDuration,
      scaleTicks: ticks,
    };
  }, [activeTickets, today]);

  function getPct(d: Date): number {
    const val = ((d.getTime() - minDate.getTime()) / totalDurationMs) * 100;
    return Math.max(0, Math.min(100, val));
  }

  const todayPct = getPct(today);
  const isTodayVisible = today.getTime() >= minDate.getTime() && today.getTime() <= maxDate.getTime();

  const ticketRows = useMemo(() => {
    return activeTickets.map((t) => {
      const points = getTicketMilestonePoints(t);
      const segments: PhaseSegment[] = [];

      for (let i = 0; i < points.length; i++) {
        const cur = points[i];
        const next = points[i + 1];

        let startDate = cur.date;
        let endDate: Date;
        let isOngoing = false;

        if (next) {
          endDate = next.date;
        } else {
          const isLive = t.currentStage === "Live";
          if (!isLive && cur.date.getTime() < today.getTime()) {
            endDate = today;
            isOngoing = true;
          } else {
            endDate = new Date(cur.date.getTime() + 86400000 * 2);
          }
        }

        const leftPct = getPct(startDate);
        const rightPct = getPct(endDate);
        const widthPct = Math.max(rightPct - leftPct, 1.8);
        const durationDays = Math.max(
          1,
          Math.round((endDate.getTime() - startDate.getTime()) / 86400000)
        );

        segments.push({
          stage: cur.stage,
          label: cur.label,
          startDate,
          endDate,
          startDateStr: cur.dateStr,
          endDateStr: next ? next.dateStr : formatDateShort(endDate),
          durationDays,
          leftPct,
          widthPct,
          borderClass: cur.borderClass,
          bgClass: cur.bgClass,
          textClass: cur.textClass,
          isOngoing,
        });
      }

      return {
        ticket: t,
        segments,
      };
    });
  }, [activeTickets, minDate, totalDurationMs, today]);

  const filteredModalTickets = useMemo(() => {
    const q = modalSearch.toLowerCase().trim();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.ticketId.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q))
    );
  }, [tickets, modalSearch]);

  // Canvas helper for text wrapping
  function wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] {
    const words = text.split(" ");
    const lines: string[] = [];
    let currentLine = words[0] || "";

    for (let i = 1; i < words.length; i++) {
      const word = words[i];
      const width = ctx.measureText(currentLine + " " + word).width;
      if (width < maxWidth) {
        currentLine += " " + word;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
    return lines;
  }

  // Exact Clean 2D Canvas Export with Full Wrapped Titles and Matching Styles
  function handleDownloadGantt() {
    if (activeTickets.length === 0) return;
    setIsExporting(true);

    try {
      const isDark = document.documentElement.classList.contains("dark");
      const dpr = 2; // Retina scale
      const width = 1600;
      const leftColWidth = 320; // Expanded to accommodate full wrapped titles
      const timelineWidth = width - leftColWidth - 48;
      const headerHeight = 76;
      const legendHeight = 90;

      // 1. Pre-calculate wrapped lines and row heights
      const tempCanvas = document.createElement("canvas");
      const tempCtx = tempCanvas.getContext("2d");
      if (!tempCtx) return;

      tempCtx.font = "500 11px Inter, sans-serif";
      const titleLinesMap: string[][] = [];
      const rowHeights: number[] = [];

      ticketRows.forEach(({ ticket }) => {
        const lines = wrapCanvasText(tempCtx, ticket.title || "Untitled", leftColWidth - 40);
        titleLinesMap.push(lines);
        const calculatedHeight = Math.max(54, 28 + lines.length * 15);
        rowHeights.push(calculatedHeight);
      });

      const totalRowsHeight = rowHeights.reduce((acc, h) => acc + h, 0);
      const height = headerHeight + totalRowsHeight + legendHeight;

      const canvas = document.createElement("canvas");
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.scale(dpr, dpr);

      // Card Background
      ctx.fillStyle = isDark ? "#09090b" : "#ffffff";
      ctx.fillRect(0, 0, width, height);

      // Card Outer border
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.08)" : "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.strokeRect(10, 10, width - 20, height - 20);

      // Main Header Texts
      ctx.fillStyle = isDark ? "#ffffff" : "#0f172a";
      ctx.font = "bold 15px Inter, sans-serif";
      ctx.fillText("Multi-Ticket Gantt Comparison", 24, 36);

      ctx.fillStyle = isDark ? "#a1a1aa" : "#64748b";
      ctx.font = "11px Inter, sans-serif";
      ctx.fillText(`Timeline: ${formatDateShort(minDate)} – ${formatDateShort(maxDate)}`, 24, 54);

      // Scale Ticks & Vertical Lines
      scaleTicks.forEach((tick) => {
        const x = leftColWidth + (tick.pct / 100) * timelineWidth;

        ctx.strokeStyle = isDark ? "rgba(255,255,255,0.06)" : "#f1f5f9";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, headerHeight);
        ctx.lineTo(x, height - legendHeight);
        ctx.stroke();

        ctx.fillStyle = isDark ? "#71717a" : "#94a3b8";
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.fillText(tick.label, x, headerHeight - 10);
      });

      // Today Indicator Line
      if (isTodayVisible) {
        const todayX = leftColWidth + (todayPct / 100) * timelineWidth;
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(todayX, headerHeight - 14);
        ctx.lineTo(todayX, height - legendHeight);
        ctx.stroke();

        ctx.fillStyle = "#f43f5e";
        ctx.font = "bold 9px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("TODAY", todayX, headerHeight - 16);
      }

      // Render Each Row with Wrapped Title and Stage Blocks
      let currentY = headerHeight;

      ticketRows.forEach(({ ticket, segments }, rowIdx) => {
        const rHeight = rowHeights[rowIdx];
        const lines = titleLinesMap[rowIdx];

        // Row background track
        ctx.fillStyle = isDark ? "rgba(255,255,255,0.02)" : "#f8fafc";
        ctx.beginPath();
        ctx.roundRect(leftColWidth, currentY + 6, timelineWidth, rHeight - 12, 6);
        ctx.fill();

        // Ticket ID
        ctx.textAlign = "left";
        ctx.fillStyle = "#ea580c";
        ctx.font = "bold 12px monospace";
        ctx.fillText(ticket.ticketId, 24, currentY + 20);

        // Full Wrapped Title
        ctx.fillStyle = isDark ? "#d4d4d8" : "#334155";
        ctx.font = "500 11px Inter, sans-serif";
        lines.forEach((lineText, lineIdx) => {
          ctx.fillText(lineText, 24, currentY + 36 + lineIdx * 15);
        });

        // Stage Blocks (Exact matching pill borders, colors and labels)
        segments.forEach((seg) => {
          const segX = leftColWidth + (seg.leftPct / 100) * timelineWidth;
          const segW = Math.max((seg.widthPct / 100) * timelineWidth, 12);
          const style = STAGE_STYLE_MAP[seg.stage] || STAGE_STYLE_MAP.Concept;
          const barHeight = Math.min(36, rHeight - 14);
          const barY = currentY + (rHeight - barHeight) / 2;

          // Fill
          ctx.fillStyle = style.bg;
          ctx.beginPath();
          ctx.roundRect(segX, barY, segW, barHeight, 6);
          ctx.fill();

          // Border
          ctx.strokeStyle = style.border;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Centered text label inside the block
          if (segW >= 34) {
            ctx.fillStyle = style.text;
            ctx.font = "bold 9.5px monospace";
            ctx.textAlign = "center";
            const textY = barY + barHeight / 2 + 3.5;
            ctx.fillText(seg.label, segX + segW / 2, textY, segW - 4);
          }
        });

        currentY += rHeight;
      });

      // Bottom Legend with clean Auto-Wrapping
      const legendStartY = height - legendHeight + 24;
      ctx.textAlign = "left";
      ctx.font = "bold 10px Inter, sans-serif";

      let curX = 24;
      let curY = legendStartY;
      const maxX = width - 40;
      const boxSize = 12;

      ORDERED_STAGES.forEach((stageKey) => {
        const style = STAGE_STYLE_MAP[stageKey];
        const label = style.label;
        const textWidth = ctx.measureText(label).width;
        const itemWidth = boxSize + 6 + textWidth + 24;

        if (curX + itemWidth > maxX) {
          curX = 24;
          curY += 22;
        }

        ctx.fillStyle = style.bg;
        ctx.beginPath();
        ctx.roundRect(curX, curY - 9, boxSize, boxSize, 3);
        ctx.fill();

        ctx.strokeStyle = style.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = isDark ? "#d4d4d8" : "#334155";
        ctx.fillText(label, curX + boxSize + 6, curY);

        curX += itemWidth;
      });

      // Export file
      const pngUrl = canvas.toDataURL("image/png");
      const downloadLink = document.createElement("a");
      downloadLink.download = `multi-gantt-${new Date().toISOString().slice(0, 10)}.png`;
      downloadLink.href = pngUrl;
      downloadLink.click();
    } catch (err) {
      console.error("Failed to export Gantt chart image:", err);
      alert("Could not export Gantt chart image. Please try again.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-zinc-950">
      {/* Top Action Header */}
      <div className="flex-shrink-0 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-900 px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-600 animate-pulse" />
              <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                Multi-Ticket Gantt Comparison
              </h1>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                {selectedIds.length} tickets compared
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Compare multiple ticket delivery schedules in single synchronized rows.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setModalSearch("");
                setShowSelectModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs transition-colors shadow-sm shadow-orange-600/30 cursor-pointer"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 6h16M7 12h10m-8 6h6" />
              </svg>
              <span>Select Tickets ({selectedIds.length})</span>
            </button>

            {selectedIds.length > 0 && (
              <>
                <button
                  onClick={handleDownloadGantt}
                  disabled={isExporting}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 font-semibold text-xs transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                  title="Download Gantt as PNG Image"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>{isExporting ? "Exporting…" : "Download PNG"}</span>
                </button>

                <button
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-medium px-2.5 py-1.5 rounded-xl text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Canvas Viewport */}
      {selectedIds.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 dark:text-zinc-500 text-sm">
          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 flex items-center justify-center text-xl mb-3 shadow-xs">
            ▤
          </div>
          <p className="font-semibold text-slate-700 dark:text-zinc-300 mb-1">
            No tickets selected
          </p>
          <p className="text-xs max-w-sm mb-4">
            Click the button below to pick the tickets you wish to compare across the timeline.
          </p>
          <button
            onClick={() => setShowSelectModal(true)}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-semibold text-white transition-colors shadow-sm shadow-orange-600/30 cursor-pointer"
          >
            Select Tickets
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 sm:p-6">
          <div
            ref={ganttContainerRef}
            className="min-w-[1020px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-2xl p-5 shadow-sm relative"
          >
            {/* Header info */}
            <div className="mb-4 pb-2 border-b border-slate-100 dark:border-white/6 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Multi-Ticket Gantt Comparison
                </h3>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  Timeline: {formatDateShort(minDate)} – {formatDateShort(maxDate)}
                </span>
              </div>
            </div>

            {/* Date Scale Header */}
            <div className="relative h-7 pl-64 sm:pl-80 pr-4 mb-2 border-b border-slate-100 dark:border-white/6 pb-1">
              <div className="relative w-full h-full">
                {scaleTicks.map((tick, idx) => (
                  <div
                    key={idx}
                    className={`absolute text-[11px] font-mono font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wide whitespace-nowrap ${
                      tick.pct === 0 ? "left-0" : "-translate-x-1/2"
                    }`}
                    style={{ left: `${tick.pct}%` }}
                  >
                    {tick.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Ticket Rows */}
            <div className="relative space-y-3.5 py-2">
              {/* Vertical Month Guidelines */}
              <div className="absolute inset-y-0 left-64 sm:left-80 right-4 pointer-events-none">
                {scaleTicks.map((tick, idx) => (
                  <div
                    key={idx}
                    className="absolute top-0 bottom-0 w-px bg-slate-200/80 dark:bg-zinc-800"
                    style={{ left: `${tick.pct}%` }}
                  />
                ))}

                {/* Today Line */}
                {isTodayVisible && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-20 shadow-sm"
                    style={{ left: `${todayPct}%` }}
                    title={`Today: ${formatDateShort(today)}`}
                  >
                    <div className="absolute -top-3.5 -translate-x-1/2 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded shadow-xs">
                      Today
                    </div>
                  </div>
                )}
              </div>

              {ticketRows.map(({ ticket, segments }) => {
                return (
                  <div
                    key={ticket.id}
                    className="relative flex items-center group rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800/40 p-2 transition-colors min-h-[3.75rem]"
                  >
                    {/* Left Sticky Ticket Identifier with Full Wrapped Title */}
                    <div
                      onClick={() => onOpenTicket(ticket)}
                      className="w-64 sm:w-80 flex-shrink-0 pr-4 z-10 cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-xs sm:text-sm font-bold text-orange-600 dark:text-orange-400 group-hover:underline">
                          {ticket.ticketId}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenSoloGantt(ticket);
                          }}
                          className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 cursor-pointer"
                          title="Open Solo Gantt"
                        >
                          Gantt
                        </button>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-zinc-300 font-medium leading-snug break-words whitespace-normal">
                        {ticket.title}
                      </p>
                    </div>

                    {/* Single-Row Segmented Status Block with Text & Stage Badge Color */}
                    <div className="relative flex-1 h-9 mr-4 bg-slate-100/60 dark:bg-zinc-950/60 rounded-xl overflow-hidden border border-slate-200/50 dark:border-white/5">
                      {segments.length === 0 ? (
                        <div className="h-full flex items-center px-3 text-[11px] text-slate-400 italic">
                          No dates scheduled
                        </div>
                      ) : (
                        segments.map((seg, idx) => {
                          return (
                            <div
                              key={idx}
                              className={`absolute top-1 bottom-1 rounded-lg border-2 ${seg.borderClass} ${seg.bgClass} flex items-center justify-center px-1.5 transition-all hover:brightness-110 hover:z-20 cursor-pointer shadow-xs select-none`}
                              style={{
                                left: `${seg.leftPct}%`,
                                width: `${seg.widthPct}%`,
                              }}
                              title={`${ticket.ticketId} — ${seg.stage} (${seg.startDateStr} → ${seg.endDateStr}) : ${seg.durationDays}d`}
                              onClick={() => onOpenTicket(ticket)}
                            >
                              {seg.widthPct >= 3.5 && (
                                <span
                                  className={`text-[10px] font-bold font-mono truncate px-1 ${seg.textClass} drop-shadow-xs`}
                                >
                                  {seg.label}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Legend */}
            <div className="mt-6 pt-3 border-t border-slate-100 dark:border-white/8 flex items-center justify-between flex-wrap gap-3 text-xs text-slate-500 dark:text-zinc-400">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Workflow Stages
              </span>

              <div className="flex items-center gap-3.5 text-[11px] flex-wrap">
                {ORDERED_STAGES.map((stageKey) => {
                  const meta = STAGE_META[stageKey];
                  const borderClass = meta.dotColor.replace("bg-", "border-");
                  return (
                    <div key={stageKey} className="flex items-center gap-1.5">
                      <span className={`w-3 h-3 rounded border-2 ${borderClass} ${meta.badgeBg}`} />
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        {stageKey === "Commercial Approval" ? "Commercial" : stageKey}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Selection Modal */}
      {showSelectModal && (
        <div
          onClick={() => setShowSelectModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 overflow-hidden cursor-default max-h-[88dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/8 mb-3 flex-shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Select Tickets for Multi-Gantt
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Pick the tickets to include on the synchronized comparative timeline.
                </p>
              </div>
              <button
                onClick={() => setShowSelectModal(false)}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 mb-3 flex-shrink-0">
              <input
                type="text"
                autoFocus
                placeholder="Search ticket ID or title…"
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
                className="w-full sm:flex-1 bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500"
              />
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedIds(tickets.map((t) => t.id))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 border border-slate-200 dark:border-white/8 rounded-xl bg-slate-50/50 dark:bg-zinc-900/50">
              {filteredModalTickets.length === 0 ? (
                <div className="p-6 text-center text-slate-400 dark:text-zinc-500 text-xs">
                  No tickets match search.
                </div>
              ) : (
                filteredModalTickets.map((t) => {
                  const isChecked = selectedIds.includes(t.id);
                  const meta = STAGE_META[t.currentStage];

                  return (
                    <label
                      key={t.id}
                      className={`flex items-center gap-3 p-3 hover:bg-slate-100/70 dark:hover:bg-zinc-800/60 cursor-pointer transition-colors ${
                        isChecked ? "bg-orange-50/40 dark:bg-orange-950/20" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds((prev) => [...prev, t.id]);
                          } else {
                            setSelectedIds((prev) => prev.filter((id) => id !== t.id));
                          }
                        }}
                        className="accent-orange-600 rounded w-4 h-4 cursor-pointer"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-mono text-xs font-bold text-slate-800 dark:text-zinc-200">
                            {t.ticketId}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] ${meta.badgeBg} ${meta.badgeText}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                            {t.currentStage}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 truncate">
                          {t.title}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/8 mt-3 flex-shrink-0">
              <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
                {selectedIds.length} ticket{selectedIds.length !== 1 ? "s" : ""} selected
              </span>
              <button
                type="button"
                onClick={() => setShowSelectModal(false)}
                className="px-4 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-semibold text-white transition-colors shadow-sm shadow-orange-600/30 cursor-pointer"
              >
                Apply & View Gantt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}