import { Ticket } from "./types";

interface Props {
  ticket: Ticket;
}

interface Milestone {
  label: string;
  date: string;
  color: string;
  barColor: string;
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
  const lastComm = ticket.commercialApprovalLog[ticket.commercialApprovalLog.length - 1];
  const todayStr = getTodayString();
  const todayDate = parseLocalDate(todayStr);

  const rawMilestones: Milestone[] = [
    { label: "Concept Note", date: ticket.conceptNoteDate, color: "text-amber-900 dark:text-amber-300", barColor: "bg-amber-800 dark:bg-amber-700" },
    { label: "BRD Draft", date: ticket.brdCreationDate, color: "text-blue-600 dark:text-blue-400", barColor: "bg-blue-500" },
    { label: "BRD Approval", date: ticket.brdApprovalDate, color: "text-indigo-600 dark:text-indigo-400", barColor: "bg-indigo-500" },
    { label: "Commercial", date: lastComm?.date ?? "", color: "text-amber-600 dark:text-amber-400", barColor: "bg-amber-500" },
    { label: "KSL Release", date: ticket.kslReleaseDate ?? "", color: "text-fuchsia-600 dark:text-fuchsia-400", barColor: "bg-fuchsia-500" },
    { label: "Staging", date: ticket.stagingDate, color: "text-violet-600 dark:text-violet-400", barColor: "bg-violet-500" },
    { label: "QA", date: ticket.qaDate, color: "text-sky-600 dark:text-sky-400", barColor: "bg-sky-500" },
    { label: "UAT", date: ticket.uatDate, color: "text-teal-600 dark:text-teal-400", barColor: "bg-teal-500" },
    { label: "Go-Live", date: ticket.goLiveDate, color: "text-emerald-600 dark:text-emerald-400", barColor: "bg-emerald-500" },
  ].filter((m) => !!m.date);

  if (rawMilestones.length === 0) {
    return (
      <div className="px-3 pb-3 pt-1">
        <p className="text-xs text-slate-400 dark:text-zinc-600 italic text-center py-6">
          No milestone dates to display yet.
        </p>
      </div>
    );
  }

  // Check if ticket is not yet live/completed
  const isCompleted = ticket.currentStage === "Live" && ticket.goLiveDate && ticket.goLiveDate <= todayStr;
  const milestones: Milestone[] = [...rawMilestones];

  // If ongoing and the latest recorded milestone date is in the past, extend it to Today
  const lastRecorded = rawMilestones[rawMilestones.length - 1];
  const lastDate = parseLocalDate(lastRecorded.date);

  const shouldExtendToToday = !isCompleted && lastDate.getTime() < todayDate.getTime();

  const parsedDates = milestones.map((m) => parseLocalDate(m.date));
  if (shouldExtendToToday) {
    parsedDates.push(todayDate);
  }

  const timelineStartTs = Math.min(...parsedDates.map((d) => d.getTime()));
  const timelineEndTs = Math.max(...parsedDates.map((d) => d.getTime()));
  const totalTimelineDuration = timelineEndTs - timelineStartTs || 1;

  function getProgressPct(d: Date): number {
    const ts = d.getTime();
    return Math.min(100, Math.max(0, ((ts - timelineStartTs) / totalTimelineDuration) * 100));
  }

  const startDate = new Date(timelineStartTs);
  const endDate = new Date(timelineEndTs);

  const rawMonths: { label: string; pct: number }[] = [];
  let cur = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  const endMonthBound = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

