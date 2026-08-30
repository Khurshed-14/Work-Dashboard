import { Ticket, STAGES, STAGE_META } from "./types";
import { formatDateShort, milestonesComplete, TOTAL_MILESTONES } from "./utils";

interface Props {
  tickets: Ticket[];
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
}

function getBoardLiveLabel(dateStr: string): string {
  const liveDate = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return liveDate > today
    ? `Proj. Live ${formatDateShort(dateStr)}`
    : `Live ${formatDateShort(dateStr)}`;
}

function BoardCard({
  t,
  meta,
  onOpen,
  onOpenGantt,
}: {
  t: Ticket;
  meta: typeof STAGE_META[keyof typeof STAGE_META];
  onOpen: () => void;
  onOpenGantt: () => void;
}) {
  const done = milestonesComplete(t);
  const pct = Math.round((done / TOTAL_MILESTONES) * 100);
  const lastCommercial = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

  return (
    <div
      onClick={onOpen}
      className={`w-full text-left bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 ${meta.cardAccent} border-l-2 rounded-lg overflow-hidden shadow-xs hover:shadow-md dark:shadow-none hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer group`}
    >
      <div className="p-2.5">
        <div className="flex items-start justify-between gap-1 mb-1">
          <span className="text-[10px] font-mono font-medium text-slate-500 dark:text-zinc-400 truncate">{t.ticketId}</span>
          <span className="text-[9px] text-slate-500 dark:text-zinc-400 tabular-nums flex-shrink-0 font-medium">{pct}%</span>
        </div>

        <div className="mb-1.5">
          <p className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200 leading-tight line-clamp-2 group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
            {t.title || <span className="italic text-slate-400 dark:text-zinc-400 font-normal">Untitled</span>}
          </p>
        </div>

        <div className="w-full h-1 bg-slate-100 dark:bg-zinc-800 rounded-full mb-1.5">
          <div className={`h-full rounded-full ${meta.dotColor}`} style={{ width: `${pct}%` }} />
        </div>

        <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-white/5">
          <div className="text-[9px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            {t.goLiveDate ? <span>{getBoardLiveLabel(t.goLiveDate)}</span>
              : t.uatDate ? <span>UAT {formatDateShort(t.uatDate)}</span>
              : t.stagingDate ? <span>Staging {formatDateShort(t.stagingDate)}</span>
              : lastCommercial ? <span>Comm: {lastCommercial.status === "Returned for Revision" ? "Returned" : lastCommercial.status}</span>
              : t.brdApprovalDate ? <span>BRD {formatDateShort(t.brdApprovalDate)}</span>
              : t.createdAt ? <span>Created {formatDateShort(t.createdAt)}</span>
              : null}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenGantt();
            }}
            title="Open Gantt Chart"
            className="flex items-center gap-0.5 text-[8.5px] font-semibold px-1.5 py-0.5 rounded transition-colors flex-shrink-0 bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-200 dark:hover:bg-zinc-700"
          >
            <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
              <rect x="0" y="2" width="4" height="2" rx="0.5" fill="currentColor" opacity="0.6" />
              <rect x="2" y="5" width="6" height="2" rx="0.5" fill="currentColor" />
              <rect x="1" y="8" width="5" height="1.5" rx="0.5" fill="currentColor" opacity="0.7" />
            </svg>
            Gantt
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BoardView({ tickets, onOpen, onOpenGantt }: Props) {
  return (
    <div className="flex-1 w-full h-full overflow-hidden bg-slate-50 dark:bg-zinc-950">
      <div className="flex gap-1.5 h-full px-3 py-3 w-full">
        {STAGES.map((stage) => {
          const meta = STAGE_META[stage];
          const cards = tickets.filter((t) => t.currentStage === stage);
          return (
            <div
              key={stage}
              className="flex flex-col flex-1 min-w-0 rounded-xl bg-slate-200/60 dark:bg-zinc-900/40 border border-slate-200/80 dark:border-white/5 overflow-hidden"
            >
              {/* Column header */}
              <div className="flex items-center justify-between px-2 py-2 border-b border-slate-200/80 dark:border-white/5">
                <div className="flex items-center gap-1 min-w-0 mr-1">
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${meta.dotColor}`} />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 truncate" title={stage}>
                    {stage}
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-bold tabular-nums flex-shrink-0">
                  {cards.length}
                </span>
              </div>

              {/* Cards list */}
              <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5">
                {cards.length === 0 && (
                  <div className="text-center py-8 text-slate-400 dark:text-zinc-500 text-[11px] font-medium">
                    No tickets
                  </div>
                )}
                {cards.map((t) => (
                  <BoardCard
                    key={t.id}
                    t={t}
                    meta={meta}
                    onOpen={() => onOpen(t)}
                    onOpenGantt={() => onOpenGantt(t)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}