import { useState, useEffect } from "react";
import {
  Ticket,
  Stage,
  STAGES,
  STAGE_META,
  CommercialStatus,
  COMMERCIAL_STATUSES,
  CommercialEntry,
} from "./types";
import { formatDateShort, newId } from "./utils";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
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
  readOnly,
  onOpen,
  onOpenGantt,
  onDragStart,
}: {
  t: Ticket;
  meta: (typeof STAGE_META)[keyof typeof STAGE_META];
  readOnly?: boolean;
  onOpen: () => void;
  onOpenGantt: () => void;
  onDragStart: (e: React.DragEvent) => void;
}) {
  const lastCommercial =
    t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

  const isUrgent = /^\[URGENT\]/i.test(t.title || "");
  const cleanTitle = (t.title || "").replace(/^\[URGENT\]\s*/i, "");

  return (
    <div
      draggable={!readOnly}
      onDragStart={!readOnly ? onDragStart : undefined}
      onClick={onOpen}
      className={`w-full flex flex-col justify-between text-left ${meta.badgeBg} border border-slate-200/80 dark:border-white/10 rounded-lg overflow-hidden shadow-2xs hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 dark:hover:border-white/25 transition-all duration-150 ${
        readOnly ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"
      } group select-none`}
    >
      <div className="p-2 flex-1 flex flex-col justify-between bg-gradient-to-br from-white/85 via-white/70 to-white/45 dark:from-zinc-900/90 dark:via-zinc-900/80 dark:to-zinc-900/65">
        {/* Top Section: Ticket ID, Urgent Flag, Owner & Title */}
        <div>
          <div className="flex items-center justify-between gap-1 mb-1">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-[9.5px] font-mono font-medium tracking-wide text-slate-400 dark:text-zinc-500 shrink-0 whitespace-nowrap">
                {t.ticketId}
              </span>
              {isUrgent && (
                <span
                  title="Urgent Initiative"
                  className="inline-flex items-center px-1 py-0.2 rounded text-[7.5px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 shrink-0"
                >
                  Urgent
                </span>
              )}
            </div>

            {t.responsibleParty && t.responsibleParty !== "Unassigned" && (
              <span className="text-[8px] font-semibold tracking-wide px-1.5 py-0.2 rounded bg-white/80 dark:bg-white/5 text-slate-600 dark:text-zinc-300 border border-slate-200/70 dark:border-white/10 shrink-0 truncate max-w-[54px]">
                {t.responsibleParty}
              </span>
            )}
          </div>

          <p className="text-[10.5px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug break-words line-clamp-3 group-hover:text-slate-950 dark:group-hover:text-white transition-colors">
            {cleanTitle || (
              <span className="italic text-slate-400 dark:text-zinc-500 font-normal">
                Untitled initiative
              </span>
            )}
          </p>
        </div>

        {/* Bottom Section: Milestone Date & Hover Timeline Action */}
        <div className="flex items-center justify-between gap-1 mt-2 pt-1.5 border-t border-slate-900/6 dark:border-white/10 shrink-0">
          <div className="text-[8.5px] text-slate-600 dark:text-zinc-400 font-medium truncate">
            {t.goLiveDate ? (
              <span>Live {formatDateShort(t.goLiveDate)}</span>
            ) : t.uatDate ? (
              <span>UAT {formatDateShort(t.uatDate)}</span>
            ) : t.qaDate ? (
              <span>QA {formatDateShort(t.qaDate)}</span>
            ) : t.qaStartDate ? (
              <span>QA Start {formatDateShort(t.qaStartDate)}</span>
            ) : t.stagingDate ? (
              <span>Staging {formatDateShort(t.stagingDate)}</span>
            ) : t.kslReleaseDate ? (
              <span>KSL Rel. {formatDateShort(t.kslReleaseDate)}</span>
            ) : lastCommercial ? (
              <span>
                Comm:{" "}
                {lastCommercial.status === "Returned for Revision"
                  ? "Returned"
                  : lastCommercial.status}
              </span>
            ) : t.brdApprovalDate ? (
              <span>BRD {formatDateShort(t.brdApprovalDate)}</span>
            ) : t.createdAt ? (
              <span>Concept {formatDateShort(t.createdAt)}</span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenGantt();
            }}
            title="View Timeline"
            className="flex items-center gap-0.5 text-[8px] font-semibold px-1.5 py-0.5 rounded transition-colors shrink-0 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/15 hover:border-slate-300 shadow-2xs cursor-pointer"
          >
            Timeline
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
  targetStageDate: string;
  requiresExplicitDate: boolean;
  clearedStagesNotice?: string;
  futurePrecedingWarning?: string;
  error?: string;
}

export default function BoardView({
  tickets,
  readOnly = false,
  onOpen,
  onOpenGantt,
  onUpdateTicket,
}: Props) {
  const [draggedTicketId, setDraggedTicketId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<Stage | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && pendingMove) {
        setPendingMove(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingMove]);

  function handleDragStart(e: React.DragEvent, id: string) {
    if (readOnly) return;
    setDraggedTicketId(id);
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: React.DragEvent, stage: Stage) {
    if (readOnly) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  }

  function handleDragLeave() {
    if (readOnly) return;
    setDragOverStage(null);
  }

  function getMilestoneChain(
    t: Ticket,
  ): { stage: Stage; label: string; date: string }[] {
    return [
      { stage: "Concept", label: "Concept Note", date: t.conceptNoteDate },
      { stage: "BRD Drafting", label: "BRD Creation", date: t.brdCreationDate },
      { stage: "BRD Approval", label: "BRD Approval", date: t.brdApprovalDate },
      {
        stage: "Commercial Approval",
        label: "Commercial Approval",
        date: t.commercialApprovalLog.length
          ? t.commercialApprovalLog[t.commercialApprovalLog.length - 1].date
          : "",
      },
      {
        stage: "Release from KSL",
        label: "Release from KSL",
        date: t.kslReleaseDate || "",
      },
      { stage: "Staging", label: "Staging", date: t.stagingDate },
      { stage: "QA Start", label: "QA Start", date: t.qaStartDate || "" },
      { stage: "QA Completion", label: "QA Completion", date: t.qaDate },
      { stage: "UAT", label: "UAT", date: t.uatDate },
      { stage: "Projected to Go Live", label: "Go-Live", date: t.goLiveDate },
    ];
  }

  function getLatestPrecedingDate(
    t: Ticket,
    targetStage: Stage,
    targetDate: string,
  ): { label: string; date: string } | null {
    const targetIdx = STAGES.indexOf(targetStage);
    const chain = getMilestoneChain(t);

    for (const item of chain) {
      if (
        STAGES.indexOf(item.stage) < targetIdx &&
        item.date &&
        item.date > targetDate
      ) {
        return item;
      }
    }
    return null;
  }

  function getPrecedingFutureMilestone(
    t: Ticket,
    targetStage: Stage,
    today: string,
  ): { label: string; date: string } | null {
    const targetIdx = STAGES.indexOf(targetStage);
    const chain = getMilestoneChain(t);

    for (const item of chain) {
      if (
        STAGES.indexOf(item.stage) < targetIdx &&
        item.date &&
        item.date > today
      ) {
        return item;
      }
    }
    return null;
  }

  function handleDrop(e: React.DragEvent, targetStage: Stage) {
    if (readOnly) return;
    e.preventDefault();
    setDragOverStage(null);
    const ticketId = e.dataTransfer.getData("text/plain") || draggedTicketId;
    if (!ticketId) return;

    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket || ticket.currentStage === targetStage) return;

    const fromIndex = STAGES.indexOf(ticket.currentStage);
    const toIndex = STAGES.indexOf(targetStage);
    const isBackward = toIndex < fromIndex;
    const isForward = toIndex > fromIndex;
    const today = getTodayString();

    const isExplicitDateStage =
      targetStage === "Release from KSL" ||
      targetStage === "Projected to Go Live";

    const futurePreceding = isForward
      ? getPrecedingFutureMilestone(ticket, targetStage, today)
      : null;
    const requiresExplicitDate = Boolean(
      isExplicitDateStage || futurePreceding,
    );

    let initialDate = today;
    if (targetStage === "Release from KSL") {
      initialDate =
        ticket.kslReleaseDate && ticket.kslReleaseDate >= today
          ? ticket.kslReleaseDate
          : today;
    } else if (targetStage === "Projected to Go Live") {
      initialDate =
        ticket.goLiveDate && ticket.goLiveDate >= today
          ? ticket.goLiveDate
          : today;
    } else if (futurePreceding) {
      initialDate = futurePreceding.date;
    }

    let error = "";
    const violatingPreceding = getLatestPrecedingDate(
      ticket,
      targetStage,
      initialDate,
    );
    if (violatingPreceding) {
      error = `Selected date (${initialDate}) cannot be earlier than preceding stage ${violatingPreceding.label} (${violatingPreceding.date}).`;
    }

    let futurePrecedingWarning = "";
    if (futurePreceding) {
      futurePrecedingWarning = `Notice: Preceding stage "${futurePreceding.label}" has a future date (${futurePreceding.date}). Please confirm or provide a compliant stage date.`;
    }

    let clearedStagesNotice = "";
    if (isBackward) {
      const proceedingStages: string[] = [];
      const targetOrder = STAGES.indexOf(targetStage);

      if (
        targetOrder < STAGES.indexOf("Live") &&
        ticket.currentStage === "Live"
      )
        proceedingStages.push("Live");
      if (targetOrder < STAGES.indexOf("UAT") && ticket.uatDate)
        proceedingStages.push("UAT");
      if (targetOrder < STAGES.indexOf("QA Completion") && ticket.qaDate)
        proceedingStages.push("QA Completion");
      if (targetOrder < STAGES.indexOf("QA Start") && ticket.qaStartDate)
        proceedingStages.push("QA Start");
      if (targetOrder < STAGES.indexOf("Staging") && ticket.stagingDate)
        proceedingStages.push("Staging");
      if (
        targetOrder < STAGES.indexOf("Release from KSL") &&
        ticket.kslReleaseDate
      )
        proceedingStages.push("Release from KSL");
      if (
        targetOrder < STAGES.indexOf("Commercial Approval") &&
        ticket.commercialApprovalLog.length > 0
      )
        proceedingStages.push("Commercial Approval");
      if (
        targetOrder < STAGES.indexOf("BRD Approval") &&
        ticket.brdApprovalDate
      )
        proceedingStages.push("BRD Approval");
      if (
        targetOrder < STAGES.indexOf("BRD Drafting") &&
        ticket.brdCreationDate
      )
        proceedingStages.push("BRD Creation");

      if (proceedingStages.length > 0) {
        clearedStagesNotice = `Reverting will reset dates for succeeding stages: ${proceedingStages.join(", ")} (projected go-live date will be preserved).`;
      }
    }

    setPendingMove({
      ticket,
      fromStage: ticket.currentStage,
      toStage: targetStage,
      isForward,
      isBackward,
      commercialStatus: "Sent",
      commercialNote: "",
      targetStageDate: initialDate,
      requiresExplicitDate,
      clearedStagesNotice,
      futurePrecedingWarning,
      error,
    });
  }

  function handleStageDateChange(newDate: string) {
    if (!pendingMove || readOnly) return;
    let error = "";
    if (!newDate) {
      error = "A valid stage date is required.";
    } else {
      const violating = getLatestPrecedingDate(
        pendingMove.ticket,
        pendingMove.toStage,
        newDate,
      );
      if (violating) {
        error = `Date (${newDate}) cannot be earlier than ${violating.label} (${violating.date}).`;
      }
    }

    setPendingMove({
      ...pendingMove,
      targetStageDate: newDate,
      error,
    });
  }

  function applyStageMove() {
    if (!pendingMove || pendingMove.error || readOnly) return;
    const {
      ticket,
      toStage,
      isBackward,
      commercialStatus,
      commercialNote,
      targetStageDate,
    } = pendingMove;
    const today = getTodayString();
    const effectiveDate = pendingMove.requiresExplicitDate
      ? targetStageDate
      : today;

    const preservedProjectedGoLive =
      ticket.goLiveDate && ticket.goLiveDate >= today ? ticket.goLiveDate : "";

    const updated: Ticket = {
      ...ticket,
      currentStage: toStage,
      stageOverride: true,
    };

    if (isBackward) {
      const targetIdx = STAGES.indexOf(toStage);

      if (targetIdx < STAGES.indexOf("Live")) {
        updated.goLiveDate = preservedProjectedGoLive;
      }
      if (targetIdx < STAGES.indexOf("UAT")) {
        updated.uatDate = "";
      }
      if (targetIdx < STAGES.indexOf("QA Completion")) {
        updated.qaDate = "";
      }
      if (targetIdx < STAGES.indexOf("QA Start")) {
        updated.qaStartDate = "";
      }
      if (targetIdx < STAGES.indexOf("Staging")) {
        updated.stagingDate = "";
      }
      if (targetIdx < STAGES.indexOf("Release from KSL")) {
        updated.kslReleaseDate = "";
      }
      if (targetIdx < STAGES.indexOf("Commercial Approval")) {
        updated.commercialApprovalLog = [];
      }
      if (targetIdx < STAGES.indexOf("BRD Approval")) {
        updated.brdApprovalDate = "";
      }
      if (targetIdx < STAGES.indexOf("BRD Drafting")) {
        updated.brdCreationDate = "";
      }
    }

    switch (toStage) {
      case "Concept":
        updated.conceptNoteDate = effectiveDate;
        break;
      case "BRD Drafting":
        updated.brdCreationDate = effectiveDate;
        break;
      case "BRD Approval":
        updated.brdApprovalDate = effectiveDate;
        break;
      case "Commercial Approval": {
        const newEntry: CommercialEntry = {
          id: newId(),
          date: effectiveDate,
          status: commercialStatus,
          note: commercialNote.trim() || undefined,
        };
        updated.commercialApprovalLog = [
          ...(updated.commercialApprovalLog || []),
          newEntry,
        ];
        break;
      }
      case "Release from KSL":
        updated.kslReleaseDate = effectiveDate;
        break;
      case "Staging":
        updated.stagingDate = effectiveDate;
        break;
      case "QA Start":
        updated.qaStartDate = effectiveDate;
        break;
      case "QA Completion":
        updated.qaDate = effectiveDate;
        break;
      case "UAT":
        updated.uatDate = effectiveDate;
        break;
      case "Projected to Go Live":
        updated.goLiveDate = effectiveDate;
        break;
      case "Live":
        updated.goLiveDate = effectiveDate;
        break;
    }

    onUpdateTicket(updated);
    setPendingMove(null);
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full h-full overflow-hidden bg-slate-50 dark:bg-zinc-950">
      {/* Executive Portfolio Summary Bar */}
      <div className="flex-shrink-0 px-3 sm:px-4 py-2 border-b border-slate-200/80 dark:border-white/8 bg-white dark:bg-zinc-950 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-200">
            Delivery Pipeline
          </span>
          <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full tabular-nums">
            {tickets.length} {tickets.length === 1 ? "initiative" : "initiatives"}
          </span>
        </div>

        <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-zinc-500">
          {readOnly
            ? "Select any initiative to inspect milestones"
            : "Drag initiatives across stages to update lifecycle status"}
        </span>
      </div>

      {/* Equal-width Kanban Columns */}
      <div className="flex-1 min-h-0 grid grid-flow-col auto-cols-[minmax(0,1fr)] gap-1.5 px-2 py-2 w-full overflow-hidden">
        {STAGES.map((stage) => {
          const meta = STAGE_META[stage];
          const cards = tickets
            .filter((t) => t.currentStage === stage)
            .sort((a, b) => {
              const rawA = a.conceptNoteDate?.trim() || "";
              const rawB = b.conceptNoteDate?.trim() || "";

              const hasDateA = rawA !== "" && rawA.toUpperCase() !== "N/A";
              const hasDateB = rawB !== "" && rawB.toUpperCase() !== "N/A";

              if (hasDateA && !hasDateB) return -1;
              if (!hasDateA && hasDateB) return 1;
              if (!hasDateA && !hasDateB) {
                return (b.ticketId || "").localeCompare(
                  a.ticketId || "",
                  undefined,
                  {
                    numeric: true,
                  },
                );
              }

              if (rawA !== rawB) {
                return rawB.localeCompare(rawA);
              }

              return (b.ticketId || "").localeCompare(
                a.ticketId || "",
                undefined,
                {
                  numeric: true,
                },
              );
            });
          const isOver = dragOverStage === stage;

          return (
            <div
              key={stage}
              onDragOver={
                !readOnly ? (e) => handleDragOver(e, stage) : undefined
              }
              onDragLeave={!readOnly ? handleDragLeave : undefined}
              onDrop={!readOnly ? (e) => handleDrop(e, stage) : undefined}
              className={`flex flex-col min-w-0 w-full h-full rounded-xl border transition-all duration-150 overflow-hidden ${
                isOver && !readOnly
                  ? "bg-orange-500/8 border-dashed border-orange-500/60 dark:border-orange-400/50 ring-2 ring-orange-500/15"
                  : "bg-slate-100/80 dark:bg-zinc-900/50 border-slate-200/80 dark:border-white/8"
              }`}
            >
              {/* Stage-Tinted Column Header */}
              <div className={`${meta.badgeBg} shrink-0 border-b border-slate-200/70 dark:border-white/10`}>
                <div className="flex items-center justify-between px-2 py-2 bg-white/55 dark:bg-zinc-900/65 gap-1">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      className={`inline-flex rounded-full h-1.5 w-1.5 shrink-0 ${meta.dotColor}`}
                    />
                    <span
                      className={`text-[9.5px] font-bold uppercase tracking-tight truncate leading-none ${meta.badgeText}`}
                      title={stage}
                    >
                      {stage}
                    </span>
                  </div>
                  <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-white/90 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200/60 dark:border-white/10 tabular-nums shrink-0 shadow-2xs">
                    {cards.length}
                  </span>
                </div>
              </div>

              {/* Cards Container */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-1.5 space-y-1.5 scrollbar-thin">
                {cards.length === 0 && (
                  <div className="h-20 flex items-center justify-center rounded-lg border border-dashed border-slate-200/80 dark:border-white/8 text-slate-400 dark:text-zinc-600 text-[9.5px] font-medium">
                    No initiatives
                  </div>
                )}
                {cards.map((t) => (
                  <BoardCard
                    key={t.id}
                    t={t}
                    meta={meta}
                    readOnly={readOnly}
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

      {/* Stage Transition Confirmation Modal */}
      {!readOnly && pendingMove && (
        <div
          onClick={() => setPendingMove(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 sm:p-5 overflow-hidden cursor-default max-h-[88dvh] flex flex-col"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2 shrink-0">
              {pendingMove.error ? (
                <span className="text-red-500">Invalid Transition</span>
              ) : pendingMove.isBackward ? (
                <span className="text-amber-500">Reverting Stage</span>
              ) : (
                <span className="text-blue-600 dark:text-blue-400">
                  Advancing Stage
                </span>
              )}
            </h3>

            <div className="flex-1 overflow-y-auto pr-1">
              <p className="text-xs text-slate-600 dark:text-zinc-300 mb-3">
                Move{" "}
                <span className="font-mono font-bold">
                  {pendingMove.ticket.ticketId}
                </span>{" "}
                from{" "}
                <span className="font-semibold text-slate-800 dark:text-white">
                  {pendingMove.fromStage}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-slate-800 dark:text-white">
                  {pendingMove.toStage}
                </span>
                ?
              </p>

              {pendingMove.clearedStagesNotice && (
                <div className="bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-300 dark:border-amber-700/50 mb-3 text-xs text-amber-800 dark:text-amber-300">
                  {pendingMove.clearedStagesNotice}
                </div>
              )}

              {pendingMove.futurePrecedingWarning && (
                <div className="bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-300 dark:border-amber-700/50 mb-3 text-xs text-amber-800 dark:text-amber-300">
                  {pendingMove.futurePrecedingWarning}
                </div>
              )}

              {pendingMove.error && (
                <div className="bg-red-50 dark:bg-red-950/40 p-2.5 rounded-lg border border-red-200 dark:border-red-800/50 mb-3 text-xs text-red-700 dark:text-red-300">
                  {pendingMove.error}
                </div>
              )}

              {pendingMove.requiresExplicitDate ? (
                <div className="mb-3 bg-fuchsia-500/10 border border-fuchsia-500/20 p-3 rounded-xl space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider">
                    Target Date for {pendingMove.toStage}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    min="1900-01-01"
                    max="2099-12-31"
                    value={pendingMove.targetStageDate}
                    onChange={(e) => handleStageDateChange(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-800 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                  />
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                    {pendingMove.toStage === "Release from KSL"
                      ? "Specify the planned or actual date for release delivery from KSL."
                      : "Specify the designated date for this milestone transition."}
                  </p>
                </div>
              ) : (
                !pendingMove.error && (
                  <div className="bg-slate-50 dark:bg-zinc-800/60 p-2.5 rounded-lg border border-slate-200 dark:border-white/5 mb-3 text-xs text-slate-600 dark:text-zinc-400">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Date Action:{" "}
                    </span>
                    {pendingMove.toStage === "Commercial Approval" ? (
                      <span>
                        Appends a new entry to the Commercial Approval Log dated{" "}
                        <b>today ({getTodayString()})</b>.
                      </span>
                    ) : (
                      <span>
                        Updates the <b>{pendingMove.toStage}</b> date to{" "}
                        <b>today ({getTodayString()})</b>.
                      </span>
                    )}
                  </div>
                )
              )}

              {!pendingMove.error &&
                pendingMove.toStage === "Commercial Approval" && (
                  <div className="mb-3 space-y-2.5 bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                        Select Commercial Status
                      </label>
                      <select
                        value={pendingMove.commercialStatus}
                        onChange={(e) =>
                          setPendingMove({
                            ...pendingMove,
                            commercialStatus: e.target
                              .value as CommercialStatus,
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
                          setPendingMove({
                            ...pendingMove,
                            commercialNote: e.target.value,
                          })
                        }
                        className="w-full bg-white dark:bg-zinc-800 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/8 mt-2 shrink-0">
              <button
                onClick={() => setPendingMove(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={applyStageMove}
                disabled={
                  !!pendingMove.error ||
                  (pendingMove.requiresExplicitDate &&
                    !pendingMove.targetStageDate)
                }
                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white transition-colors shadow-sm cursor-pointer"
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