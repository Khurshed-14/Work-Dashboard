import type { Dispatch, SetStateAction } from "react";
import ChangePasswordModal from "@/components/auth/ChangePasswordModal";
import TicketGantt from "@/components/tickets/TicketGantt";
import TicketExportModal from "@/components/tickets/TicketExportModal";
import TicketModal from "@/components/tickets/TicketModal";
import type { JiraSyncResult } from "@/app/types";
import type { Ticket } from "@/shared/types";

interface DashboardOverlaysProps {
  editingTicket: Ticket | null | undefined;
  setEditingTicket: Dispatch<SetStateAction<Ticket | null | undefined>>;
  tickets: Ticket[];
  isViewer: boolean;
  showJiraHistory: boolean;
  onSaveTicket: (ticket: Ticket) => void;
  onDeleteTicket: (id: string) => void;
  ganttTicket: Ticket | null;
  setGanttTicket: Dispatch<SetStateAction<Ticket | null>>;
  showChangePassword: boolean;
  setShowChangePassword: Dispatch<SetStateAction<boolean>>;
  showClearConfirm: boolean;
  setShowClearConfirm: Dispatch<SetStateAction<boolean>>;
  onClearAll: () => void;
  showClearRoadmapConfirm: boolean;
  setShowClearRoadmapConfirm: Dispatch<SetStateAction<boolean>>;
  roadmapCount: number;
  onClearRoadmap: () => void;
  jiraSyncResult: JiraSyncResult | null;
  showExportModal: boolean;
  setShowExportModal: Dispatch<SetStateAction<boolean>>;
  exportScope: "all" | "roadmap" | "selected";
  setExportScope: Dispatch<SetStateAction<"all" | "roadmap" | "selected">>;
  exportSelectedTicketIds: string[];
  setExportSelectedTicketIds: Dispatch<SetStateAction<string[]>>;
  exportSelectedFieldKeys: string[];
  setExportSelectedFieldKeys: Dispatch<SetStateAction<string[]>>;
  exportTicketSearch: string;
  setExportTicketSearch: Dispatch<SetStateAction<string>>;
  exportFilteredTickets: Ticket[];
  onExportTickets: () => void;
}

