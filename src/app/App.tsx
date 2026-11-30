import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import DashboardHeader from "@/components/layout/DashboardHeader";
import NavigationDrawer from "@/components/layout/NavigationDrawer";
import DashboardContent from "@/components/layout/DashboardContent";
import useDueMilestones from "@/app/hooks/useDueMilestones";
import DashboardOverlays from "@/components/layout/DashboardOverlays";
import * as XLSX from "xlsx";
import { NAV_CONFIG_MAP, NAV_ITEMS, type Tab } from "@/app/navigation";
import type {
  DuePromptState,
  JiraSyncResult,
  PromptStageType,
} from "@/app/types";
import { parseTicketRows } from "@/services/ticketSpreadsheetService";
import useTicketExport from "@/app/hooks/useTicketExport";
import useTicketActions from "@/app/hooks/useTicketActions";
import type { Ticket } from "@/shared/types";
import LoginPage from "@/components/auth/LoginPage";
import SplashScreen from "@/components/auth/SplashScreen";
import { supabase } from "@/services/supabaseClient";
import { fetchTickets, upsertTicketsBatch, subscribeToTickets } from "@/services/ticketService";
import {
  fetchAppConfig,
  subscribeToAppConfig,
  type AppConfig,
} from "@/services/configService";

const THEME_KEY = "ngn-theme";

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isViewer, setIsViewer] = useState(false);
  const [userEmail, setUserEmail] = useState<string>("");
  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const [appConfig, setAppConfig] = useState<AppConfig>({
    enable_jira_fetch: false,
    show_jira_history: false,
    kpi_point_rate: 10000,
    year_points_overrides: {},
    separate_ticket_ids_by_year: {},
    show_nav_master: false,
    show_nav_home: true,
    show_nav_board: true,
    show_nav_records: true,
    show_nav_roadmap: true,
    show_nav_kpi: false,
    show_nav_multigantt: true,
    show_nav_releases: true,
    show_nav_calendar: true,
    show_nav_chat: true,
  });

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const {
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
    openExportModal,
    handleExportMonth,
    handlePerformExport,
  } = useTicketExport(tickets);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncingJira, setIsSyncingJira] = useState(false);
  const [jiraSyncResult, setJiraSyncResult] = useState<JiraSyncResult | null>(
    null,
  );

  const [tab, setTab] = useState<Tab>("home");
  const [search, setSearch] = useState("");
  const [roadmapOnlyFilter, setRoadmapOnlyFilter] = useState(false);
  const [editingTicket, setEditingTicket] = useState<Ticket | null | undefined>(
    undefined,
  );
  const [ganttTicket, setGanttTicket] = useState<Ticket | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearRoadmapConfirm, setShowClearRoadmapConfirm] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const {
    handleUpdateKpiRate,
    handleSave,
    handleUpdateTicket,
    handleDelete,
    handleBatchDelete,
    handleClearAll,
    handleConfirmClearRoadmap,
    handleSyncRecentJira,
  } = useTicketActions({
    isViewer,
    tickets,
    setTickets,
    appConfig,
    setAppConfig,
    setEditingTicket,
    setShowClearConfirm,
    setShowClearRoadmapConfirm,
    isSyncingJira,
    setIsSyncingJira,
    setJiraSyncResult,
  });

  // Notification Bell Popover & Due Milestones State
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const milestoneNotifications = useDueMilestones({
    tickets,
    loggedIn,
    isLoading,
    isViewer,
    handleUpdateTicket,
  });
  const {
    duePrompts,
    showNotificationPopover,
    setShowNotificationPopover,
    reschedulingKey,
    setReschedulingKey,
    rescheduleDate,
    setRescheduleDate,
    handleConfirmPromptSuccess,
    handleSaveReschedule,
    handleDismissPrompt,
  } = milestoneNotifications;

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    return (localStorage.getItem(THEME_KEY) as "light" | "dark") || "dark";
  });

  const importRef = useRef<HTMLInputElement>(null);

  const visibleNavItems = useMemo(() => {
    return NAV_ITEMS.filter((item) =>
      Boolean(appConfig[NAV_CONFIG_MAP[item.key]]),
    );
  }, [appConfig]);

  useEffect(() => {
    if (
      visibleNavItems.length > 0 &&
      !visibleNavItems.some((item) => item.key === tab)
    ) {
      setTab(visibleNavItems[0].key);
    }
  }, [visibleNavItems, tab]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setLoggedIn(!!session);
      setUserEmail(session?.user?.email || "");
      setIsViewer(session?.user?.user_metadata?.role === "viewer");
      setCheckingAuth(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoggedIn(!!session);
      setUserEmail(session?.user?.email || "");
      setIsViewer(session?.user?.user_metadata?.role === "viewer");
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!loggedIn) return;

    fetchAppConfig().then(setAppConfig);

    const configChannel = subscribeToAppConfig((updated) => {
      setAppConfig((prev) => ({ ...prev, ...updated }));
    });

    setIsLoading(true);
    fetchTickets()
      .then((data) => setTickets(data))
      .catch((err) =>
        alert(`Error loading tickets from Supabase: ${err.message}`),
      )
      .finally(() => setIsLoading(false));

    const ticketChannel = subscribeToTickets(
      (newTicket) => {
        setTickets((prev) => {
          if (prev.some((t) => t.id === newTicket.id)) return prev;
          return [newTicket, ...prev];
        });
      },
      (updatedTicket) => {
        setTickets((prev) =>
          prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t)),
        );
      },
      (deletedId) => {
        setTickets((prev) => prev.filter((t) => t.id !== deletedId));
      },
    );

    return () => {
      supabase.removeChannel(configChannel);
      supabase.removeChannel(ticketChannel);
    };
  }, [loggedIn]);

  useEffect(() => {
    setSearch("");
  }, [tab]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // Close notification popover on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        notifDropdownRef.current &&
        !notifDropdownRef.current.contains(e.target as Node)
      ) {
        setShowNotificationPopover(false);
      }
    }
    if (showNotificationPopover) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showNotificationPopover]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (showNotificationPopover) {
          setShowNotificationPopover(false);
        } else if (jiraSyncResult) {
          window.location.reload();
        } else if (showNavDrawer) {
          setShowNavDrawer(false);
        } else if (showClearRoadmapConfirm) {
          setShowClearRoadmapConfirm(false);
        } else if (showClearConfirm) {
          setShowClearConfirm(false);
        } else if (showExportModal) {
          setShowExportModal(false);
        } else if (showChangePassword) {
          setShowChangePassword(false);
        } else if (ganttTicket) {
          setGanttTicket(null);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showNotificationPopover,
    jiraSyncResult,
    showNavDrawer,
    showClearRoadmapConfirm,
    showClearConfirm,
    showExportModal,
    showChangePassword,
    ganttTicket,
  ]);

  // Compute all pending due notifications automatically based on current derived stages
  async function handleLogout() {
    setShowNavDrawer(false);
    await supabase.auth.signOut();
    setLoggedIn(false);
    setUserEmail("");
    setIsViewer(false);
    setTickets([]);
  }

  function toggleTheme() {
    const root = document.documentElement;
    root.classList.add("disable-transitions");
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove("disable-transitions");
      });
    });
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    if (isViewer) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();

    if (fileName.endsWith(".json")) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const data = JSON.parse(ev.target?.result as string) as Ticket[];
          if (Array.isArray(data)) {
            setTickets((prev) => {
              const map = new Map(prev.map((t) => [t.id, t]));
              data.forEach((t) => map.set(t.id, t));
              return Array.from(map.values());
            });
            await upsertTicketsBatch(data);
          }
        } catch {
          alert("Failed to parse JSON file.");
        }
      };
      reader.readAsText(file);
    } else if (
      fileName.endsWith(".xlsx") ||
      fileName.endsWith(".xls") ||
      fileName.endsWith(".csv")
    ) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const data = new Uint8Array(ev.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, {
            type: "array",
            cellDates: false,
            raw: true,
          });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
            defval: "",
          });

          if (!Array.isArray(rows) || rows.length === 0) {
            alert("No data found in the imported spreadsheet.");
            return;
          }

          const parsedTickets = parseTicketRows(rows);

          setTickets((prev) => {
            const map = new Map(prev.map((t) => [t.ticketId, t]));
            parsedTickets.forEach((t) => map.set(t.ticketId, t));
            return Array.from(map.values());
          });

          await upsertTicketsBatch(parsedTickets);
        } catch (err: any) {
          alert(
            `Failed to parse the Excel file: ${err?.message || "Please ensure it has valid columns."}`,
          );
        }
      };
      reader.readAsArrayBuffer(file);
    }
    e.target.value = "";
  }

  const roadmapCount = useMemo(() => {
    return tickets.filter((t) => Boolean(t.isRoadmapActivity)).length;
  }, [tickets]);

  const displayedTickets = useMemo(() => {
    let list = tickets;
    if (roadmapOnlyFilter && tab !== "roadmap") {
      list = list.filter((t) => Boolean(t.isRoadmapActivity));
    }
    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (t) =>
          t.ticketId.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [tickets, roadmapOnlyFilter, tab, search]);

  const currentTabMeta = useMemo(() => {
    return (
      visibleNavItems.find((item) => item.key === tab) ||
      visibleNavItems[0] ||
      NAV_ITEMS[0]
    );
  }, [tab, visibleNavItems]);

  if (checkingAuth) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
        <svg
          className="animate-spin w-6 h-6 mr-2 text-orange-600"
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
        <span className="text-sm font-medium">Verifying session…</span>
      </div>
    );
  }

  if (!loggedIn) {
    return (
      <>
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
        <LoginPage
          onLogin={() => {
            setLoggedIn(true);
            setShowSplash(true);
          }}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-white overflow-hidden">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      {/* Top bar with elevated z-index (z-40) so popover overlays view headers */}
      <DashboardHeader
        currentTabMeta={currentTabMeta}
        tab={tab}
        search={search}
        setSearch={setSearch}
        isViewer={isViewer}
        roadmapOnlyFilter={roadmapOnlyFilter}
        setRoadmapOnlyFilter={setRoadmapOnlyFilter}
        roadmapCount={roadmapCount}
        setShowClearRoadmapConfirm={setShowClearRoadmapConfirm}
        appConfig={appConfig}
        isSyncingJira={isSyncingJira}
        handleSyncRecentJira={handleSyncRecentJira}
        notifDropdownRef={notifDropdownRef}
        showNotificationPopover={showNotificationPopover}
        setShowNotificationPopover={setShowNotificationPopover}
        duePrompts={duePrompts}
        handleDismissPrompt={handleDismissPrompt}
        reschedulingKey={reschedulingKey}
        rescheduleDate={rescheduleDate}
        setReschedulingKey={setReschedulingKey}
        setRescheduleDate={setRescheduleDate}
        handleSaveReschedule={handleSaveReschedule}
        handleConfirmPromptSuccess={handleConfirmPromptSuccess}
        theme={theme}
        toggleTheme={toggleTheme}
        openExportModal={openExportModal}
        importRef={importRef}
        handleImportFile={handleImportFile}
        setEditingTicket={setEditingTicket}
        setShowNavDrawer={setShowNavDrawer}
      />

      <NavigationDrawer
        showNavDrawer={showNavDrawer}
        setShowNavDrawer={setShowNavDrawer}
        visibleNavItems={visibleNavItems}
        tab={tab}
        setTab={setTab}
        isViewer={isViewer}
        importRef={importRef}
        userEmail={userEmail}
        openExportModal={openExportModal}
        setShowChangePassword={setShowChangePassword}
        handleLogout={handleLogout}
      />

      <DashboardContent
        isLoading={isLoading}
        displayedTickets={displayedTickets}
        tickets={tickets}
        tab={tab}
        isViewer={isViewer}
        appConfig={appConfig}
        setEditingTicket={setEditingTicket}
        setGanttTicket={setGanttTicket}
        setShowClearConfirm={setShowClearConfirm}
        setShowClearRoadmapConfirm={setShowClearRoadmapConfirm}
        handleUpdateTicket={handleUpdateTicket}
        handleBatchDelete={handleBatchDelete}
        handleExportMonth={handleExportMonth}
        handleUpdateKpiRate={handleUpdateKpiRate}
      />

      <DashboardOverlays
        editingTicket={editingTicket}
        setEditingTicket={setEditingTicket}
        tickets={tickets}
        isViewer={isViewer}
        showJiraHistory={appConfig.show_jira_history}
        onSaveTicket={handleSave}
        onDeleteTicket={handleDelete}
        ganttTicket={ganttTicket}
        setGanttTicket={setGanttTicket}
        showChangePassword={showChangePassword}
        setShowChangePassword={setShowChangePassword}
        showClearConfirm={showClearConfirm}
        setShowClearConfirm={setShowClearConfirm}
        onClearAll={handleClearAll}
        showClearRoadmapConfirm={showClearRoadmapConfirm}
        setShowClearRoadmapConfirm={setShowClearRoadmapConfirm}
        roadmapCount={roadmapCount}
        onClearRoadmap={handleConfirmClearRoadmap}
        jiraSyncResult={jiraSyncResult}
        showExportModal={showExportModal}
        setShowExportModal={setShowExportModal}
        exportScope={exportScope}
        setExportScope={setExportScope}
        exportSelectedTicketIds={exportSelectedTicketIds}
        setExportSelectedTicketIds={setExportSelectedTicketIds}
        exportSelectedFieldKeys={exportSelectedFieldKeys}
        setExportSelectedFieldKeys={setExportSelectedFieldKeys}
        exportTicketSearch={exportTicketSearch}
        setExportTicketSearch={setExportTicketSearch}
        exportFilteredTickets={exportFilteredTickets}
        onExportTickets={handlePerformExport}
      />
    </div>
  );
}