  while (cur <= endMonthBound) {
    const monthStartTs = cur.getTime();
    const isStartMonth = cur.getMonth() === startDate.getMonth() && cur.getFullYear() === startDate.getFullYear();

    const nextMonthTs = new Date(cur.getFullYear(), cur.getMonth() + 1, 1).getTime();
    const daysLeftInStartMonth = (nextMonthTs - timelineStartTs) / (1000 * 60 * 60 * 24);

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
  const isTodayInTimeline = todayDate.getTime() >= timelineStartTs && todayDate.getTime() <= timelineEndTs;
  const totalDays = Math.max(1, Math.round((timelineEndTs - timelineStartTs) / (1000 * 60 * 60 * 24)));

  return (
    <div className="select-none flex flex-col w-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 px-1">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">Project Timeline</h2>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-zinc-400 font-medium">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-violet-500/30 border border-violet-500" />
            <span>Milestone / Phase</span>
          </div>
          {shouldExtendToToday && (
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              <span>In Progress (Extended to Today)</span>
            </div>
          )}
          {isTodayInTimeline && (
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-0.5 bg-violet-500" />
              <span>Today</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Gantt Canvas */}
      <div className="rounded-xl border border-slate-200 dark:border-white/8 bg-slate-50/50 dark:bg-zinc-950/40 p-3.5 sm:p-4 w-full">
        {/* Month Header Grid */}
        <div className="relative h-6 pl-56 pr-3 mb-2">
          <div className="relative w-full h-full">
            {months.map((m, idx) => (
              <div
                key={idx}
                className={`absolute text-[11px] font-mono font-bold text-slate-600 dark:text-zinc-300 uppercase tracking-wide whitespace-nowrap ${
                  m.pct === 0 ? "left-0 translate-x-0" : "-translate-x-1/2"
                }`}
                style={{ left: `${m.pct}%` }}
              >
                {m.label}
              </div>
            ))}
          </div>
        </div>

        {/* Timeline Track Rows */}
        <div className="relative space-y-2 py-1">
          {/* Vertical Guidelines */}
          <div className="absolute inset-y-0 left-56 right-3 pointer-events-none">
            {months.map((m, idx) => (
              <div
                key={idx}
                className="absolute top-0 bottom-0 w-px bg-slate-300/80 dark:bg-zinc-700/80"
                style={{ left: `${m.pct}%` }}
              />
            ))}
            {isTodayInTimeline && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-violet-500 z-20 shadow-xs"
                style={{ left: `${todayPct}%` }}
                title="Today"
              />
            )}
          </div>

          {milestones.map((m, i) => {
            const curDate = parseLocalDate(m.date);
            const nextMilestone = milestones[i + 1];
            const isLast = i === milestones.length - 1;

            let nextDate: Date | null = nextMilestone ? parseLocalDate(nextMilestone.date) : null;
            let isCurrentStageOngoing = false;

            // If this is the last milestone and the ticket is incomplete, extend it to today
            if (isLast && shouldExtendToToday) {
              nextDate = todayDate;
              isCurrentStageOngoing = true;
            }

            const leftPct = getProgressPct(curDate);
            const nextPct = nextDate ? getProgressPct(nextDate) : leftPct;
            const widthPct = Math.max(nextPct - leftPct, 1.5);
            const phaseDays = nextDate ? Math.max(1, Math.round((nextDate.getTime() - curDate.getTime()) / (1000 * 60 * 60 * 24))) : 0;

            return (
              <div
                key={i}
                className="relative flex items-center group rounded-lg hover:bg-white/80 dark:hover:bg-zinc-900/60 px-1.5 py-1.5 transition-colors"
              >
                {/* Milestone Label & Date */}
                <div className="w-54 flex-shrink-0 flex items-center justify-between pr-3 z-10">
                  <div className="flex items-center gap-1.5 min-w-0 pr-1.5">
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${m.barColor}`} />
                    <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200 group-hover:text-slate-900 dark:group-hover:text-white whitespace-nowrap">
                      {m.label}
                    </span>
                  </div>
                  <span className={`text-[10.5px] font-mono whitespace-nowrap tabular-nums ${m.color} font-semibold flex-shrink-0`}>
                    {formatDate3(curDate)}
                  </span>
                </div>

                {/* Monthly Bar Track */}
                <div className="relative flex-1 mr-3 h-6 flex items-center">
                  <div className="absolute inset-x-0 h-1 bg-slate-200 dark:bg-zinc-800 rounded-full" />

                  {/* Range / Phase Bar */}
                  {nextDate && nextDate.getTime() > curDate.getTime() && (
                    <div
                      className={`absolute h-5 rounded-md transition-all flex items-center justify-center overflow-hidden px-1 ${
                        isCurrentStageOngoing
                          ? "bg-gradient-to-r from-sky-500/30 to-amber-500/40 border border-dashed border-amber-400/60"
                          : `${m.barColor} opacity-35 dark:opacity-40 group-hover:opacity-60`
                      }`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={
                        isCurrentStageOngoing
                          ? `${m.label} (in progress) → Today: ${phaseDays} days elapsed`
                          : `${m.label} → ${nextMilestone?.label}: ${phaseDays} days`
                      }
                    >
                      {widthPct >= 3.5 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-white bg-black border border-white/30 px-1.5 py-0.5 rounded shadow-lg shadow-black/60 leading-none tracking-tight whitespace-nowrap select-none">
                          <span>{phaseDays}d</span>
                          {isCurrentStageOngoing && (
                            <span className="text-amber-300 font-semibold">(active)</span>
                          )}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Start Point Dot */}
                  <div
                    className="absolute -translate-x-1/2 z-10"
                    style={{ left: `${leftPct}%` }}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full border-2 border-white dark:border-zinc-950 ${m.barColor} shadow-xs group-hover:scale-125 transition-transform cursor-pointer`}
                      title={`${m.label}: ${formatDate3(curDate)}`}
                    />
                  </div>

                  {/* Ongoing Today Marker Dot */}
                  {isCurrentStageOngoing && (
                    <div
                      className="absolute -translate-x-1/2 z-20"
                      style={{ left: `${todayPct}%` }}
                    >
                      <div
                        className="w-3.5 h-3.5 rounded-full border-2 border-white dark:border-zinc-950 bg-amber-500 shadow-sm animate-pulse cursor-pointer"
                        title={`Today (${formatDate3(todayDate)}) - In progress`}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Summary */}
      {(milestones.length >= 2 || shouldExtendToToday) && (
        <div className="mt-3 pt-2 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 px-1">
          <span className="font-medium">Total Timeline Span</span>
          <span className="font-bold text-slate-800 dark:text-zinc-200 font-mono tabular-nums bg-slate-100 dark:bg-zinc-800 px-2.5 py-1 rounded-md">
            {totalDays} days ({formatDate3(new Date(timelineStartTs))} – {formatDate3(new Date(timelineEndTs))})
          </span>
        </div>
      )}
    </div>
  );
}