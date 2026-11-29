import { Ticket, STAGE_META } from "./types";

interface Props {
  ticket: Ticket;
}

interface Milestone {
  label: string;
  date: string;
  color: string;
  dotColor: string;
  barGradient: string;
  barBorder: string;
  badgeText: string;
  isOngoing?: boolean;
}

const MONTHS_3 = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDate(str: string): Date {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}

function formatDate3(d: Date): string {
  const day = d.getDate();
  const month = MONTHS_3[d.getMonth()];
  const year2 = String(d.getFullYear()).slice(-2);
  return `${day}-${month}-${year2}`;
}

export default function TicketGantt({ ticket }: Props) {
  const lastComm =
    ticket.commercialApprovalLog[ticket.commercialApprovalLog.length - 1];
  const todayStr = getTodayString();
  const todayDate = parseLocalDate(todayStr);

  const allPhases: Milestone[] = [
    {
      label: "Concept Note",
      date:
        ticket.conceptNoteDate && ticket.conceptNoteDate !== "N/A"
          ? ticket.conceptNoteDate
          : ticket.createdAt || "",
      color: "text-amber-800 dark:text-amber-300",
      dotColor: "bg-amber-700 dark:bg-amber-500",
      barGradient:
        "bg-gradient-to-r from-amber-500/20 via-amber-500/30 to-amber-600/35 dark:from-amber-500/25 dark:to-amber-500/40",
      barBorder: "border-amber-500/45 dark:border-amber-400/40",
      badgeText: "text-amber-950 dark:text-amber-100",
    },
    {
      label: "BRD Draft",
      date: ticket.brdCreationDate,
      color: "text-blue-700 dark:text-blue-300",
      dotColor: "bg-blue-600 dark:bg-blue-500",
      barGradient:
        "bg-gradient-to-r from-blue-500/20 via-blue-500/30 to-blue-600/35 dark:from-blue-500/25 dark:to-blue-500/40",
      barBorder: "border-blue-500/45 dark:border-blue-400/40",
      badgeText: "text-blue-950 dark:text-blue-100",
    },
    {
      label: "BRD Approval",
      date: ticket.brdApprovalDate,
      color: "text-indigo-700 dark:text-indigo-300",
      dotColor: "bg-indigo-600 dark:bg-indigo-500",
      barGradient:
        "bg-gradient-to-r from-indigo-500/20 via-indigo-500/30 to-indigo-600/35 dark:from-indigo-500/25 dark:to-indigo-500/40",
      barBorder: "border-indigo-500/45 dark:border-indigo-400/40",
      badgeText: "text-indigo-950 dark:text-indigo-100",
    },
    {
      label: "Commercial",
      date: lastComm?.date ?? "",
      color: "text-orange-700 dark:text-orange-300",
      dotColor: "bg-orange-500",
      barGradient:
        "bg-gradient-to-r from-orange-500/20 via-orange-500/30 to-orange-600/35 dark:from-orange-500/25 dark:to-orange-500/40",
      barBorder: "border-orange-500/45 dark:border-orange-400/40",
      badgeText: "text-orange-950 dark:text-orange-100",
    },
    {
      label: "KSL Release",
      date: ticket.kslReleaseDate ?? "",
      color: "text-fuchsia-700 dark:text-fuchsia-300",
      dotColor: "bg-fuchsia-600 dark:bg-fuchsia-500",
      barGradient:
        "bg-gradient-to-r from-fuchsia-500/20 via-fuchsia-500/30 to-fuchsia-600/35 dark:from-fuchsia-500/25 dark:to-fuchsia-500/40",
      barBorder: "border-fuchsia-500/45 dark:border-fuchsia-400/40",
      badgeText: "text-fuchsia-950 dark:text-fuchsia-100",
    },
    {
      label: "Staging",
      date: ticket.stagingDate,
      color: "text-violet-700 dark:text-violet-300",
      dotColor: "bg-violet-600 dark:bg-violet-500",
      barGradient:
        "bg-gradient-to-r from-violet-500/20 via-violet-500/30 to-violet-600/35 dark:from-violet-500/25 dark:to-violet-500/40",
      barBorder: "border-violet-500/45 dark:border-violet-400/40",
      badgeText: "text-violet-950 dark:text-violet-100",
    },
    {
      label: "QA Start",
      date: ticket.qaStartDate ?? "",
      color: "text-cyan-700 dark:text-cyan-300",
      dotColor: "bg-cyan-600 dark:bg-cyan-500",
      barGradient:
        "bg-gradient-to-r from-cyan-500/20 via-cyan-500/30 to-cyan-600/35 dark:from-cyan-500/25 dark:to-cyan-500/40",
      barBorder: "border-cyan-500/45 dark:border-cyan-400/40",
      badgeText: "text-cyan-950 dark:text-cyan-100",
    },
    {
      label: "QA Done",
      date: ticket.qaDate,
      color: "text-sky-700 dark:text-sky-300",
      dotColor: "bg-sky-600 dark:bg-sky-500",
      barGradient:
        "bg-gradient-to-r from-sky-500/20 via-sky-500/30 to-sky-600/35 dark:from-sky-500/25 dark:to-sky-500/40",
      barBorder: "border-sky-500/45 dark:border-sky-400/40",
      badgeText: "text-sky-950 dark:text-sky-100",
    },
    {
      label: "UAT",
      date: ticket.uatDate,
      color: "text-teal-700 dark:text-teal-300",
      dotColor: "bg-teal-600 dark:bg-teal-500",
      barGradient:
        "bg-gradient-to-r from-teal-500/20 via-teal-500/30 to-teal-600/35 dark:from-teal-500/25 dark:to-teal-500/40",
      barBorder: "border-teal-500/45 dark:border-teal-400/40",
      badgeText: "text-teal-950 dark:text-teal-100",
    },
    {
      label: "Go-Live",
      date: ticket.goLiveDate,
      color: "text-emerald-700 dark:text-emerald-300",
      dotColor: "bg-emerald-600 dark:bg-emerald-500",
      barGradient:
        "bg-gradient-to-r from-emerald-500/20 via-emerald-500/30 to-emerald-600/35 dark:from-emerald-500/25 dark:to-emerald-500/40",
      barBorder: "border-emerald-500/45 dark:border-emerald-400/40",
      badgeText: "text-emerald-950 dark:text-emerald-100",
    },
  ];

  const recordedMilestones = allPhases.filter(
    (m) => !!m.date && m.date !== "N/A",
  );

  if (recordedMilestones.length === 0) {
    return (
      <div className="px-3 pb-3 pt-1">
        <p className="text-xs text-slate-400 dark:text-zinc-600 italic text-center py-6">
          No milestone dates to display yet.
        </p>
      </div>
    );
  }

  const isCompleted =
    ticket.currentStage === "Live" &&
    Boolean(ticket.goLiveDate && ticket.goLiveDate <= todayStr);

  const lastRecorded = recordedMilestones[recordedMilestones.length - 1];
  const lastDate = parseLocalDate(lastRecorded.date);

  const shouldExtendToToday =
    !isCompleted && lastDate.getTime() < todayDate.getTime();

  const parsedDates = recordedMilestones.map((m) => parseLocalDate(m.date));
  if (shouldExtendToToday) {
    parsedDates.push(todayDate);
  }

  const timelineStartTs = Math.min(...parsedDates.map((d) => d.getTime()));
  const timelineEndTs = Math.max(...parsedDates.map((d) => d.getTime()));
  const totalTimelineDuration = timelineEndTs - timelineStartTs || 1;

  function getProgressPct(d: Date): number {
    const ts = d.getTime();
    return Math.min(
      100,
      Math.max(0, ((ts - timelineStartTs) / totalTimelineDuration) * 100),
    );
  }

  const startDate = new Date(timelineStartTs);
  const endDate = new Date(timelineEndTs);

  const rawMonths: { label: string; pct: number }[] = [];
  const cur = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  const endMonthBound = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

  while (cur <= endMonthBound) {
    const monthStartTs = cur.getTime();
    const isStartMonth =
      cur.getMonth() === startDate.getMonth() &&
      cur.getFullYear() === startDate.getFullYear();

    const nextMonthTs = new Date(
      cur.getFullYear(),
      cur.getMonth() + 1,
      1,
    ).getTime();
    const daysLeftInStartMonth =
      (nextMonthTs - timelineStartTs) / (1000 * 60 * 60 * 24);

    let pct: number;
    let skipThis = false;

    if (isStartMonth) {
      if (daysLeftInStartMonth < 14) {
        skipThis = true;
      }
      pct = 0;
    } else {
      pct = ((monthStartTs - timelineStartTs) / totalTimelineDuration) * 100;
    }

    if (!skipThis && pct >= 0 && pct <= 100) {
      rawMonths.push({
        label: MONTHS_3[cur.getMonth()],
        pct: Math.min(100, Math.max(0, pct)),
      });
    }

    cur.setMonth(cur.getMonth() + 1);
  }

  const months = rawMonths.filter((m, idx) => {
    if (idx === 0) return true;
    return m.pct - rawMonths[idx - 1].pct >= 6;
  });

  const todayPct = getProgressPct(todayDate);
  const isTodayInTimeline =
    todayDate.getTime() >= timelineStartTs &&
    todayDate.getTime() <= timelineEndTs;
  const totalDays = Math.max(
    1,
    Math.round((timelineEndTs - timelineStartTs) / (1000 * 60 * 60 * 24)),
  );

  const activeElapsedDays = shouldExtendToToday
    ? Math.max(
        1,
        Math.round(
          (todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24),
        ),
      )
    : 0;

  const stageMeta = STAGE_META[ticket.currentStage];

  return (
    <div className="select-none flex flex-col w-full space-y-2.5">
      {/* Compact Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-stretch">
        <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/8 flex flex-col justify-center">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 block">
            Current Stage
          </span>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${stageMeta.dotColor}`}
            />
            <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
              {ticket.currentStage}
            </span>
          </div>
        </div>

        <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/8 flex flex-col justify-center">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 block">
            Active Phase Age
          </span>
          <span className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 block tabular-nums leading-tight">
            {isCompleted
              ? "Delivered"
              : shouldExtendToToday
                ? `${activeElapsedDays} ${activeElapsedDays === 1 ? "day" : "days"}`
                : "Scheduled"}
          </span>
        </div>

        <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/8 flex flex-col justify-center">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 block">
            Action Owner
          </span>
          <span className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 block leading-tight break-words">
            {ticket.responsibleParty && ticket.responsibleParty !== "Unassigned"
              ? ticket.responsibleParty
              : "Unassigned"}
            {ticket.functionalOwner ? ` · ${ticket.functionalOwner}` : ""}
          </span>
        </div>

        <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/8 flex flex-col justify-center">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 block">
            Milestones Logged
          </span>
          <span className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 block tabular-nums leading-tight">
            {recordedMilestones.length} of {allPhases.length} phases
          </span>
        </div>
      </div>

      {/* Compact Header & Legend */}
      <div className="flex items-center justify-between flex-wrap gap-2 px-0.5">
        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight">
          Project Timeline
        </h2>
        <div className="flex items-center gap-3.5 text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-2 rounded-full bg-indigo-500/30 border border-indigo-500/60" />
            <span>Completed Phase</span>
          </div>
          {shouldExtendToToday && (
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              <span>In Progress</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-slate-200 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700" />
            <span>Upcoming</span>
          </div>
          {isTodayInTimeline && (
            <div className="flex items-center gap-1.5">
              <div className="w-0.5 h-3 bg-violet-500" />
              <span>Today</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Gantt Canvas */}
      <div className="rounded-xl border border-slate-200 dark:border-white/8 bg-slate-50/50 dark:bg-zinc-950/40 px-3 py-2.5 w-full">
        {/* Month Header Grid (aligned identically with the track area below) */}
        <div className="relative h-5 pl-[210px] pr-4 mb-1.5 border-b border-slate-200/70 dark:border-white/8">
          <div className="relative w-full h-full">
            {months.map((m, idx) => (
              <div
                key={idx}
                className={`absolute top-0.5 text-[10.5px] font-mono font-bold text-slate-600 dark:text-zinc-300 uppercase tracking-wide whitespace-nowrap ${
                  m.pct === 0 ? "left-0 translate-x-0" : "-translate-x-1/2"
                }`}
                style={{ left: `${m.pct}%` }}
              >
                {m.label}
              </div>
            ))}

            {/* TODAY Pill anchored cleanly in the header axis */}
            {isTodayInTimeline && (
              <div
                className="absolute -top-0.5 -translate-x-1/2 z-30 pointer-events-none"
                style={{ left: `${todayPct}%` }}
                title={`Today (${formatDate3(todayDate)})`}
              >
                <span className="inline-block px-1.5 py-0.5 rounded bg-violet-600 text-white text-[8.5px] font-bold uppercase tracking-wider leading-none shadow-xs">
                  Today
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Timeline Track Rows */}
        <div className="relative space-y-0.5 pt-0.5">
          {/* Vertical Guidelines (z-10 so bar text at z-20 sits cleanly above the line) */}
          <div className="absolute inset-y-0 left-[210px] right-4 pointer-events-none z-10">
            {months.map((m, idx) => (
              <div
                key={idx}
                className="absolute top-0 bottom-0 w-px bg-slate-200/90 dark:bg-zinc-800"
                style={{ left: `${m.pct}%` }}
              />
            ))}
            {isTodayInTimeline && (
              <div
                className="absolute -top-1.5 bottom-0 w-[1.5px] bg-violet-500/75 dark:bg-violet-400/75"
                style={{ left: `${todayPct}%` }}
              />
            )}
          </div>

          {allPhases.map((m, i) => {
            const hasDate = Boolean(m.date && m.date !== "N/A");

            if (!hasDate) {
              return (
                <div
                  key={i}
                  className="relative flex items-center rounded-md px-1.5 py-0.5 opacity-60"
                >
                  <div className="w-[198px] flex-shrink-0 flex items-center justify-between pr-3 z-20">
                    <div className="flex items-center gap-1.5 min-w-0 pr-1.5">
                      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-slate-300 dark:bg-zinc-700" />
                      <span className="text-[11.5px] font-medium text-slate-400 dark:text-zinc-500 whitespace-nowrap">
                        {m.label}
                      </span>
                    </div>
                    <span className="text-[9.5px] font-mono text-slate-400 dark:text-zinc-600">
                      Pending
                    </span>
                  </div>

                  <div className="relative flex-1 mr-4 h-5 flex items-center">
                    <div className="w-full border-t border-dashed border-slate-200 dark:border-zinc-800" />
                  </div>
                </div>
              );
            }

            const curDate = parseLocalDate(m.date);
            const recordedIdx = recordedMilestones.findIndex(
              (r) => r.label === m.label && r.date === m.date,
            );
            const nextMilestone =
              recordedIdx >= 0 ? recordedMilestones[recordedIdx + 1] : undefined;
            const isLastRecorded =
              recordedIdx === recordedMilestones.length - 1;

            let nextDate: Date | null = nextMilestone
              ? parseLocalDate(nextMilestone.date)
              : null;
            let isCurrentStageOngoing = false;

            if (isLastRecorded && shouldExtendToToday) {
              nextDate = todayDate;
              isCurrentStageOngoing = true;
            }

            const leftPct = getProgressPct(curDate);
            const nextPct = nextDate ? getProgressPct(nextDate) : leftPct;
            const widthPct = Math.max(nextPct - leftPct, 1.5);
            const phaseDays = nextDate
              ? Math.max(
                  1,
                  Math.round(
                    (nextDate.getTime() - curDate.getTime()) /
                      (1000 * 60 * 60 * 24),
                  ),
                )
              : 0;

            const hasRangeBar = Boolean(
              nextDate && nextDate.getTime() > curDate.getTime(),
            );
            const isFinalGoLiveNode =
              m.label === "Go-Live" && !hasRangeBar && isCompleted;

            return (
              <div
                key={i}
                className={`relative flex items-center group rounded-md px-1.5 py-0.5 transition-colors ${
                  isCurrentStageOngoing
                    ? "bg-amber-50/60 dark:bg-amber-950/20"
                    : "hover:bg-white/95 dark:hover:bg-zinc-900/75"
                }`}
              >
                {/* Milestone Label & Date */}
                <div className="w-[198px] flex-shrink-0 flex items-center justify-between pr-3 z-20">
                  <div className="flex items-center gap-1.5 min-w-0 pr-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${m.dotColor}`}
                    />
                    <span
                      className={`text-[11.5px] whitespace-nowrap ${
                        isCurrentStageOngoing
                          ? "font-bold text-slate-900 dark:text-white"
                          : "font-semibold text-slate-700 dark:text-zinc-200 group-hover:text-slate-900 dark:group-hover:text-white"
                      }`}
                    >
                      {m.label}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono whitespace-nowrap tabular-nums ${m.color} font-semibold flex-shrink-0`}
                  >
                    {formatDate3(curDate)}
                  </span>
                </div>

                {/* Monthly Bar Track */}
                <div className="relative flex-1 mr-4 h-6 flex items-center">
                  {/* Subtle baseline track */}
                  <div className="absolute inset-x-0 h-[3px] bg-slate-200/70 dark:bg-zinc-800/90 rounded-full" />

                  {/* Range / Phase Pill Bar */}
                  {hasRangeBar && (
                    <div
                      className={`absolute h-5 rounded-full border backdrop-blur-2xs transition-all duration-200 flex items-center justify-center px-2 shadow-2xs group-hover:shadow-sm ${
                        isCurrentStageOngoing
                          ? "bg-gradient-to-r from-sky-500/20 via-amber-400/25 to-amber-500/35 border-dashed border-amber-500/70"
                          : `${m.barGradient} ${m.barBorder} group-hover:brightness-[0.97] dark:group-hover:brightness-110`
                      }`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={
                        isCurrentStageOngoing
                          ? `${m.label} (in progress) → Today: ${phaseDays} days elapsed`
                          : `${m.label} → ${nextMilestone?.label}: ${phaseDays} days`
                      }
                    >
                      {/* Integrated Start Node inside the pill */}
                      <span
                        className={`relative z-20 w-1.5 h-1.5 rounded-full ${m.dotColor} ring-2 ring-white/90 dark:ring-zinc-900 flex-shrink-0 mr-auto`}
                      />

                      {/* Clean Integrated Duration Label (z-20 with pill background so Today line never cuts through text) */}
                      {widthPct >= 5 && (
                        <span
                          className={`relative z-20 mx-auto px-1.5 py-0.2 rounded-full bg-white/85 dark:bg-zinc-900/85 text-[10px] font-mono font-bold tracking-tight whitespace-nowrap select-none ${
                            isCurrentStageOngoing
                              ? "text-amber-950 dark:text-amber-200"
                              : m.badgeText
                          }`}
                        >
                          {phaseDays}d
                          {isCurrentStageOngoing ? " · active" : ""}
                        </span>
                      )}

                      {/* Integrated End Handoff Anchor */}
                      {isCurrentStageOngoing ? (
                        <span className="relative z-20 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-zinc-900 animate-pulse flex-shrink-0 ml-auto" />
                      ) : (
                        <span
                          className={`relative z-20 w-1.5 h-1.5 rounded-full ${m.dotColor} opacity-60 flex-shrink-0 ml-auto`}
                        />
                      )}
                    </div>
                  )}

                  {/* Standalone Point Milestone */}
                  {!hasRangeBar && (
                    <div
                      className="absolute -translate-x-1/2 z-20 flex items-center"
                      style={{ left: `${leftPct}%` }}
                    >
                      {isFinalGoLiveNode ? (
                        <div
                          className="inline-flex items-center gap-1 px-2 py-0.2 rounded-full bg-emerald-500/15 dark:bg-emerald-500/25 border border-emerald-500/50 text-emerald-800 dark:text-emerald-200 text-[9.5px] font-bold shadow-2xs -translate-x-1/3"
                          title={`Go-Live: ${formatDate3(curDate)}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>Live</span>
                        </div>
                      ) : (
                        <div
                          className={`w-3 h-3 rounded-full border-2 border-white dark:border-zinc-950 ${m.dotColor} shadow-xs group-hover:scale-125 transition-transform cursor-pointer`}
                          title={`${m.label}: ${formatDate3(curDate)}`}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Summary */}
      {(recordedMilestones.length >= 2 || shouldExtendToToday) && (
        <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500 dark:text-zinc-400 px-0.5">
          <span className="font-medium">Total Timeline Span</span>
          <span className="font-bold text-slate-800 dark:text-zinc-200 font-mono tabular-nums bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md border border-slate-200/70 dark:border-white/10">
            {totalDays} days ({formatDate3(new Date(timelineStartTs))} –{" "}
            {formatDate3(new Date(timelineEndTs))})
          </span>
        </div>
      )}
    </div>
  );
} 