export default function DashboardOverlays({
  editingTicket,
  setEditingTicket,
  tickets,
  isViewer,
  showJiraHistory,
  onSaveTicket,
  onDeleteTicket,
  ganttTicket,
  setGanttTicket,
  showChangePassword,
  setShowChangePassword,
  showClearConfirm,
  setShowClearConfirm,
  onClearAll,
  showClearRoadmapConfirm,
  setShowClearRoadmapConfirm,
  roadmapCount,
  onClearRoadmap,
  jiraSyncResult,
  showExportModal,
  setShowExportModal,
  exportScope,
  setExportScope,
  exportSelectedTicketIds,
  setExportSelectedTicketIds,
  exportSelectedFieldKeys,
  setExportSelectedFieldKeys,
  exportTicketSearch,
  setExportTicketSearch,
  exportFilteredTickets,
  onExportTickets,
}: DashboardOverlaysProps) {
  return (
    <>
      {/* Ticket modal */}
      {editingTicket !== undefined && (
        <TicketModal
          ticket={editingTicket}
          existingTickets={tickets}
          readOnly={isViewer}
          showJiraHistory={showJiraHistory}
          onSave={onSaveTicket}
          onDelete={onDeleteTicket}
          onClose={() => setEditingTicket(undefined)}
        />
      )}

      {/* Solo Gantt modal */}
      {ganttTicket && (
        <div
          onClick={() => setGanttTicket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden cursor-default max-h-[94dvh] animate-in zoom-in-95 duration-150"
          >
            {/* Compact Executive Modal Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-slate-200/80 dark:border-white/8 bg-slate-50/70 dark:bg-zinc-900/80 flex-shrink-0">
              <div className="min-w-0 flex-1 flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-mono font-bold text-orange-600 dark:text-orange-400 flex-shrink-0">
                  {ganttTicket.ticketId}
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                  {ganttTicket.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = ganttTicket;
                    setGanttTicket(null);
                    setEditingTicket(target);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-white/10 transition-colors cursor-pointer shadow-2xs"
                >
                  Open Details
                </button>
                <button
                  onClick={() => setGanttTicket(null)}
                  aria-label="Close timeline"
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-400 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-white transition-colors text-lg cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 overflow-y-auto flex-1">
              <TicketGantt ticket={ganttTicket} />
            </div>
          </div>
        </div>
      )}

      <TicketExportModal
        isOpen={showExportModal}
        setIsOpen={setShowExportModal}
        tickets={tickets}
        roadmapCount={roadmapCount}
        exportScope={exportScope}
        setExportScope={setExportScope}
        exportSelectedTicketIds={exportSelectedTicketIds}
        setExportSelectedTicketIds={setExportSelectedTicketIds}
        exportSelectedFieldKeys={exportSelectedFieldKeys}
        setExportSelectedFieldKeys={setExportSelectedFieldKeys}
        exportTicketSearch={exportTicketSearch}
        setExportTicketSearch={setExportTicketSearch}
        exportFilteredTickets={exportFilteredTickets}
        onExport={onExportTickets}
      />

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}

      {/* Delete All Records Confirmation Modal */}
      {!isViewer && showClearConfirm && (
        <div
          onClick={() => setShowClearConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 overflow-hidden cursor-default"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-950/50 flex items-center justify-center text-red-600 dark:text-red-400 flex-shrink-0">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete All Records?
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-5 leading-relaxed">
              Are you sure you want to permanently delete all{" "}
              <b className="text-rose-600 dark:text-rose-400">
                {tickets.length} tickets
              </b>
              ? We strongly recommend exporting your current dataset via the{" "}
              <b>Export</b> button before proceeding.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={onClearAll}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors shadow-sm shadow-rose-600/25 active:scale-[0.98] cursor-pointer"
              >
                Yes, Delete All Records
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All from Roadmap Confirmation Modal */}
      {!isViewer && showClearRoadmapConfirm && (
        <div
          onClick={() => setShowClearRoadmapConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 overflow-hidden cursor-default animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center text-rose-600 dark:text-rose-400 flex-shrink-0 text-lg">
                ⚑
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Clear All from Roadmap?
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {roadmapCount} ticket{roadmapCount !== 1 ? "s" : ""} selected
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-5 leading-relaxed">
              Are you sure you want to remove all{" "}
              <b className="text-rose-600 dark:text-rose-400 font-bold">
                {roadmapCount} tickets
              </b>{" "}
              from the Roadmap? The tickets themselves will remain safely in the
              system, but their Roadmap status will be cleared.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setShowClearRoadmapConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={onClearRoadmap}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors shadow-sm shadow-rose-600/25 active:scale-[0.98] cursor-pointer"
              >
                Yes, Clear Roadmap
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Jira Sync Result Modal */}
      {jiraSyncResult && (
        <div
          onClick={() => window.location.reload()}
          className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 text-center cursor-default animate-in zoom-in-95 duration-150"
          >
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/30 flex items-center justify-center mx-auto mb-3 p-2.5">
              <img
                src="/jira-logo.svg"
                alt="Jira"
                className="w-full h-full object-contain"
              />
            </div>

            <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Jira Sync Complete
            </h4>

            {jiraSyncResult.added === 0 && jiraSyncResult.updated === 0 ? (
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed mb-5">
                All recent 20 tickets from Jira are already in sync. No new
                tickets were added.
              </p>
            ) : (
              <div className="my-4 bg-slate-50 dark:bg-zinc-800/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-white/5 space-y-2.5 text-left text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-zinc-400">
                    New tickets added:
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +{jiraSyncResult.added}
                  </span>
                </div>

                {jiraSyncResult.addedKeys.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-white/5 space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                      Added Tickets:
                    </span>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-0.5">
                      {jiraSyncResult.addedKeys.map((id) => (
                        <span
                          key={id}
                          className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40"
                        >
                          {id}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-all shadow-sm shadow-blue-600/30 active:scale-[0.98] cursor-pointer"
            >
              Refresh Dashboard
            </button>
          </div>
        </div>
      )}
    </>
  );
}
