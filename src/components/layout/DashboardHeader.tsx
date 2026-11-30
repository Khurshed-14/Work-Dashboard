import type { ChangeEvent, Dispatch, RefObject, SetStateAction } from "react";
import type { AppConfig } from "@/services/configService";
import type { Ticket } from "@/shared/types";
import { getTodayString } from "@/shared/utils";
import type { NavItem, Tab } from "@/app/navigation";
import type { DuePromptState } from "@/app/types";

interface DashboardHeaderProps {
  currentTabMeta: NavItem;
  tab: Tab;
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  isViewer: boolean;
  roadmapOnlyFilter: boolean;
  setRoadmapOnlyFilter: Dispatch<SetStateAction<boolean>>;
  roadmapCount: number;
  setShowClearRoadmapConfirm: Dispatch<SetStateAction<boolean>>;
  appConfig: AppConfig;
  isSyncingJira: boolean;
  handleSyncRecentJira: () => void;
  notifDropdownRef: RefObject<HTMLDivElement | null>;
  showNotificationPopover: boolean;
  setShowNotificationPopover: Dispatch<SetStateAction<boolean>>;
  duePrompts: DuePromptState[];
  handleDismissPrompt: (key: string) => void;
  reschedulingKey: string | null;
  rescheduleDate: string;
  setReschedulingKey: Dispatch<SetStateAction<string | null>>;
  setRescheduleDate: Dispatch<SetStateAction<string>>;
  handleSaveReschedule: (prompt: DuePromptState) => void;
  handleConfirmPromptSuccess: (prompt: DuePromptState) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  openExportModal: () => void;
  importRef: RefObject<HTMLInputElement | null>;
  handleImportFile: (event: ChangeEvent<HTMLInputElement>) => void;
  setEditingTicket: Dispatch<SetStateAction<Ticket | null | undefined>>;
  setShowNavDrawer: Dispatch<SetStateAction<boolean>>;
}

