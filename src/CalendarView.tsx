import { useState } from "react";
import { Ticket, STAGE_META } from "./types";

interface Props {
  tickets: Ticket[];
  onOpen: (ticket: Ticket) => void;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export default function CalendarView({ tickets, onOpen }: Props) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const liveTickets = tickets.filter((t) => t.goLiveDate);

  const dateMap = new Map<string, Ticket[]>();
  liveTickets.forEach((t) => {
    const key = t.goLiveDate;
    if (!dateMap.has(key)) dateMap.set(key, []);
    dateMap.get(key)!.push(t);
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setMonth(0); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  }

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const soon = liveTickets
    .filter((t) => {
      const d = parseLocalDate(t.goLiveDate);
      const diff = (d.getTime() - today.getTime()) / 86400000;
      return diff >= 0 && diff <= 90;
    })
    .sort((a, b) => a.goLiveDate.localeCompare(b.goLiveDate));

  return (
    <div className="flex-1 overflow-y-auto px-6 py-5 bg-slate-50 dark:bg-zinc-950">
      <div className="flex gap-6 flex-col xl:flex-row">
        {/* Calendar */}
        <div className="flex-1 min-w-0">
          {/* Month nav */}
          <div className="flex items-center justify-between mb-5">
            <button
              onClick={prevMonth}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              ←
            </button>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {MONTHS[month]} {year}
            </h2>
            <button
              onClick={nextMonth}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              →
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 mb-1.5">
            {DAYS.map((d) => (
              <div
                key={d}
                className="text-center text-[11px] font-bold text-slate-400 dark:text-zinc-400 uppercase tracking-wider py-1"
              >
                {d}
              </div>
            ))}
          </div>

          {/* Grid cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: totalCells }).map((_, idx) => {
              const dayNum = idx - firstDay + 1;
              const isValid = dayNum >= 1 && dayNum <= daysInMonth;
              if (!isValid) {
                return <div key={idx} className="h-20 rounded-xl" />;
              }

              const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
              const dayTickets = dateMap.get(dateKey) ?? [];
              const isToday = dateKey === todayStr;

              return (
                <div
                  key={idx}
                  className={`h-20 rounded-xl p-2 flex flex-col border transition-all ${
                    isToday
                      ? "border-violet-500 bg-violet-50 dark:border-violet-500/80 dark:bg-violet-950/40 shadow-xs"
                      : dayTickets.length > 0
                      ? "border-emerald-300 bg-emerald-50 dark:border-emerald-700/60 dark:bg-emerald-950/30"
                      : "border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 hover:bg-slate-50 dark:hover:bg-zinc-800/80 dark:hover:border-zinc-700 shadow-xs"
                  }`}
                >
                  <span
                    className={`text-xs font-bold mb-1 ${
                      isToday
                        ? "text-violet-600 dark:text-violet-400"
                        : dayTickets.length > 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-slate-600 dark:text-zinc-300"
                    }`}
                  >
                    {dayNum}
                  </span>

                  <div className="flex flex-col gap-1 overflow-hidden">
                    {dayTickets.slice(0, 2).map((t) => {
                      const meta = STAGE_META[t.currentStage];
                      return (
                        <button
                          key={t.id}
                          onClick={() => onOpen(t)}
                          className={`text-left text-xs font-bold font-mono px-1.5 py-0.5 rounded-md truncate ${meta.badgeBg} ${meta.badgeText} hover:opacity-85 transition-opacity`}
                          title={`${t.ticketId}: ${t.title}`}
                        >
                          {t.ticketId}
                        </button>
                      );
                    })}
                    {dayTickets.length > 2 && (
                      <span className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 px-1">
                        +{dayTickets.length - 2} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Empty state */}
          {liveTickets.length === 0 && (
            <div className="mt-10 text-center text-slate-400 dark:text-zinc-500 text-sm">
              No tickets have a go-live date yet. Add one via the ticket modal.
            </div>
          )}
        </div>

        {/* Sidebar: upcoming */}
        <div className="xl:w-72 flex-shrink-0">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
            Upcoming go-lives · next 90 days
          </h3>

          {soon.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-zinc-500">None scheduled in the next 90 days.</p>
          ) : (
            <div className="space-y-2">
              {soon.map((t) => {
                const meta = STAGE_META[t.currentStage];
                const d = parseLocalDate(t.goLiveDate);
                const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
                const label =
                  diff === 0
                    ? "Today"
                    : diff === 1
                    ? "Tomorrow"
                    : `In ${diff} days`;
                return (
                  <button
                    key={t.id}
                    onClick={() => onOpen(t)}
                    className="w-full text-left bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-xl p-3 shadow-xs dark:shadow-none transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-zinc-200 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                        {t.ticketId}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                          diff === 0
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300"
                            : diff <= 7
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 line-clamp-2 mb-1.5">
                      {t.title || <span className="italic text-slate-400 dark:text-zinc-500 font-normal">Untitled</span>}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${meta.badgeBg} ${meta.badgeText}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                        {t.currentStage}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-zinc-400 ml-auto font-medium">
                        {d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* All past go-lives */}
          {(() => {
            const past = liveTickets
              .filter((t) => parseLocalDate(t.goLiveDate) < today)
              .sort((a, b) => b.goLiveDate.localeCompare(a.goLiveDate));
            if (past.length === 0) return null;
            return (
              <div className="mt-6">
                <h3 className="text-xs font-semibold text-slate-400 dark:text-zinc-400 uppercase tracking-wider mb-3">
                  Already live · {past.length}
                </h3>
                <div className="space-y-1.5">
                  {past.slice(0, 5).map((t) => {
                    const meta = STAGE_META[t.currentStage];
                    return (
                      <button
                        key={t.id}
                        onClick={() => onOpen(t)}
                        className="w-full text-left flex items-center gap-2.5 px-3 py-2 bg-white dark:bg-zinc-900/60 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-xl transition-colors group"
                      >
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${meta.dotColor}`} />
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-zinc-200 flex-shrink-0 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                          {t.ticketId}
                        </span>
                        <span className="text-xs text-slate-600 dark:text-zinc-300 truncate">{t.title}</span>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 ml-auto flex-shrink-0 font-medium">
                          {t.goLiveDate.slice(0, 7)}
                        </span>
                      </button>
                    );
                  })}
                  {past.length > 5 && (
                    <p className="text-[11px] text-slate-400 dark:text-zinc-500 px-3">
                      +{past.length - 5} more already live
                    </p>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}