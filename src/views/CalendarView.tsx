import { useState, useEffect, type CSSProperties } from "react";
import { Ticket, STAGE_META } from "@/types/types";
import { formatDateShort } from "@/features/tickets/utils/utils";
import { useScrollRevealGroup } from "@/hooks/useScrollRevealGroup";

interface Props {
  tickets: Ticket[];
  onOpen: (ticket: Ticket) => void;
  onOpenGantt?: (ticket: Ticket) => void;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}

export default function CalendarView({ tickets, onOpen, onOpenGantt }: Props) {
  const revealRef = useScrollRevealGroup<HTMLDivElement>();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [highlightDate, setHighlightDate] = useState<string | null>(null);
  const [selectedDateTickets, setSelectedDateTickets] = useState<{
    dateStr: string;
    tickets: Ticket[];
  } | null>(null);
  const [expandedPastLive, setExpandedPastLive] = useState(false);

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

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && selectedDateTickets) {
        setSelectedDateTickets(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedDateTickets]);

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  }

  function nextMonth() {
    if (month === 11) { setMonth(0); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  }

  function jumpToTicketDate(dateStr: string) {
    if (!dateStr) return;
    const targetDate = parseLocalDate(dateStr);
    setYear(targetDate.getFullYear());
    setMonth(targetDate.getMonth());
    setHighlightDate(dateStr);

    setTimeout(() => {
      setHighlightDate((cur) => (cur === dateStr ? null : cur));
    }, 3000);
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
    <div ref={revealRef} className="flex-1 min-h-0 overflow-y-auto px-6 py-5 bg-slate-50 dark:bg-zinc-950">
      <div className="flex gap-6 flex-col xl:flex-row">
        {/* Calendar */}
        <div className="flex-1 min-w-0">
          {/* Month nav */}
          <div className="flex items-center justify-between mb-5">
            <button
              onClick={prevMonth}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              ←
            </button>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {MONTHS[month]} {year}
              </h2>
              {(year !== today.getFullYear() || month !== today.getMonth()) && (
                <button
                  onClick={() => {
                    setYear(today.getFullYear());
                    setMonth(today.getMonth());
                  }}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/80 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
            <button
              onClick={nextMonth}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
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
                return <div key={idx} className="min-h-[6.25rem] sm:min-h-[6.5rem] rounded-xl" />;
              }

              const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
              const dayTickets = dateMap.get(dateKey) ?? [];
              const hasTickets = dayTickets.length > 0;
              const isToday = dateKey === todayStr;
              const isTargetHighlighted = highlightDate === dateKey;

              return (
                <div
                  key={idx}
                  data-reveal="fade"
                  style={{ "--reveal-delay": `${Math.min(idx, 24) * 8}ms` } as CSSProperties}
                  onClick={() => {
                    if (hasTickets) {
                      setSelectedDateTickets({ dateStr: dateKey, tickets: dayTickets });
                    }
                  }}
                  className={`min-h-[6.25rem] sm:min-h-[6.5rem] rounded-xl p-2 flex flex-col border transition-all duration-300 relative select-none ${
                    hasTickets ? "cursor-pointer hover:scale-[1.02] active:scale-[0.99]" : ""
                  } ${
                    isTargetHighlighted
                      ? "ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-zinc-950 border-emerald-500 bg-emerald-100/70 dark:bg-emerald-950/70 shadow-lg shadow-emerald-500/25 animate-pulse"
                      : isToday
                      ? "border-violet-500 bg-violet-50 dark:border-violet-500/80 dark:bg-violet-950/40 shadow-xs"
                      : hasTickets
                      ? "border-emerald-300 bg-emerald-50 hover:bg-emerald-100/70 dark:border-emerald-700/60 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 hover:shadow-md"
                      : "border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 hover:bg-slate-50 dark:hover:bg-zinc-800/80 dark:hover:border-zinc-700 shadow-xs"
                  }`}
                  title={hasTickets ? `Click to view all ${dayTickets.length} ticket(s) for ${dateKey}` : undefined}
                >
                  <div className="flex items-center justify-between mb-1.5 flex-shrink-0">
                    <span
                      className={`text-xs font-bold ${
                        isTargetHighlighted
                          ? "text-emerald-700 dark:text-emerald-300 font-extrabold"
                          : isToday
                          ? "text-violet-600 dark:text-violet-400"
                          : hasTickets
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-slate-600 dark:text-zinc-300"
                      }`}
                    >
                      {dayNum}
                    </span>
                    {hasTickets && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-200/80 dark:bg-emerald-800/50 text-emerald-800 dark:text-emerald-200">
                        {dayTickets.length}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1 overflow-hidden pointer-events-none min-w-0">
                    {dayTickets.slice(0, 2).map((t) => {
                      const meta = STAGE_META[t.currentStage];
                      return (
                        <div
                          key={t.id}
                          className={`h-5 flex items-center text-left text-[10px] sm:text-[10.5px] font-bold font-mono px-1.5 rounded-md leading-none flex-shrink-0 min-w-0 ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          <span className="truncate">{t.ticketId}</span>
                        </div>
                      );
                    })}
                    {dayTickets.length > 2 && (
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 px-0.5 leading-none flex-shrink-0 mt-0.5 truncate">
                        +{dayTickets.length - 2} more (click date)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {liveTickets.length === 0 && (
            <div className="mt-10 text-center text-slate-400 dark:text-zinc-500 text-sm">
              No tickets have a go-live date yet. Add one via the ticket modal.
            </div>
          )}
        </div>

        {/* Sidebar: upcoming & past */}
        <div className="xl:w-80 flex-shrink-0">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
            Upcoming go-lives · next 90 days
          </h3>

          {soon.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-zinc-500">None scheduled in the next 90 days.</p>
          ) : (
            <div className="space-y-2.5">
              {soon.map((t, i) => {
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
                  <div
                    key={t.id}
                    data-reveal
                    style={{ "--reveal-delay": `${Math.min(i, 10) * 40}ms` } as CSSProperties}
                    onClick={() => onOpen(t)}
                    className="w-full text-left bg-white dark:bg-zinc-900 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80 border border-slate-200 dark:border-zinc-800 rounded-xl p-3 shadow-xs dark:shadow-none transition-colors group cursor-pointer relative"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-zinc-200 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                        {t.ticketId}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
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

                    <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 line-clamp-2 mb-2">
                      {t.title || <span className="italic text-slate-400 dark:text-zinc-500 font-normal">Untitled</span>}
                    </p>

                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${meta.badgeBg} ${meta.badgeText}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                        {t.currentStage}
                      </span>

                      <div className="flex items-center gap-1.5 ml-auto">
                        <span className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 font-medium">
                          {formatDateShort(t.goLiveDate)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            jumpToTicketDate(t.goLiveDate);
                          }}
                          title="Jump to date on Calendar"
                          className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 transition-colors border border-emerald-300/60 dark:border-emerald-700/50 cursor-pointer"
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                            <line x1="16" y1="2" x2="16" y2="6" />
                            <line x1="8" y1="2" x2="8" y2="6" />
                            <line x1="3" y1="10" x2="21" y2="10" />
                          </svg>
                          Jump
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Past go-lives */}
          {(() => {
            const past = liveTickets
              .filter((t) => parseLocalDate(t.goLiveDate) < today)
              .sort((a, b) => b.goLiveDate.localeCompare(a.goLiveDate));
            if (past.length === 0) return null;

            const visiblePast = expandedPastLive ? past : past.slice(0, 5);

            return (
              <div className="mt-6">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-slate-400 dark:text-zinc-400 uppercase tracking-wider">
                    Already live · {past.length}
                  </h3>
                  {past.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setExpandedPastLive((prev) => !prev)}
                      className="text-[10.5px] font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                    >
                      {expandedPastLive ? "Show less" : "View all"}
                    </button>
                  )}
                </div>

                <div className={`space-y-1.5 ${expandedPastLive ? "max-h-72 overflow-y-auto pr-1" : ""}`}>
                  {visiblePast.map((t) => {
                    const meta = STAGE_META[t.currentStage];
                    return (
                      <div
                        key={t.id}
                        onClick={() => onOpen(t)}
                        className="w-full text-left flex items-center gap-2 px-3 py-2 bg-white dark:bg-zinc-900/60 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-xl transition-colors group cursor-pointer"
                      >
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${meta.dotColor}`} />
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-zinc-200 flex-shrink-0 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                          {t.ticketId}
                        </span>
                        <span className="text-xs text-slate-600 dark:text-zinc-300 truncate mr-1">
                          {t.title}
                        </span>
                        <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
                          <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 font-medium">
                            {formatDateShort(t.goLiveDate)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              jumpToTicketDate(t.goLiveDate);
                            }}
                            title="Jump to date on Calendar"
                            className="p-1 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                          >
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="10" />
                              <polyline points="12 16 16 12 12 8" />
                              <line x1="8" y1="12" x2="16" y2="12" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!expandedPastLive && past.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setExpandedPastLive(true)}
                    className="text-[11px] text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 px-3 mt-1.5 block cursor-pointer transition-colors"
                  >
                    +{past.length - 5} more already live (click to expand)
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Date Tickets Modal */}
      {selectedDateTickets && (
        <div
          onClick={() => setSelectedDateTickets(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-6 overflow-hidden cursor-default max-h-[85vh] flex flex-col animate-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/8 mb-4 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
                  📅
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Go-Live Tickets: {formatDateShort(selectedDateTickets.dateStr)}
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {selectedDateTickets.tickets.length} ticket{selectedDateTickets.tickets.length !== 1 ? "s" : ""} on this date
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedDateTickets(null)}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors text-lg cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {selectedDateTickets.tickets.map((t) => {
                const meta = STAGE_META[t.currentStage];
                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      setSelectedDateTickets(null);
                      onOpen(t);
                    }}
                    className="p-3 rounded-xl border border-slate-200 dark:border-white/8 bg-slate-50/70 hover:bg-slate-100/80 dark:bg-zinc-800/50 dark:hover:bg-zinc-800 transition-colors cursor-pointer group flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-zinc-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                          {t.ticketId}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${meta.badgeBg} ${meta.badgeText}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                          {t.currentStage}
                        </span>
                        {t.isRoadmapActivity && (
                          <span className="text-[9px] font-semibold text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-950/60 px-1.5 py-0.2 rounded">
                            Roadmap
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 dark:text-zinc-300 font-medium line-clamp-1">
                        {t.title}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                      {onOpenGantt && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDateTickets(null);
                            onOpenGantt(t);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                        >
                          Gantt
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDateTickets(null);
                          onOpen(t);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs cursor-pointer"
                      >
                        Open
                      </button>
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