export default function DashboardHeader({
  currentTabMeta,
  tab,
  search,
  setSearch,
  isViewer,
  roadmapOnlyFilter,
  setRoadmapOnlyFilter,
  roadmapCount,
  setShowClearRoadmapConfirm,
  appConfig,
  isSyncingJira,
  handleSyncRecentJira,
  notifDropdownRef,
  showNotificationPopover,
  setShowNotificationPopover,
  duePrompts,
  handleDismissPrompt,
  reschedulingKey,
  rescheduleDate,
  setReschedulingKey,
  setRescheduleDate,
  handleSaveReschedule,
  handleConfirmPromptSuccess,
  theme,
  toggleTheme,
  openExportModal,
  importRef,
  handleImportFile,
  setEditingTicket,
  setShowNavDrawer,
}: DashboardHeaderProps) {
  return (
      <header className="flex-shrink-0 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-950 z-40">
        <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 h-13">
          {/* Left section */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setShowNavDrawer(true)}
              aria-label="Open navigation menu"
              title="Menu"
              className="p-1.5 sm:p-2 -ml-1 rounded-xl text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200/80 dark:border-white/8 transition-colors flex items-center justify-center flex-shrink-0 cursor-pointer"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <line x1="3" y1="5" x2="17" y2="5" />
                <line x1="3" y1="10" x2="17" y2="10" />
                <line x1="3" y1="15" x2="17" y2="15" />
              </svg>
            </button>

            {/* Brand Identity */}
            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
              <div className="w-6 h-6 rounded-md bg-orange-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-orange-600/30">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <rect
                    x="1"
                    y="1"
                    width="4"
                    height="4"
                    rx="0.8"
                    fill="white"
                    opacity="0.95"
                  />
                  <rect
                    x="7"
                    y="1"
                    width="4"
                    height="4"
                    rx="0.8"
                    fill="white"
                    opacity="0.65"
                  />
                  <rect
                    x="1"
                    y="7"
                    width="4"
                    height="4"
                    rx="0.8"
                    fill="white"
                    opacity="0.65"
                  />
                  <rect
                    x="7"
                    y="7"
                    width="4"
                    height="4"
                    rx="0.8"
                    fill="white"
                    opacity="0.35"
                  />
                </svg>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                    NGN Board
                  </span>
                  {isViewer && (
                    <span className="text-[9px] font-semibold tracking-wider uppercase px-1 py-0.2 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 rounded">
                      Viewer
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-500 dark:text-zinc-400 block leading-tight">
                  SPD Tracker
                </span>
              </div>
            </div>

            <div className="h-4 w-px bg-slate-200 dark:bg-zinc-800 hidden md:block" />

            {/* Active view indicator */}
            <button
              onClick={() => setShowNavDrawer(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-zinc-900 hover:bg-slate-200/80 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 transition-colors group cursor-pointer text-left"
              title="Click to switch view"
            >
              <span className="text-xs opacity-70">{currentTabMeta.icon}</span>
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                {currentTabMeta.label}
              </span>
              <svg
                width="10"
                height="10"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="text-slate-400 group-hover:text-slate-600 dark:group-hover:text-zinc-300 transition-colors ml-0.5"
              >
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
          </div>

          {/* Centered Search Bar */}
          <div className="flex-1 max-w-xs md:max-w-sm lg:max-w-md mx-2 sm:mx-4 hidden sm:flex items-center justify-center">
            {tab !== "master" &&
              tab !== "calendar" &&
              tab !== "records" &&
              tab !== "roadmap" &&
              tab !== "kpi" &&
              tab !== "releases" &&
              tab !== "multigantt" &&
              tab !== "chat" && (
                <div className="relative w-full">
                  <svg
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    className="w-full h-[30px] bg-slate-100/80 dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-xl pl-8.5 pr-7 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/30 transition-all shadow-2xs"
                    placeholder="Search by ticket ID, title, or dates…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300 cursor-pointer p-0.5"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}
          </div>

          {/* Right section: Uncheck All, Roadmap toggle, Jira Sync, Notifications, Theme, Export, Import & New Ticket */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {/* Clear All from Roadmap Button */}
            {!isViewer &&
              (roadmapOnlyFilter || tab === "roadmap") &&
              roadmapCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowClearRoadmapConfirm(true)}
                  title="Remove all tickets from Roadmap"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-900/50 transition-colors shadow-2xs cursor-pointer"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                  <span className="hidden sm:inline">Uncheck All Roadmap</span>
                  <span className="sm:hidden">Uncheck All</span>
                </button>
              )}

            {/* Roadmap Only Toggle */}
            {tab !== "roadmap" &&
              tab !== "kpi" &&
              tab !== "releases" &&
              tab !== "multigantt" &&
              tab !== "chat" && (
                <button
                  onClick={() => setRoadmapOnlyFilter((prev) => !prev)}
                  title="Show only Roadmap-active tickets"
                  className={`cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all shadow-2xs ${
                    roadmapOnlyFilter
                      ? "bg-orange-600 text-white border-orange-600 shadow-sm shadow-orange-600/30"
                      : "bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-orange-500 dark:hover:border-orange-500"
                  }`}
                >
                  <span className="text-[11px]">⚑</span>
                  <span className="hidden xl:inline">Roadmap Only</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                      roadmapOnlyFilter
                        ? "bg-white/20 text-white font-bold"
                        : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"
                    }`}
                  >
                    {roadmapCount}
                  </span>
                </button>
              )}

            {/* Fetch Recent 20 from Jira Button */}
            {appConfig.enable_jira_fetch && !isViewer && (
              <button
                type="button"
                onClick={handleSyncRecentJira}
                disabled={isSyncingJira}
                title="Fetch recent 20 tickets from Jira and set Concept Note Date"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-900/40 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {isSyncingJira ? (
                  <svg
                    className="animate-spin w-3.5 h-3.5 text-blue-600"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="opacity-25"
                    />
                    <path
                      d="M4 12a8 8 0 018-8"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      className="opacity-75"
                    />
                  </svg>
                ) : (
                  <img
                    src="/jira-logo.svg"
                    alt="Jira"
                    className="w-3.5 h-3.5 object-contain flex-shrink-0"
                  />
                )}
                <span className="hidden sm:inline">Fetch</span>
                <span className="sm:hidden">Jira</span>
              </button>
            )}

            {/* Notification Bell Popover (Placed directly to the left of the theme toggle) */}
            <div className="relative" ref={notifDropdownRef}>
              <button
                onClick={() => setShowNotificationPopover((prev) => !prev)}
                aria-label="View notifications"
                title={
                  duePrompts.length > 0
                    ? `${duePrompts.length} milestone date reminder(s)`
                    : "No pending date notifications"
                }
                className={`relative h-[30px] w-[30px] flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-2xs ${
                  showNotificationPopover
                    ? "bg-orange-50 dark:bg-orange-500/15 border-orange-500/50 text-orange-600 dark:text-orange-400 shadow-sm shadow-orange-500/10"
                    : "bg-slate-100/80 dark:bg-zinc-900 hover:bg-slate-200/70 dark:hover:bg-zinc-800 border-slate-200 dark:border-white/10 hover:dark:border-white/20 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {duePrompts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[9px] font-bold bg-rose-600 text-white shadow-xs">
                    {duePrompts.length > 9 ? "9+" : duePrompts.length}
                  </span>
                )}
              </button>

              {/* Notification Popover Dropdown (z-50) */}
              {showNotificationPopover && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/8 bg-slate-50/60 dark:bg-zinc-800/40">
                    <div className="flex items-center gap-2">
                      <span className="text-orange-600 dark:text-orange-400 text-sm">
                        🔔
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Milestone Date Updates
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300">
                      {duePrompts.length} pending
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 p-2 space-y-2">
                    {duePrompts.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 dark:text-zinc-500">
                        <div className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-2 text-base font-bold">
                          ✓
                        </div>
                        <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                          All caught up!
                        </p>
                        <p className="text-[11px] mt-0.5">
                          No milestones have overdue target dates.
                        </p>
                      </div>
                    ) : (
                      duePrompts.map((p) => {
                        const isReschedulingThis = reschedulingKey === p.key;

                        return (
                          <div
                            key={p.key}
                            className="p-3 rounded-xl bg-slate-50/80 dark:bg-zinc-800/50 border border-slate-200/80 dark:border-white/5 flex flex-col gap-2"
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div>
                                <span className="font-mono text-[11px] font-bold text-orange-600 dark:text-orange-400 block">
                                  {p.ticket.ticketId}
                                </span>
                                <h5 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                  {p.titleText}
                                </h5>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDismissPrompt(p.key)}
                                title="Dismiss / Remind later"
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 p-0.5 text-xs rounded hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>

                            <p className="text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-2">
                              <span className="font-medium text-slate-800 dark:text-zinc-200">
                                {p.ticket.title}
                              </span>{" "}
                              target for{" "}
                              <b className="font-semibold text-slate-800 dark:text-zinc-200">
                                {p.stageName}
                              </b>{" "}
                              was{" "}
                              <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                {p.dueDate}
                              </span>
                              .
                            </p>

                            {isReschedulingThis ? (
                              <div className="bg-white dark:bg-zinc-900 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 space-y-2 mt-1">
                                <label className="block text-[10px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                                  New Target Date
                                </label>
                                <input
                                  type="date"
                                  min="1900-01-01"
                                  max="2099-12-31"
                                  value={rescheduleDate}
                                  onChange={(e) =>
                                    setRescheduleDate(e.target.value)
                                  }
                                  className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-300 dark:border-white/10 rounded px-2 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                                />
                                <div className="flex justify-end gap-1.5 pt-1">
                                  <button
                                    onClick={() => setReschedulingKey(null)}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                                  >
                                    Back
                                  </button>
                                  <button
                                    onClick={() => handleSaveReschedule(p)}
                                    disabled={!rescheduleDate}
                                    className="px-2.5 py-1 bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white rounded text-[11px] font-semibold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 pt-1">
                                <button
                                  onClick={() => handleConfirmPromptSuccess(p)}
                                  className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg shadow-2xs transition-colors text-center cursor-pointer"
                                >
                                  ✓ {p.confirmText}
                                </button>
                                <button
                                  onClick={() => {
                                    setReschedulingKey(p.key);
                                    setRescheduleDate(
                                      p.dueDate || getTodayString(),
                                    );
                                  }}
                                  className="py-1.5 px-2.5 bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                                >
                                  Reschedule
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="h-[30px] w-[30px] flex items-center justify-center rounded-xl bg-slate-100/80 dark:bg-zinc-900 hover:bg-slate-200/70 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/10 hover:dark:border-white/20 text-slate-600 dark:text-amber-400 hover:text-slate-900 dark:hover:text-amber-300 transition-all cursor-pointer shadow-2xs"
            >
              {theme === "dark" ? (
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="5" />
                  <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                </svg>
              ) : (
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            {/* Export & Import */}
            <button
              onClick={openExportModal}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-100/80 dark:bg-zinc-900 hover:bg-slate-200/70 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/10 hover:dark:border-white/20 transition-all cursor-pointer shadow-2xs"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-slate-500 dark:text-zinc-400"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Export</span>
            </button>

            {!isViewer && (
              <>
                <button
                  onClick={() => importRef.current?.click()}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-100/80 dark:bg-zinc-900 hover:bg-slate-200/70 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/10 hover:dark:border-white/20 transition-all cursor-pointer shadow-2xs"
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-slate-500 dark:text-zinc-400"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span>Import</span>
                </button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </>
            )}

            {!isViewer && (
              <button
                onClick={() => setEditingTicket(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 active:scale-95 transition-all text-xs font-semibold text-white shadow-sm shadow-orange-600/25 flex-shrink-0 cursor-pointer"
              >
                <span className="text-sm leading-none font-bold">+</span>
                <span className="hidden sm:inline">New Ticket</span>
              </button>
            )}
          </div>
        </div>
      </header>
  );
}
