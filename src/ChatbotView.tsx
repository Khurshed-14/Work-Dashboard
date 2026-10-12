import { useState, useMemo } from "react";
import { Ticket, STAGE_META } from "./types";
import { formatDateShort, milestonesComplete, TOTAL_MILESTONES } from "./utils";
import { askGeminiAboutTickets } from "./geminiChatService";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onUpdateTicket: (ticket: Ticket) => void;
}

const PRESET_QUERIES = [
  "Which BRDs were approved in September?",
  "Which BRDs are still pending?",
  "What releases are expected from KonaSL this month?",
  "What items went live this year?",
];

export default function ChatbotView({
  tickets,
  readOnly = false,
  onOpen,
  onOpenGantt,
}: Props) {
  const [queryInput, setQueryInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeMatchedIds, setActiveMatchedIds] = useState<string[] | null>(null);
  const [currentSummary, setCurrentSummary] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [viewMode, setViewMode] = useState<"card" | "list">("card");

  const displayedTickets = useMemo(() => {
    if (activeMatchedIds === null) return [];
    return tickets.filter(
      (t) => activeMatchedIds.includes(t.id) || activeMatchedIds.includes(t.ticketId)
    );
  }, [tickets, activeMatchedIds]);

  async function handleSearch(textToQuery?: string) {
    const q = (textToQuery ?? queryInput).trim();
    if (!q || loading) return;

    setLoading(true);
    setErrorMessage("");

    try {
      const res = await askGeminiAboutTickets(q, tickets);
      setCurrentSummary(res.summary);
      setActiveMatchedIds(res.matchedTicketIds);
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to process query.");
    } finally {
      setLoading(false);
    }
  }

  function handleClear() {
    setQueryInput("");
    setActiveMatchedIds(null);
    setCurrentSummary("");
    setErrorMessage("");
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-zinc-950">
      {/* Top AI Search Header */}
      <div className="flex-shrink-0 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-900/60 p-4 sm:p-5 shadow-xs">
        <div className="max-w-5xl mx-auto space-y-3">
          {/* Search Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-orange-600 dark:text-orange-400 font-bold text-sm">
                ✦
              </span>
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Ask anything (e.g. Which BRDs are pending? What releases are expected from KonaSL this month?)..."
                disabled={loading}
                className="w-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-xl pl-9 pr-8 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500 transition-colors"
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !queryInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white font-semibold text-xs sm:text-sm transition-all shadow-sm shadow-orange-600/30 flex items-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <svg className="animate-spin w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                    <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
                  </svg>
                  <span>Searching…</span>
                </>
              ) : (
                <span>Ask AI</span>
              )}
            </button>
          </form>

          {/* Quick presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-[11px] font-semibold text-slate-400 dark:text-zinc-500 mr-1 flex-shrink-0">
              Suggestions:
            </span>
            {PRESET_QUERIES.map((q) => (
              <button
                key={q}
                onClick={() => {
                  setQueryInput(q);
                  handleSearch(q);
                }}
                disabled={loading}
                className="text-[11px] whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 dark:bg-zinc-800 dark:hover:bg-orange-950/40 text-slate-600 hover:text-orange-600 dark:text-zinc-300 dark:hover:text-orange-400 border border-slate-200 dark:border-white/5 transition-colors cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Result Summary / Error notification */}
          {errorMessage && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-xs text-red-600 dark:text-red-400">
              {errorMessage}
            </div>
          )}

          {currentSummary && (
            <div className="p-2.5 rounded-lg bg-orange-50/80 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/30 flex items-start gap-2">
              <span className="text-orange-600 dark:text-orange-400 text-xs mt-0.5">💡</span>
              <p className="text-xs text-slate-800 dark:text-zinc-200 leading-snug">
                {currentSummary}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Main Results View */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Subheader: Result Count & Toggle */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-zinc-950 flex items-center justify-between flex-shrink-0">
          <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
            {activeMatchedIds === null
              ? "Type a query above to see matching tickets"
              : `${displayedTickets.length} ticket${displayedTickets.length !== 1 ? "s" : ""} found`}
          </span>

          {activeMatchedIds !== null && displayedTickets.length > 0 && (
            <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 p-0.5 rounded-lg border border-slate-200 dark:border-white/8 shadow-2xs">
              <button
                onClick={() => setViewMode("card")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  viewMode === "card"
                    ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                }`}
              >
                <span>⊞</span>
                <span>Cards</span>
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  viewMode === "list"
                    ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                }`}
              >
                <span>≡</span>
                <span>List</span>
              </button>
            </div>
          )}
        </div>

        {/* Card or List Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeMatchedIds === null ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 dark:text-zinc-600">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 flex items-center justify-center text-xl mb-3 shadow-xs">
                ✦
              </div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Ask a natural-language question
              </h4>
              <p className="text-xs max-w-sm">
                Search for BRD status, releases from KonaSL, or milestone timelines. Results will display directly here.
              </p>
            </div>
          ) : displayedTickets.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 dark:text-zinc-600">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 flex items-center justify-center text-xl mb-3 shadow-xs">
                🔍
              </div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                No tickets matched your query
              </h4>
              <p className="text-xs max-w-sm">
                Try asking with different stage names or dates.
              </p>
            </div>
          ) : viewMode === "card" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {displayedTickets.map((t) => {
                const meta = STAGE_META[t.currentStage];
                const done = milestonesComplete(t);
                const pct = Math.round((done / TOTAL_MILESTONES) * 100);

                return (
                  <div
                    key={t.id}
                    onClick={() => onOpen(t)}
                    className="w-full text-left bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer group"
                  >
                    <div className={`h-1.5 ${meta.dotColor}`} />
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                          {t.currentStage}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-500 font-medium">
                          {t.ticketId}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 line-clamp-2 leading-snug mb-3 min-h-[2.5rem]">
                        {t.title}
                      </h3>

                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400 mb-1">
                        <span>Progress</span>
                        <span className="font-semibold tabular-nums">{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden mb-3">
                        <div
                          className={`h-full rounded-full ${meta.dotColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/5">
                        <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                          {t.kslReleaseDate
                            ? `KSL Rel: ${formatDateShort(t.kslReleaseDate)}`
                            : t.brdApprovalDate
                            ? `BRD: ${formatDateShort(t.brdApprovalDate)}`
                            : t.goLiveDate
                            ? `Live: ${formatDateShort(t.goLiveDate)}`
                            : "In progress"}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenGantt(t);
                          }}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors"
                        >
                          Gantt
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className="border border-slate-200 dark:border-white/8 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 shadow-xs">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-white/8 text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                  <tr>
                    <th className="py-2.5 px-4">Ticket ID</th>
                    <th className="py-2.5 px-4">Title</th>
                    <th className="py-2.5 px-4">Stage</th>
                    <th className="py-2.5 px-4">BRD Appr.</th>
                    <th className="py-2.5 px-4">KSL Release</th>
                    <th className="py-2.5 px-4">Go-Live</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {displayedTickets.map((t) => {
                    const meta = STAGE_META[t.currentStage];
                    return (
                      <tr
                        key={t.id}
                        onClick={() => onOpen(t)}
                        className="hover:bg-slate-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-medium text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                          {t.ticketId}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800 dark:text-zinc-200 max-w-sm truncate">
                          {t.title}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                            {t.currentStage}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                          {formatDateShort(t.brdApprovalDate)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                          {formatDateShort(t.kslReleaseDate)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                          {formatDateShort(t.goLiveDate)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => onOpenGantt(t)}
                            className="text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 transition-colors"
                          >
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
        </div>
      </div>
    </div>
  );
}