import { useState } from "react";
import {
  Ticket,
  Stage,
  STAGES,
  STAGE_META,
  CommercialStatus,
  COMMERCIAL_STATUSES,
  CommercialEntry,
} from "./types";
import { formatDateShort, milestonesComplete, TOTAL_MILESTONES, newId } from "./utils";

interface Props {
  tickets: Ticket[];
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onUpdateTicket: (ticket: Ticket) => void;
}

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function BoardCard({
  t,
  meta,
  onOpen,
  onOpenGantt,
  onDragStart,
}: {
  t: Ticket;
  meta: typeof STAGE_META[keyof typeof STAGE_META];
  onOpen: () => void;
  onOpenGantt: () => void;
  onDragStart: (e: React.DragEvent) => void;
}) {
  const done = milestonesComplete(t);
  const pct = Math.round((done / TOTAL_MILESTONES) * 100);
  const lastCommercial = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      className={`w-full text-left bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 ${meta.cardAccent} border-l-2 rounded-lg overflow-hidden shadow-xs hover:shadow-md dark:shadow-none hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-grab active:cursor-grabbing group`}
    >
      <div className="p-2.5">
        <div className="flex items-start justify-between gap-1 mb-1">
          <span className="text-[10px] font-mono font-medium text-slate-500 dark:text-zinc-400 truncate">
            {t.ticketId}
          </span>
          <span className="text-[9px] text-slate-500 dark:text-zinc-400 tabular-nums flex-shrink-0 font-medium">
            {pct}%
          </span>
        </div>

        <div className="mb-1.5">
          <p className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200 leading-tight line-clamp-2 group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
            {t.title || (
              <span className="italic text-slate-400 dark:text-zinc-400 font-normal">
                Untitled
              </span>
            )}
          </p>
        </div>

        <div className="w-full h-1 bg-slate-100 dark:bg-zinc-800 rounded-full mb-1.5">
          <div className={`h-full rounded-full ${meta.dotColor}`} style={{ width: `${pct}%` }} />
        </div>

        <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-white/5">
          <div className="text-[9px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            {t.goLiveDate ? (
              <span>Live {formatDateShort(t.goLiveDate)}</span>
            ) : t.uatDate ? (
              <span>UAT {formatDateShort(t.uatDate)}</span>
            ) : t.stagingDate ? (
              <span>Staging {formatDateShort(t.stagingDate)}</span>
            ) : lastCommercial ? (
              <span>
                Comm: {lastCommercial.status === "Returned for Revision" ? "Returned" : lastCommercial.status}
              </span>
            ) : t.brdApprovalDate ? (
              <span>BRD {formatDateShort(t.brdApprovalDate)}</span>
            ) : t.createdAt ? (
              <span>Created {formatDateShort(t.createdAt)}</span>
            ) : null}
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

interface PendingMove {
  ticket: Ticket;
  fromStage: Stage;
  toStage: Stage;
  isForward: boolean;
  isBackward: boolean;
  commercialStatus: CommercialStatus;
  commercialNote: string;
  projectedGoLiveDate: string;
  error?: string;
}

