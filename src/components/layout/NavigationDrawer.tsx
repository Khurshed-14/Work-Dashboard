import type { Dispatch, RefObject, SetStateAction } from "react";
import type { NavItem, Tab } from "@/app/navigation";

interface NavigationDrawerProps {
  showNavDrawer: boolean;
  setShowNavDrawer: Dispatch<SetStateAction<boolean>>;
  visibleNavItems: NavItem[];
  tab: Tab;
  setTab: Dispatch<SetStateAction<Tab>>;
  isViewer: boolean;
  importRef: RefObject<HTMLInputElement | null>;
  userEmail: string;
  openExportModal: () => void;
  setShowChangePassword: Dispatch<SetStateAction<boolean>>;
  handleLogout: () => void;
}

export default function NavigationDrawer({
  showNavDrawer,
  setShowNavDrawer,
  visibleNavItems,
  tab,
  setTab,
  isViewer,
  importRef,
  userEmail,
  openExportModal,
  setShowChangePassword,
  handleLogout,
}: NavigationDrawerProps) {
  return (
      <div
        onClick={() => setShowNavDrawer(false)}
        aria-hidden={!showNavDrawer}
        className={`fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 cursor-pointer transition-opacity duration-200 ease-out will-change-[opacity] ${
          showNavDrawer
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-72 sm:w-80 h-full bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-white/10 shadow-2xl flex flex-col p-4 sm:p-5 overflow-y-auto cursor-default transform-gpu will-change-transform transition-transform duration-200 ease-out ${
            showNavDrawer ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 dark:border-white/8 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-white-600 flex items-center justify-center shadow-sm shadow-orange-600/30 overflow-hidden p-1 flex-shrink-0">
                <img
                  src="/n-logo.svg"
                  alt="Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-none">
                  Navigation
                </h2>
                <span className="text-[10px] text-slate-500 dark:text-zinc-500">
                  SPD Tracker Views
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowNavDrawer(false)}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors text-base cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="space-y-1 sm:space-y-1.5 flex-1 py-1">
            {visibleNavItems.map(({ key, label, icon, description }) => {
              const isActive = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => {
                    setTab(key);
                    setShowNavDrawer(false);
                  }}
                  className={`w-full text-left p-2.5 sm:p-3 rounded-xl border transition-colors flex items-start gap-2.5 sm:gap-3 group cursor-pointer ${
                    isActive
                      ? "bg-orange-50 dark:bg-orange-950/40 border-orange-500/40 text-orange-950 dark:text-orange-200 shadow-xs"
                      : "bg-white dark:bg-zinc-900/50 hover:bg-slate-50 dark:hover:bg-zinc-800/80 border-transparent hover:border-slate-200 dark:hover:border-white/8 text-slate-700 dark:text-zinc-300"
                  }`}
                >
                  <div
                    className={`w-7 sm:w-8 h-7 sm:h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0 transition-colors ${
                      isActive
                        ? "bg-orange-600 text-white shadow-xs shadow-orange-600/30"
                        : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 group-hover:bg-slate-200 dark:group-hover:bg-zinc-700"
                    }`}
                  >
                    {icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold leading-snug ${isActive ? "text-orange-600 dark:text-orange-400" : "text-slate-900 dark:text-white"}`}
                      >
                        {label}
                      </span>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-600 dark:bg-orange-400" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                      {description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Actions */}
          <div className="sm:hidden pt-2 border-t border-slate-100 dark:border-white/8 space-y-1.5">
            <button
              onClick={() => {
                setShowNavDrawer(false);
                openExportModal();
              }}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
            >
              <span>📥</span>
              <span>Export Tickets to Excel</span>
            </button>

            {!isViewer && (
              <button
                onClick={() => {
                  setShowNavDrawer(false);
                  importRef.current?.click();
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
              >
                <span>📤</span>
                <span>Import Spreadsheet</span>
              </button>
            )}
          </div>

          {/* Account Info */}
          <div className="pt-3 border-t border-slate-100 dark:border-white/8 mt-2 space-y-2">
            <div className="bg-slate-50 dark:bg-zinc-800/60 p-2.5 sm:p-3 rounded-xl border border-slate-200/80 dark:border-white/5">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <div className="w-7 sm:w-8 h-7 sm:h-8 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center flex-shrink-0 font-bold text-xs">
                  {userEmail ? userEmail.slice(0, 2).toUpperCase() : "U"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-zinc-500 tracking-wider">
                      Signed in
                    </span>
                    {isViewer && (
                      <span className="text-[9px] font-semibold uppercase px-1.5 py-0.2 bg-slate-200 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300 rounded">
                        Viewer
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate mt-0.5">
                    {userEmail || "User Account"}
                  </p>
                </div>
              </div>
            </div>

            {!isViewer && (
              <button
                onClick={() => {
                  setShowNavDrawer(false);
                  setShowChangePassword(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-slate-400 dark:text-zinc-500"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>Change Password</span>
              </button>
            )}

            <button
              onClick={handleLogout}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>


  );
}
