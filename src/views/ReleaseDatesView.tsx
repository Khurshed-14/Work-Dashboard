import { useState, useMemo, type CSSProperties } from "react";
import { Ticket, STAGE_META } from "@/types/types";
import { formatDateShort, formatDate } from "@/features/tickets/utils/utils";
import { useScrollRevealGroup } from "@/hooks/useScrollRevealGroup";

interface Props {
  tickets: Ticket[];
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
}

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}

export default function ReleaseDatesView({ tickets, onOpen, onOpenGantt }: Props) {
  const revealRef = useScrollRevealGroup<HTMLDivElement>();
  const todayStr = getTodayString();
  const today = new Date(todayStr + "T00:00:00");
  const [search, setSearch] = useState("");
  const [showPast, setShowPast] = useState(false);

  // Tickets that have a KSL release date
  const kslTickets = useMemo(() => {
    return tickets.filter((t) => Boolean(t.kslReleaseDate));
  }, [tickets]);

  // Separate upcoming and past KSL releases
  const { upcoming, past } = useMemo(() => {
    const up: Ticket[] = [];
    const pa: Ticket[] = [];

    kslTickets.forEach((t) => {
      const relDate = t.kslReleaseDate!;
      if (relDate >= todayStr) {
        up.push(t);
      } else {
        pa.push(t);
      }
    });

    up.sort((a, b) => a.kslReleaseDate!.localeCompare(b.kslReleaseDate!));
    pa.sort((a, b) => b.kslReleaseDate!.localeCompare(a.kslReleaseDate!));

    return { upcoming: up, past: pa };
  }, [kslTickets, todayStr]);

  const filteredUpcoming = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return upcoming;
    return upcoming.filter(
      (t) => t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q)
    );
  }, [upcoming, search]);

  const filteredPast = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return past;
    return past.filter(
      (t) => t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q)
    );
  }, [past, search]);

  return (
    <div ref={revealRef} className="flex-1 min-h-0 overflow-y-auto px-6 py-6 bg-slate-50 dark:bg-zinc-950">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-600 animate-pulse" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              KonaSL Release Dates
            </h1>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-fuchsia-100 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-200 dark:border-fuchsia-800/40">
              {upcoming.length} Upcoming
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Pipeline of targeted release handovers and deliverables from KonaSL (KSL).
          </p>
        </div>

        {/* Search & Toggle */}
        <div className="flex items-center gap-3">
          <div className="relative w-48 sm:w-64">
            <input
              type="text"
              placeholder="Search release…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300"
              >
                ✕
              </button>
            )}
          </div>

          <button
            onClick={() => setShowPast((p) => !p)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              showPast
                ? "bg-fuchsia-600 text-white border-fuchsia-600 shadow-sm shadow-fuchsia-600/30"
                : "bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-fuchsia-500"
            }`}
          >
            Past Deliveries ({past.length})
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-8">
        {/* Upcoming Section */}
        <section>
          <div className="flex items-center justify-between mb-3 border-b border-slate-200/80 dark:border-white/8 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-fuchsia-700 dark:text-fuchsia-400">
              Upcoming Releases from KSL
            </h2>
            <span className="text-xs font-mono text-slate-400 dark:text-zinc-500">
              {filteredUpcoming.length} scheduled
            </span>
          </div>

          {filteredUpcoming.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-zinc-800 p-8 text-center text-slate-400 dark:text-zinc-500 text-xs">
              No upcoming KonaSL releases match the criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredUpcoming.map((t, i) => {
                const meta = STAGE_META[t.currentStage];
                const relDate = parseLocalDate(t.kslReleaseDate!);
                const diffDays = Math.round((relDate.getTime() - today.getTime()) / 86400000);

                let badgeColor = "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300";
                let countdownText = `in ${diffDays} days`;

                if (diffDays === 0) {
                  badgeColor = "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-bold animate-pulse";
                  countdownText = "Due Today";
                } else if (diffDays === 1) {
                  badgeColor = "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-bold";
                  countdownText = "Tomorrow";
                } else if (diffDays <= 7) {
                  badgeColor = "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 font-semibold";
                }

                return (
                  <div
                    key={t.id}
                    data-reveal
                    style={{ "--reveal-delay": `${Math.min(i, 12) * 35}ms` } as CSSProperties}
                    onClick={() => onOpen(t)}
                    className="w-full text-left bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-2xl p-4 shadow-xs hover:shadow-md hover:border-fuchsia-400/50 dark:hover:border-fuchsia-500/40 transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="font-mono text-xs font-bold text-slate-700 dark:text-zinc-300 group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400 transition-colors">
                          {t.ticketId}
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${badgeColor}`}>
                          {countdownText}
                        </span>
                      </div>

                      <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100 line-clamp-2 leading-snug mb-3">
                        {t.title}
                      </h3>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400">Release Target</span>
                        <span className="font-mono font-bold text-fuchsia-700 dark:text-fuchsia-400">
                          {formatDate(t.kslReleaseDate)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${meta.badgeBg} ${meta.badgeText}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                          {t.currentStage}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenGantt(t);
                          }}
                          className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 transition-colors"
                        >
                          Gantt
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Past Deliveries Section */}
        {showPast && (
          <section>
            <div className="flex items-center justify-between mb-3 border-b border-slate-200/80 dark:border-white/8 pb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Completed / Past KSL Deliveries
              </h2>
              <span className="text-xs font-mono text-slate-400 dark:text-zinc-500">
                {filteredPast.length} delivered
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredPast.map((t, i) => {
                const meta = STAGE_META[t.currentStage];
                return (
                  <div
                    key={t.id}
                    data-reveal
                    style={{ "--reveal-delay": `${Math.min(i, 12) * 30}ms` } as CSSProperties}
                    onClick={() => onOpen(t)}
                    className="w-full text-left bg-white/70 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-white/5 rounded-xl p-3 hover:border-slate-300 dark:hover:border-zinc-700 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-xs font-bold text-slate-600 dark:text-zinc-400 group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400 transition-colors">
                        {t.ticketId}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-500">
                        {formatDateShort(t.kslReleaseDate)}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-slate-800 dark:text-zinc-200 truncate mb-2">
                      {t.title}
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-white/5">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${meta.badgeBg} ${meta.badgeText}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                        {t.currentStage}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}