export default function BoardView({ tickets, onOpen, onOpenGantt, onUpdateTicket }: Props) {
  const [draggedTicketId, setDraggedTicketId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<Stage | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);

  function handleDragStart(e: React.DragEvent, id: string) {
    setDraggedTicketId(id);
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: React.DragEvent, stage: Stage) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  }

  function handleDragLeave() {
    setDragOverStage(null);
  }

  function getLatestPrecedingDate(
    t: Ticket,
    targetStage: Stage,
    targetDate: string
  ): { label: string; date: string } | null {
    const targetIdx = STAGES.indexOf(targetStage);

    const stageDates: { stage: Stage; label: string; date: string }[] = [
      { stage: "Concept", label: "Concept Note", date: t.conceptNoteDate },
      { stage: "BRD Drafting", label: "BRD Creation", date: t.brdCreationDate },
      { stage: "BRD Approval", label: "BRD Approval", date: t.brdApprovalDate },
      {
        stage: "Commercial Approval",
        label: "Commercial",
        date: t.commercialApprovalLog.length
          ? t.commercialApprovalLog[t.commercialApprovalLog.length - 1].date
          : "",
      },
      { stage: "Staging", label: "Staging", date: t.stagingDate },
      { stage: "QA", label: "QA", date: t.qaDate },
      { stage: "UAT", label: "UAT", date: t.uatDate },
    ];

    for (const item of stageDates) {
      if (STAGES.indexOf(item.stage) < targetIdx && item.date && item.date > targetDate) {
        return item;
      }
    }
    return null;
  }

  function handleDrop(e: React.DragEvent, targetStage: Stage) {
    e.preventDefault();
    setDragOverStage(null);
    const ticketId = e.dataTransfer.getData("text/plain") || draggedTicketId;
    if (!ticketId) return;

    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket || ticket.currentStage === targetStage) return;

    const fromIndex = STAGES.indexOf(ticket.currentStage);
    const toIndex = STAGES.indexOf(targetStage);
    const today = getTodayString();
    const initialProjected = ticket.goLiveDate && ticket.goLiveDate >= today ? ticket.goLiveDate : today;

    let error = "";
    if (targetStage !== "Projected to Go Live") {
      const violatingPreceding = getLatestPrecedingDate(ticket, targetStage, today);
      if (violatingPreceding) {
        error = `Cannot set ${targetStage} to today (${today}) because preceding stage ${violatingPreceding.label} has a later date (${violatingPreceding.date}).`;
      }
    } else {
      const violatingPreceding = getLatestPrecedingDate(ticket, targetStage, initialProjected);
      if (violatingPreceding) {
        error = `Projected Go-Live date (${initialProjected}) cannot be earlier than ${violatingPreceding.label} (${violatingPreceding.date}).`;
      }
    }

    setPendingMove({
      ticket,
      fromStage: ticket.currentStage,
      toStage: targetStage,
      isForward: toIndex > fromIndex,
      isBackward: toIndex < fromIndex,
      commercialStatus: "Sent",
      commercialNote: "",
      projectedGoLiveDate: initialProjected,
      error,
    });
  }

  function handleProjectedDateChange(newDate: string) {
    if (!pendingMove) return;
    let error = "";
    if (!newDate) {
      error = "Projected Go-Live date is required.";
    } else {
      const violating = getLatestPrecedingDate(pendingMove.ticket, pendingMove.toStage, newDate);
      if (violating) {
        error = `Projected date (${newDate}) cannot be earlier than ${violating.label} (${violating.date}).`;
      }
    }

    setPendingMove({
      ...pendingMove,
      projectedGoLiveDate: newDate,
      error,
    });
  }

  function applyStageMove() {
    if (!pendingMove || pendingMove.error) return;
    const { ticket, toStage, commercialStatus, commercialNote, projectedGoLiveDate } = pendingMove;
    const today = getTodayString();

    const updated: Ticket = {
      ...ticket,
      currentStage: toStage,
      stageOverride: true,
    };

    switch (toStage) {
      case "Concept":
        updated.conceptNoteDate = today;
        break;
      case "BRD Drafting":
        updated.brdCreationDate = today;
        break;
      case "BRD Approval":
        updated.brdApprovalDate = today;
        break;
      case "Commercial Approval": {
        const newEntry: CommercialEntry = {
          id: newId(),
          date: today,
          status: commercialStatus,
          note: commercialNote.trim() || undefined,
        };
        updated.commercialApprovalLog = [...(updated.commercialApprovalLog || []), newEntry];
        break;
      }
      case "Staging":
        updated.stagingDate = today;
        break;
      case "QA":
        updated.qaDate = today;
        break;
      case "UAT":
        updated.uatDate = today;
        break;
      case "Pending Go Live":
        updated.goLiveDate = today;
        break;
      case "Projected to Go Live":
        updated.goLiveDate = projectedGoLiveDate;
        break;
      case "Live":
        updated.goLiveDate = today;
        break;
    }

    onUpdateTicket(updated);
    setPendingMove(null);
  }

  return (
    <div className="flex-1 w-full h-full overflow-hidden bg-slate-50 dark:bg-zinc-950">
      <div className="flex gap-1.5 h-full px-3 py-3 w-full">
        {STAGES.map((stage) => {
          const meta = STAGE_META[stage];
          const cards = tickets.filter((t) => t.currentStage === stage);
          const isOver = dragOverStage === stage;

          return (
            <div
              key={stage}
              onDragOver={(e) => handleDragOver(e, stage)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, stage)}
              className={`flex flex-col flex-1 min-w-0 rounded-xl border transition-colors overflow-hidden ${
                isOver
                  ? "bg-violet-500/10 border-violet-500/50 dark:border-violet-500/40"
                  : "bg-slate-200/60 dark:bg-zinc-900/40 border-slate-200/80 dark:border-white/5"
              }`}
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
                    onDragStart={(e) => handleDragStart(e, t.id)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirmation, Commercial & Projected Date Modal */}
      {pendingMove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 overflow-hidden">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              {pendingMove.error ? (
                <span className="text-red-500">🚫 Invalid Transition</span>
              ) : pendingMove.isBackward ? (
                <span className="text-amber-500">⚠️ Reverting Stage</span>
              ) : (
                <span className="text-blue-500">ℹ️ Advancing Stage</span>
              )}
            </h3>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-3">
              Move <span className="font-mono font-bold">{pendingMove.ticket.ticketId}</span> from{" "}
              <span className="font-semibold text-slate-800 dark:text-white">{pendingMove.fromStage}</span> to{" "}
              <span className="font-semibold text-slate-800 dark:text-white">{pendingMove.toStage}</span>?
            </p>

            {pendingMove.error && (
              <div className="bg-red-50 dark:bg-red-950/40 p-3 rounded-lg border border-red-200 dark:border-red-800/50 mb-4 text-xs text-red-700 dark:text-red-300">
                {pendingMove.error}
              </div>
            )}

            {/* Stage-specific date actions */}
            {!pendingMove.error && pendingMove.toStage !== "Projected to Go Live" && (
              <div className="bg-slate-50 dark:bg-zinc-800/60 p-3 rounded-lg border border-slate-200 dark:border-white/5 mb-4 text-xs text-slate-600 dark:text-zinc-400">
                <span className="font-semibold text-slate-700 dark:text-zinc-200">Date Action: </span>
                {pendingMove.toStage === "Commercial Approval" ? (
                  <span>
                    Appends a new entry to the Commercial Approval Log dated <b>today ({getTodayString()})</b>.
                  </span>
                ) : (
                  <span>
                    Updates the <b>{pendingMove.toStage}</b> date to <b>today ({getTodayString()})</b>.
                  </span>
                )}
              </div>
            )}

            {/* Projected Go-Live Date Input */}
            {pendingMove.toStage === "Projected to Go Live" && (
              <div className="mb-4 bg-cyan-500/10 border border-cyan-500/20 p-3.5 rounded-xl space-y-2">
                <label className="block text-[11px] font-bold text-cyan-900 dark:text-cyan-200 uppercase tracking-wider">
                  Target Projected Go-Live Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  min="1900-01-01"
                  max="2099-12-31"
                  value={pendingMove.projectedGoLiveDate}
                  onChange={(e) => handleProjectedDateChange(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-800 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
                <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                  Select the future date planned for production release.
                </p>
              </div>
            )}

            {/* Commercial Option Form */}
            {!pendingMove.error && pendingMove.toStage === "Commercial Approval" && (
              <div className="mb-4 space-y-3 bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                    Select Commercial Status
                  </label>
                  <select
                    value={pendingMove.commercialStatus}
                    onChange={(e) =>
                      setPendingMove({
                        ...pendingMove,
                        commercialStatus: e.target.value as CommercialStatus,
                      })
                    }
                    className="w-full bg-white dark:bg-zinc-800 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  >
                    {COMMERCIAL_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Returned for revised costing"
                    value={pendingMove.commercialNote}
                    onChange={(e) =>
                      setPendingMove({ ...pendingMove, commercialNote: e.target.value })
                    }
                    className="w-full bg-white dark:bg-zinc-800 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPendingMove(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={applyStageMove}
                disabled={!!pendingMove.error || (pendingMove.toStage === "Projected to Go Live" && !pendingMove.projectedGoLiveDate)}
                className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white transition-colors shadow-sm"
              >
                Confirm Move
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}