import type { Dispatch, SetStateAction } from "react";
import type { Ticket } from "@/shared/types";
import { EXPORT_AVAILABLE_COLUMNS } from "@/services/ticketSpreadsheetService";

interface TicketExportModalProps {
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>>;
  tickets: Ticket[];
  roadmapCount: number;
  exportScope: "all" | "roadmap" | "selected";
  setExportScope: Dispatch<SetStateAction<"all" | "roadmap" | "selected">>;
  exportSelectedTicketIds: string[];
  setExportSelectedTicketIds: Dispatch<SetStateAction<string[]>>;
  exportSelectedFieldKeys: string[];
  setExportSelectedFieldKeys: Dispatch<SetStateAction<string[]>>;
  exportTicketSearch: string;
  setExportTicketSearch: Dispatch<SetStateAction<string>>;
  exportFilteredTickets: Ticket[];
  onExport: () => void;
}

export default function TicketExportModal({
  isOpen: showExportModal,
  setIsOpen: setShowExportModal,
  tickets,
  roadmapCount,
  exportScope,
  setExportScope,
  exportSelectedTicketIds,
  setExportSelectedTicketIds,
  exportSelectedFieldKeys,
  setExportSelectedFieldKeys,
  exportTicketSearch,
  setExportTicketSearch,
  exportFilteredTickets,
  onExport: handlePerformExport,
}: TicketExportModalProps) {
  return (
    <>
      {showExportModal && (
        <div
          onClick={() => setShowExportModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 sm:p-6 overflow-hidden cursor-default max-h-[90dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/8 mb-3 sm:mb-4 flex-shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-9 sm:w-10 h-9 sm:10 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center text-lg flex-shrink-0">
                  📥
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Export Tickets to Excel
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400">
                    Choose which tickets and fields to include. The <b>SL</b>{" "}
                    serial column is always placed first.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 sm:space-y-5 pr-1 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-2">
                  1. Choose Which Tickets to Export
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setExportScope("all")}
                    className={`py-2 px-3 rounded-xl border text-left font-semibold transition-all cursor-pointer ${
                      exportScope === "all"
                        ? "bg-orange-50 dark:bg-orange-950/40 border-orange-500 text-orange-900 dark:text-orange-200 shadow-xs"
                        : "bg-slate-50 dark:bg-zinc-800/60 border-slate-200 dark:border-white/5 text-slate-700 dark:text-zinc-300 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>All Tickets</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {tickets.length}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExportScope("roadmap")}
                    className={`py-2 px-3 rounded-xl border text-left font-semibold transition-all cursor-pointer ${
                      exportScope === "roadmap"
                        ? "bg-orange-50 dark:bg-orange-950/40 border-orange-500 text-orange-900 dark:text-orange-200 shadow-xs"
                        : "bg-slate-50 dark:bg-zinc-800/60 border-slate-200 dark:border-white/5 text-slate-700 dark:text-zinc-300 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>Roadmap Only</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {roadmapCount}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExportScope("selected")}
                    className={`py-2 px-3 rounded-xl border text-left font-semibold transition-all cursor-pointer ${
                      exportScope === "selected"
                        ? "bg-orange-50 dark:bg-orange-950/40 border-orange-500 text-orange-900 dark:text-orange-200 shadow-xs"
                        : "bg-slate-50 dark:bg-zinc-800/60 border-slate-200 dark:border-white/5 text-slate-700 dark:text-zinc-300 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>Select Specific</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {exportSelectedTicketIds.length} selected
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {exportScope === "selected" && (
                <div className="bg-slate-50 dark:bg-zinc-800/50 p-3 rounded-xl border border-slate-200 dark:border-white/8 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <input
                      type="text"
                      placeholder="Search ticket ID or title…"
                      value={exportTicketSearch}
                      onChange={(e) => setExportTicketSearch(e.target.value)}
                      className="w-full sm:flex-1 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:border-orange-500"
                    />
                    <div className="flex items-center gap-1.5 justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setExportSelectedTicketIds(tickets.map((t) => t.id))
                        }
                        className="px-2 py-1 rounded bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold hover:bg-slate-300 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportSelectedTicketIds([])}
                        className="px-2 py-1 rounded bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold hover:bg-slate-300 cursor-pointer"
                      >
                        Deselect All
                      </button>
                    </div>
                  </div>

                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 border border-slate-200 dark:border-white/5 rounded-lg bg-white dark:bg-zinc-900">
                    {exportFilteredTickets.length === 0 ? (
                      <div className="p-3 text-center text-slate-400 text-xs">
                        No tickets match search.
                      </div>
                    ) : (
                      exportFilteredTickets.map((t) => {
                        const isChecked = exportSelectedTicketIds.includes(
                          t.id,
                        );
                        return (
                          <label
                            key={t.id}
                            className="flex items-center gap-2 p-2 hover:bg-slate-50 dark:hover:bg-zinc-800/60 cursor-pointer transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setExportSelectedTicketIds((prev) => [
                                    ...prev,
                                    t.id,
                                  ]);
                                } else {
                                  setExportSelectedTicketIds((prev) =>
                                    prev.filter((id) => id !== t.id),
                                  );
                                }
                              }}
                              className="accent-orange-600 rounded"
                            />
                            <span className="font-mono font-bold text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                              {t.ticketId}
                            </span>
                            <span className="text-slate-800 dark:text-zinc-200 truncate flex-1 font-medium">
                              {t.title}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                    2. Choose Fields to Include
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExportSelectedFieldKeys(
                          EXPORT_AVAILABLE_COLUMNS.map((c) => c.key),
                        )
                      }
                      className="text-[11px] text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300 dark:text-zinc-600">·</span>
                    <button
                      type="button"
                      onClick={() => setExportSelectedFieldKeys([])}
                      className="text-[11px] text-slate-500 dark:text-zinc-400 font-semibold hover:underline cursor-pointer"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {EXPORT_AVAILABLE_COLUMNS.map((col) => {
                    const isChecked = exportSelectedFieldKeys.includes(col.key);
                    return (
                      <label
                        key={col.key}
                        className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer select-none transition-colors ${
                          isChecked
                            ? "bg-white dark:bg-zinc-800 border-orange-500/40 text-slate-900 dark:text-white"
                            : "bg-slate-50 dark:bg-zinc-900/60 border-slate-200 dark:border-white/5 text-slate-500 dark:text-zinc-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setExportSelectedFieldKeys((prev) => [
                                ...prev,
                                col.key,
                              ]);
                            } else {
                              setExportSelectedFieldKeys((prev) =>
                                prev.filter((k) => k !== col.key),
                              );
                            }
                          }}
                          className="accent-orange-600 rounded"
                        />
                        <span className="truncate">{col.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 sm:pt-4 border-t border-slate-100 dark:border-white/8 mt-3 sm:mt-4 flex-shrink-0">
              <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 font-medium truncate max-w-[150px] sm:max-w-none">
                {exportScope === "all"
                  ? `${tickets.length} tickets`
                  : exportScope === "roadmap"
                    ? `${roadmapCount} tickets`
                    : `${exportSelectedTicketIds.length} tickets`}{" "}
                · {exportSelectedFieldKeys.length + 1} columns
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePerformExport}
                  disabled={
                    exportSelectedFieldKeys.length === 0 ||
                    (exportScope === "selected" &&
                      exportSelectedTicketIds.length === 0)
                  }
                  className="px-4 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white transition-all shadow-sm shadow-orange-600/30 cursor-pointer"
                >
                  Download Excel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
