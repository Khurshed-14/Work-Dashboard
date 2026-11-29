import { useState, useMemo, useEffect } from "react";
import pptxgen from "pptxgenjs";
import { Ticket, STAGE_META, Stage } from "@/shared/types";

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

interface MonthColumn {
  label: string;
  startPct: number;
  endPct: number;
  widthPct: number;
  centerPct: number;
  isStartVisible: boolean;
  startLabel: string;
  midPct: number;
  midLabel: string;
  isMidVisible: boolean;
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function parseLocalDate(str: string): Date {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d || 1, 0, 0, 0, 0);
}

function formatDateShort(d: Date): string {
  const day = d.getDate();
  const mon = MONTH_NAMES[d.getMonth()];
  const yr = String(d.getFullYear()).slice(-2);
  return `${day} ${mon} '${yr}`;
}

function getToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

const STAGE_HEX_MAP: Record<Stage, { border: string; bg: string; text: string; label: string }> = {
  Concept: {
    border: "92400E",
    bg: "FEF3C7",
    text: "78350F",
    label: "Concept",
  },
  "BRD Drafting": {
    border: "3B82F6",
    bg: "DBEAFE",
    text: "1E40AF",
    label: "BRD Draft",
  },
  "BRD Approval": {
    border: "6366F1",
    bg: "E0E7FF",
    text: "3730A3",
    label: "BRD Approval",
  },
  "Commercial Approval": {
    border: "F59E0B",
    bg: "FEF3C7",
    text: "92400E",
    label: "Commercial",
  },
  "Release from KSL": {
    border: "C026D3",
    bg: "FAE8FF",
    text: "701A75",
    label: "KSL Release",
  },
  Staging: {
    border: "8B5CF6",
    bg: "EDE9FE",
    text: "5B21B6",
    label: "Staging",
  },
  "QA Start": {
    border: "06B6D4",
    bg: "CFFAFE",
    text: "155E75",
    label: "QA Start",
  },
  "QA Completion": {
    border: "0284C7",
    bg: "E0F2FE",
    text: "075985",
    label: "QA Done",
  },
  UAT: {
    border: "14B8A6",
    bg: "CCFBF1",
    text: "115E59",
    label: "UAT",
  },
  "Projected to Go Live": {
    border: "0891B2",
    bg: "CFFAFE",
    text: "164E63",
    label: "Projected Live",
  },
  Live: {
    border: "059669",
    bg: "D1FAE5",
    text: "065F46",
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
  "Projected to Go Live",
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

  const { minDate, maxDate, actualMinDate, actualMaxDate, totalDurationMs, monthColumns } = useMemo(() => {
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
      const fallbackStart = new Date(today.getFullYear(), today.getMonth() - 1, 1, 0, 0, 0, 0);
      const fallbackEnd = new Date(today.getFullYear(), today.getMonth() + 2, 0, 0, 0, 0, 0);
      const duration = fallbackEnd.getTime() - fallbackStart.getTime();

      return {
        minDate: fallbackStart,
        maxDate: fallbackEnd,
        actualMinDate: fallbackStart,
        actualMaxDate: fallbackEnd,
        totalDurationMs: duration,
        monthColumns: [],
      };
    }

    const minTs = Math.min(...allTimestamps);
    const maxTs = Math.max(...allTimestamps);
    const actualMin = new Date(minTs);
    const actualMax = new Date(maxTs);

    const monthStartOfEarliest = new Date(actualMin.getFullYear(), actualMin.getMonth(), 1, 0, 0, 0, 0).getTime();
    const rawSpan = Math.max(maxTs - monthStartOfEarliest, 86400000);
    const paddingMs = Math.max(86400000 * 3, Math.round(rawSpan * 0.04));

    const timelineMinTs = monthStartOfEarliest - paddingMs;
    const timelineMaxTs = maxTs + paddingMs;

    const timelineMin = new Date(timelineMinTs);
    const timelineMax = new Date(timelineMaxTs);
    const totalDuration = timelineMax.getTime() - timelineMin.getTime();

    const startMonth = new Date(timelineMin.getFullYear(), timelineMin.getMonth(), 1, 0, 0, 0, 0);
    const endMonth = new Date(timelineMax.getFullYear(), timelineMax.getMonth(), 1, 0, 0, 0, 0);

    // Calculate total months in timeline to pick a clean step size
    const totalMonths =
      (endMonth.getFullYear() - startMonth.getFullYear()) * 12 +
      (endMonth.getMonth() - startMonth.getMonth()) + 1;

    // Determine interval step so labels never collide
    const monthStep = totalMonths > 24 ? 4 : totalMonths > 14 ? 3 : totalMonths > 7 ? 2 : 1;
    // Only show mid-month (15th) markers on very short ranges (4 months or less)
    const showMidMarkers = totalMonths <= 4;

    const cols: MonthColumn[] = [];
    let cur = new Date(startMonth.getTime());
    let mIdx = 0;

    while (cur.getTime() <= endMonth.getTime()) {
      const y = cur.getFullYear();
      const m = cur.getMonth();

      const mStart = new Date(y, m, 1, 0, 0, 0, 0);
      const mEnd = new Date(y, m + 1, 0, 0, 0, 0, 0);
      const mMid = new Date(y, m, 15, 0, 0, 0, 0);

      const startPct = ((mStart.getTime() - timelineMin.getTime()) / totalDuration) * 100;
      const endPct = ((mEnd.getTime() - timelineMin.getTime()) / totalDuration) * 100;
      const widthPct = Math.max(0, Math.min(100, endPct) - Math.max(0, startPct));
      const centerPct = (Math.max(0, startPct) + Math.min(100, endPct)) / 2;

      const midPct = ((mMid.getTime() - timelineMin.getTime()) / totalDuration) * 100;

      // Only display the label on intervals determined by monthStep
      const isStartVisible = startPct >= 0 && startPct <= 100 && mIdx % monthStep === 0;
      const isMidVisible = showMidMarkers && midPct >= 0 && midPct <= 100;

      cols.push({
        label: `${MONTH_NAMES[m]} '${String(y).slice(-2)}`,
        startPct: Math.max(0, Math.min(100, startPct)),
        endPct: Math.max(0, Math.min(100, endPct)),
        widthPct,
        centerPct,
        isStartVisible,
        startLabel: `${MONTH_NAMES[m]} '${String(y).slice(-2)}`, // Clean Month Year tag (e.g., "Apr '25")
        midPct: Math.max(0, Math.min(100, midPct)),
        midLabel: `${MONTH_NAMES[m]} 15`,
        isMidVisible,
      });

      cur.setMonth(cur.getMonth() + 1);
      mIdx++;
    }

    return {
      minDate: timelineMin,
      maxDate: timelineMax,
      actualMinDate: actualMin,
      actualMaxDate: actualMax,
      totalDurationMs: totalDuration,
      monthColumns: cols,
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

  const presentStages = useMemo(() => {
    const stageSet = new Set<Stage>();
    ticketRows.forEach(({ segments }) => {
      segments.forEach((seg) => stageSet.add(seg.stage));
    });
    return ORDERED_STAGES.filter((s) => stageSet.has(s));
  }, [ticketRows]);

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

  async function handleExportEditablePPTX() {
    if (activeTickets.length === 0) return;
    setIsExporting(true);

    try {
      const isDark = document.documentElement.classList.contains("dark");
      const ppt = new pptxgen();

      ppt.defineLayout({ name: "STANDARD_16_9", width: 10.0, height: 5.625 });
      ppt.layout = "STANDARD_16_9";

      const slide = ppt.addSlide();
      const bgColor = isDark ? "09090B" : "FFFFFF";
      const cardBorderColor = isDark ? "27272A" : "E2E8F0";
      const textPrimary = isDark ? "FFFFFF" : "0F172A";
      const textSecondary = isDark ? "71717A" : "64748B";
      const gridLineColor = isDark ? "3F3F46" : "CBD5E1";
      const midLineColor = isDark ? "52525B" : "94A3B8";
      const rowTrackBg = isDark ? "121215" : "F8FAFC";

      slide.background = { color: bgColor };

      const cardX = 0.25;
      const cardY = 0.2;
      const cardW = 9.5;
      const cardH = 5.225;

      // 1. Outer Container Frame
      slide.addShape(ppt.ShapeType.roundRect, {
        x: cardX,
        y: cardY,
        w: cardW,
        h: cardH,
        rectRadius: 0.08,
        fill: { color: bgColor },
        line: { color: cardBorderColor, width: 1 },
      });

      // 2. Header Title & Date Range
      slide.addText(
        [
          {
            text: "Multi-Ticket Gantt Comparison\n",
            options: { fontSize: 11, bold: true, color: textPrimary, breakLine: true },
          },
          {
            text: `Timeline: ${formatDateShort(actualMinDate)} – ${formatDateShort(actualMaxDate)}`,
            options: { fontSize: 8, color: textSecondary },
          },
        ],
        {
          x: cardX + 0.2,
          y: cardY + 0.15,
          w: 5.5,
          h: 0.42,
          margin: 0,
        }
      );

      const leftColX = cardX + 0.2;
      const leftColW = 2.1;
      const timelineX = cardX + 2.4;
      const timelineW = cardW - 2.65;
      const scaleHeaderY = cardY + 0.58;
      const scaleHeaderH = 0.28;
      const rowsStartY = scaleHeaderY + scaleHeaderH + 0.06;

      const legendH = 0.28;
      const availableHeightForRows = cardH - (rowsStartY - cardY) - legendH - 0.15;
      const rowCount = Math.max(ticketRows.length, 1);
      const rowHeight = Math.min(0.52, availableHeightForRows / rowCount);
      const totalTimelineBottomY = rowsStartY + rowCount * rowHeight;

      // 3. Scale Header Text (Month, Day 01, Day 15 Labels)
      monthColumns.forEach((col) => {
        const startX = timelineX + (col.startPct / 100) * timelineW;
        const midX = timelineX + (col.midPct / 100) * timelineW;

        if (col.widthPct > 8) {
          slide.addText(col.label, {
            x: startX,
            y: scaleHeaderY,
            w: (col.widthPct / 100) * timelineW,
            h: scaleHeaderH * 0.55,
            fontSize: 7,
            fontFace: "Arial",
            bold: true,
            color: textSecondary,
            align: "center",
            valign: "middle",
            margin: 0,
            wrap: false,
          });
        }

        if (col.isStartVisible) {
          slide.addText(col.startLabel, {
            x: startX - 0.35,
            y: scaleHeaderY + scaleHeaderH * 0.52,
            w: 0.7,
            h: scaleHeaderH * 0.45,
            fontSize: 6,
            fontFace: "Arial",
            color: isDark ? "71717A" : "64748B",
            align: "center",
            valign: "middle",
            margin: 0,
            wrap: false,
          });
        }

        if (col.isMidVisible) {
          slide.addText(col.midLabel, {
            x: midX - 0.35,
            y: scaleHeaderY + scaleHeaderH * 0.52,
            w: 0.7,
            h: scaleHeaderH * 0.45,
            fontSize: 6,
            fontFace: "Arial",
            color: isDark ? "52525B" : "94A3B8",
            align: "center",
            valign: "middle",
            margin: 0,
            wrap: false,
          });
        }
      });

      // 4. Ticket Rows & Segment Boxes
      ticketRows.forEach(({ ticket, segments }, idx) => {
        const currentY = rowsStartY + idx * rowHeight;
        const barHeight = Math.min(0.24, rowHeight - 0.12);
        const barY = currentY + (rowHeight - barHeight) / 2;

        // Ticket ID and Title with tight spacing, aligned directly beneath the ID
        slide.addText(
          [
            {
              text: ticket.ticketId,
              options: {
                fontSize: 8.5,
                bold: true,
                color: "EA580C",
                breakLine: true,
                paraSpaceAfter: 1,
                paraSpaceBefore: 0,
                lineSpacingMultiple: 0.95,
              },
            },
            {
              text: ticket.title || "Untitled",
              options: {
                fontSize: 6.8,
                color: isDark ? "D4D4D8" : "334155",
                paraSpaceBefore: 0,
                paraSpaceAfter: 0,
                lineSpacingMultiple: 0.95,
              },
            },
          ],
          {
            x: leftColX,
            y: barY - 0.02,
            w: leftColW,
            h: barHeight + 0.16,
            valign: "top",
            margin: 0,
            wrap: true,
          }
        );

        // Track Background
        slide.addShape(ppt.ShapeType.roundRect, {
          x: timelineX,
          y: currentY + 0.03,
          w: timelineW,
          h: rowHeight - 0.06,
          rectRadius: 0.04,
          fill: { color: rowTrackBg },
          line: { color: cardBorderColor, width: 1 },
        });

        // Stage Segments with Adaptive Label Scaling
        segments.forEach((seg) => {
          const segX = timelineX + (seg.leftPct / 100) * timelineW;
          const segW = Math.max((seg.widthPct / 100) * timelineW, 0.18);
          const style = STAGE_HEX_MAP[seg.stage] || STAGE_HEX_MAP.Concept;

          slide.addShape(ppt.ShapeType.roundRect, {
            x: segX,
            y: barY,
            w: segW,
            h: barHeight,
            rectRadius: 0.04,
            fill: { color: style.bg },
            line: { color: style.border, width: 1.1 },
          });

          const adaptiveFontSize = Math.max(
            4.2,
            Math.min(6.5, segW < 0.35 ? 4.5 : segW < 0.6 ? 5.2 : 6.5)
          );

          slide.addText(seg.label, {
            x: segX + 0.01,
            y: barY,
            w: Math.max(segW - 0.02, 0.16),
            h: barHeight,
            fontSize: adaptiveFontSize,
            bold: true,
            color: style.text,
            align: "center",
            valign: "middle",
            margin: 0,
            wrap: false,
          });
        });
      });

      // 5. Date Lines and Today Marker Rendered on TOP (Front Layer)
      monthColumns.forEach((col) => {
        const startX = timelineX + (col.startPct / 100) * timelineW;
        const midX = timelineX + (col.midPct / 100) * timelineW;

        if (col.isStartVisible) {
          slide.addShape(ppt.ShapeType.line, {
            x: startX,
            y: rowsStartY,
            w: 0,
            h: totalTimelineBottomY - rowsStartY,
            line: { color: gridLineColor, width: 1.1 },
          });
        }

        if (col.isMidVisible) {
          slide.addShape(ppt.ShapeType.line, {
            x: midX,
            y: rowsStartY,
            w: 0,
            h: totalTimelineBottomY - rowsStartY,
            line: { color: midLineColor, width: 1.1, dashType: "dash" },
          });
        }
      });

      slide.addShape(ppt.ShapeType.line, {
        x: timelineX + timelineW,
        y: rowsStartY,
        w: 0,
        h: totalTimelineBottomY - rowsStartY,
        line: { color: gridLineColor, width: 1 },
      });

      if (isTodayVisible) {
        const todayX = timelineX + (todayPct / 100) * timelineW;

        slide.addShape(ppt.ShapeType.line, {
          x: todayX,
          y: scaleHeaderY + 0.05,
          w: 0,
          h: totalTimelineBottomY - (scaleHeaderY + 0.05),
          line: { color: "F43F5E", width: 1.75 },
        });

        slide.addShape(ppt.ShapeType.roundRect, {
          x: todayX - 0.22,
          y: scaleHeaderY - 0.04,
          w: 0.44,
          h: 0.15,
          rectRadius: 0.04,
          fill: { color: "F43F5E" },
          line: { color: "F43F5E", width: 1 },
        });

        slide.addText("TODAY", {
          x: todayX - 0.22,
          y: scaleHeaderY - 0.04,
          w: 0.44,
          h: 0.15,
          fontSize: 6,
          bold: true,
          color: "FFFFFF",
          align: "center",
          valign: "middle",
          margin: 0,
          wrap: false,
        });
      }

      // 6. Legend
      const legendY = totalTimelineBottomY + 0.12;
      let legendCurX = cardX + 0.2;

      slide.addText("Active Stages:", {
        x: legendCurX,
        y: legendY,
        w: 1.0,
        h: 0.2,
        fontSize: 7.5,
        bold: true,
        color: isDark ? "D4D4D8" : "334155",
        valign: "middle",
        margin: 0,
      });

      legendCurX += 1.05;

      presentStages.forEach((stageKey) => {
        const style = STAGE_HEX_MAP[stageKey];
        const displayLabel = stageKey === "Commercial Approval" ? "Commercial" : style.label;
        const itemWidth = 0.12 + 0.04 + displayLabel.length * 0.05 + 0.16;

        slide.addShape(ppt.ShapeType.roundRect, {
          x: legendCurX,
          y: legendY + 0.03,
          w: 0.12,
          h: 0.12,
          rectRadius: 0.03,
          fill: { color: style.bg },
          line: { color: style.border, width: 1 },
        });

        slide.addText(displayLabel, {
          x: legendCurX + 0.16,
          y: legendY,
          w: itemWidth - 0.16,
          h: 0.2,
          fontSize: 6.8,
          color: isDark ? "A1A1AA" : "475569",
          valign: "middle",
          margin: 0,
          wrap: false,
        });

        legendCurX += itemWidth;
      });

      const fileName = `multi-gantt-editable-${new Date().toISOString().slice(0, 10)}.pptx`;
      await ppt.writeFile({ fileName });
    } catch (err) {
      console.error("Failed to export editable Gantt chart PPTX:", err);
      alert("Could not export editable Gantt chart PowerPoint. Please try again.");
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
                  onClick={handleExportEditablePPTX}
                  disabled={isExporting}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 font-semibold text-xs transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                  title="Download Editable PowerPoint (.pptx)"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                  <span>{isExporting ? "Generating PPT…" : "Download Editable PPT"}</span>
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
          <div className="min-w-[1020px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-2xl p-5 shadow-sm relative">
            <div className="mb-4 pb-2 border-b border-slate-100 dark:border-white/6 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Multi-Ticket Gantt Comparison
                </h3>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  Timeline: {formatDateShort(actualMinDate)} – {formatDateShort(actualMaxDate)}
                </span>
              </div>
            </div>

            {/* Date Scale Header */}
            <div className="flex items-center px-2 mb-2 border-b border-slate-100 dark:border-white/6 pb-1">
              <div className="w-64 sm:w-80 flex-shrink-0 pr-4" />
              <div className="relative flex-1 mr-4 h-10">
                {monthColumns.map((col, idx) => (
                  <div key={idx}>
                    {col.widthPct > 8 && (
                      <div
                        className="absolute top-0 text-[11px] font-mono font-bold text-slate-600 dark:text-zinc-300 uppercase tracking-wide text-center truncate px-1"
                        style={{ left: `${col.startPct}%`, width: `${col.widthPct}%` }}
                        title={col.label}
                      >
                        {col.label}
                      </div>
                    )}

                    {col.isStartVisible && (
                      <div
                        className="absolute bottom-0 -translate-x-1/2 text-[9.5px] font-mono font-medium text-slate-600 dark:text-zinc-300 tracking-tight whitespace-nowrap bg-slate-100/90 dark:bg-zinc-800/90 border border-slate-200/80 dark:border-white/10 px-1.5 py-0.5 rounded shadow-2xs z-10"
                        style={{ left: `${col.startPct}%` }}
                        title={col.startLabel}
                      >
                        {col.startLabel}
                      </div>
                    )}

                    {col.isMidVisible && (
                      <div
                        className="absolute bottom-0 -translate-x-1/2 text-[9.5px] font-mono font-medium text-slate-600 dark:text-zinc-300 tracking-tight whitespace-nowrap bg-slate-100/90 dark:bg-zinc-800/90 border border-slate-200/80 dark:border-white/10 px-1.5 py-0.5 rounded shadow-2xs z-10"
                        style={{ left: `${col.midPct}%` }}
                        title={col.midLabel}
                      >
                        {col.midLabel}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Ticket Rows and Guidelines */}
            <div className="relative space-y-3.5 py-2">
              <div className="absolute inset-y-0 left-0 right-0 px-2 pointer-events-none flex z-10">
                <div className="w-64 sm:w-80 flex-shrink-0 pr-4" />
                <div className="relative flex-1 mr-4">
                  {monthColumns.map((col, idx) => (
                    <div key={idx}>
                      {col.isStartVisible && (
                        <div
                          className="absolute top-0 bottom-0 w-px bg-slate-300/90 dark:bg-zinc-700/90"
                          style={{ left: `${col.startPct}%` }}
                        />
                      )}

                      {col.isMidVisible && (
                        <div
                          className="absolute top-0 bottom-0 w-px border-l border-dashed border-slate-400 dark:border-zinc-600"
                          style={{ left: `${col.midPct}%` }}
                        />
                      )}
                    </div>
                  ))}

                  {isTodayVisible && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-rose-500 shadow-sm"
                      style={{ left: `${todayPct}%` }}
                      title={`Today: ${formatDateShort(today)}`}
                    >
                      <div className="absolute -top-3.5 -translate-x-1/2 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded shadow-xs">
                        Today
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {ticketRows.map(({ ticket, segments }) => {
                return (
                  <div
                    key={ticket.id}
                    className="relative flex items-center group rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800/40 px-2 py-1.5 transition-colors min-h-[3.75rem]"
                  >
                    <div
                      onClick={() => onOpenTicket(ticket)}
                      className="w-64 sm:w-80 flex-shrink-0 pr-4 z-20 cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-0.5">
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
                      <p className="text-xs text-slate-700 dark:text-zinc-300 font-medium leading-snug break-words whitespace-normal mt-0">
                        {ticket.title}
                      </p>
                    </div>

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
                              className={`absolute top-1 bottom-1 rounded-lg border-2 ${seg.borderClass} ${seg.bgClass} flex items-center justify-center px-1 transition-all hover:brightness-110 hover:z-30 cursor-pointer shadow-xs select-none`}
                              style={{
                                left: `${seg.leftPct}%`,
                                width: `${seg.widthPct}%`,
                              }}
                              title={`${ticket.ticketId} — ${seg.stage} (${seg.startDateStr} → ${seg.endDateStr}) : ${seg.durationDays}d`}
                              onClick={() => onOpenTicket(ticket)}
                            >
                              <span
                                className={`text-[10px] font-bold font-mono truncate px-0.5 ${seg.textClass} drop-shadow-xs`}
                              >
                                {seg.label}
                              </span>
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
                Workflow Stages ({presentStages.length})
              </span>

              <div className="flex items-center gap-3.5 text-[11px] flex-wrap">
                {presentStages.length === 0 ? (
                  <span className="italic text-slate-400">No active stages</span>
                ) : (
                  presentStages.map((stageKey) => {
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
                  })
                )}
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