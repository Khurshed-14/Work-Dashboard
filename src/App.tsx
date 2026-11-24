import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import * as XLSX from "xlsx";
import {
  Ticket,
  Stage,
  CommercialEntry,
  CommercialStatus,
  ResponsibleParty,
} from "./types";
import { deriveStage, deriveResponsibleParty } from "./utils";
import BoardView from "./BoardView";
import CardView from "./CardView";
import CalendarView from "./CalendarView";
import ListView from "./ListView";
import RoadmapView from "./RoadmapView";
import ReleaseDatesView from "./ReleaseDatesView";
import ChatbotView from "./ChatbotView";
import MultiGanttView from "./MultiGanttView";
import KpiView from "./KpiView";
import MasterDashboardView from "./MasterDashboardView";
import TicketModal from "./TicketModal";
import LoginPage from "./LoginPage";
import TicketGantt from "./TicketGantt";
import ChangePasswordModal from "./ChangePasswordModal";
import SplashScreen from "./SplashScreen";
import { supabase } from "./supabaseClient";
import {
  fetchTickets,
  upsertTicket,
  upsertTicketsBatch,
  deleteTicket as deleteTicketDb,
  clearAllTickets,
  subscribeToTickets,
} from "./ticketService";
import { fetchRecentJiraTickets, normalizeJiraKey } from "./jiraService";
import {
  fetchAppConfig,
  subscribeToAppConfig,
  updateKpiPointRate,
  updateYearPointsOverrides,
  updateSeparateTicketIdsByYear,
  AppConfig,
} from "./configService";

const THEME_KEY = "ngn-theme";

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};

export function parseExcelDate(val: any): string {
  if (val === null || val === undefined) return "";

  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const s = String(val).trim();
  if (!s || s === "—" || s === "-" || s === "null" || s === "undefined")
    return "";

  if (s.toUpperCase() === "N/A" || s.toUpperCase() === "NA") {
    return "N/A";
  }

  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = String(isoMatch[2]).padStart(2, "0");
    const d = String(isoMatch[3]).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (
    typeof val === "number" ||
    (!isNaN(Number(s)) && !s.includes("-") && !s.includes("/"))
  ) {
    const num = Number(val);
    try {
      if (XLSX.SSF && typeof XLSX.SSF.parse_date_code === "function") {
        const parsed = XLSX.SSF.parse_date_code(num);
        if (parsed && parsed.y && parsed.m && parsed.d) {
          const y = parsed.y;
          const m = String(parsed.m).padStart(2, "0");
          const d = String(parsed.d).padStart(2, "0");
          return `${y}-${m}-${d}`;
        }
      }
    } catch {
      const jsDate = new Date(Math.round((num - 25569) * 86400 * 1000));
      if (!isNaN(jsDate.getTime())) {
        const y = jsDate.getUTCFullYear();
        const m = String(jsDate.getUTCMonth() + 1).padStart(2, "0");
        const d = String(jsDate.getUTCDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      }
    }
  }

  const nameMonthMatch = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})/);
  if (nameMonthMatch) {
    const day = String(nameMonthMatch[1]).padStart(2, "0");
    const monKey = nameMonthMatch[2].toLowerCase();
    const month = MONTH_MAP[monKey] || MONTH_MAP[monKey.slice(0, 3)] || "01";
    let yr = nameMonthMatch[3];
    if (yr.length === 2) {
      yr = Number(yr) < 50 ? `20${yr}` : `19${yr}`;
    }
    return `${yr}-${month}-${day}`;
  }

  const slashMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let yr = slashMatch[3];
    if (yr.length === 2) {
      yr = Number(yr) < 50 ? `20${yr}` : `19${yr}`;
    }

    if (p1 > 12) {
      const day = String(p1).padStart(2, "0");
      const month = String(p2).padStart(2, "0");
      return `${yr}-${month}-${day}`;
    }

    if (p2 > 12) {
      const month = String(p1).padStart(2, "0");
      const day = String(p2).padStart(2, "0");
      return `${yr}-${month}-${day}`;
    }

    const day = String(p1).padStart(2, "0");
    const month = String(p2).padStart(2, "0");
    return `${yr}-${month}-${day}`;
  }

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return s;
}

function parseCommercialEntries(
  historyStr?: string,
  statusStr?: string,
  dateVal?: any,
): CommercialEntry[] {
  const entries: CommercialEntry[] = [];

  if (historyStr && historyStr.trim()) {
    const segments = historyStr.split("|");
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i].trim();
      const match = seg.match(/^\[(.*?)\]\s*([^:]+)(?::\s*(.*))?$/);
      if (match) {
        entries.push({
          id: `comm_${Date.now()}_${i}`,
          date: parseExcelDate(match[1]),
          status: match[2].trim() as CommercialStatus,
          note: match[3]?.trim() || undefined,
        });
      }
    }
  }

  if (entries.length === 0 && statusStr && statusStr.trim()) {
    entries.push({
      id: `comm_${Date.now()}_0`,
      date: parseExcelDate(dateVal),
      status: statusStr.trim() as CommercialStatus,
      note: undefined,
    });
  }

  return entries;
}

type Tab =
  | "master"
  | "home"
  | "board"
  | "records"
  | "roadmap"
  | "kpi"
  | "multigantt"
  | "releases"
  | "calendar"
  | "chat";

type PromptStageType = "ksl" | "staging" | "qastart" | "qa" | "uat" | "golive";

interface DuePromptState {
  key: string;
  ticket: Ticket;
  type: PromptStageType;
  titleText: string;
  confirmText: string;
  stageName: string;
  nextStageName: string;
  dueDate: string;
}

const NAV_ITEMS: {
  key: Tab;
  label: string;
  icon: string;
  description: string;
  adminOnly?: boolean;
}[] = [
  {
    key: "master",
    label: "Master Dashboard",
    icon: "❖",
    description: "Complete portfolio, lifecycle & KPI rollups by year/quarter",
    adminOnly: true,
  },
  {
    key: "home",
    label: "Home",
    icon: "⊞",
    description: "Overview and sorted ticket cards",
  },
  {
    key: "board",
    label: "Board",
    icon: "⋮⋮",
    description: "Kanban workflow stages and transitions",
  },
  {
    key: "records",
    label: "Records",
    icon: "≡",
    description: "Spreadsheet grid and advanced filtering",
  },
  {
    key: "roadmap",
    label: "Roadmap",
    icon: "⚑",
    description: "Selected roadmap activities and milestones",
  },
  {
    key: "kpi",
    label: "KPI",
    icon: "◈",
    description: "Quarterly KPI points and BDT valuation",
    adminOnly: true,
  },
  {
    key: "multigantt",
    label: "Multi Gantt",
    icon: "▤",
    description: "Compare multiple ticket timelines on one canvas",
  },
  {
    key: "releases",
    label: "Release Dates",
    icon: "◷",
    description: "Upcoming delivery pipeline from KonaSL",
  },
  {
    key: "calendar",
    label: "Calendar",
    icon: "▦",
    description: "Monthly schedule and go-live timelines",
  },
  {
    key: "chat",
    label: "AI Assistant",
    icon: "✦",
    description: "Query tickets with Gemini natural language",
  },
];

interface ExportColumnOption {
  key: string;
  label: string;
  getValue: (t: Ticket) => string;
}

const EXPORT_AVAILABLE_COLUMNS: ExportColumnOption[] = [
  { key: "ticketId", label: "Ticket ID", getValue: (t) => t.ticketId },
  { key: "title", label: "Title", getValue: (t) => t.title },
  {
    key: "responsibleParty",
    label: "Responsible Party",
    getValue: (t) => t.responsibleParty || "Unassigned",
  },
  {
    key: "functionalOwner",
    label: "Requirement Functional Owner",
    getValue: (t) => t.functionalOwner || "",
  },
  {
    key: "currentStage",
    label: "Current Stage",
    getValue: (t) => t.currentStage,
  },
  {
    key: "isRoadmapActivity",
    label: "Roadmap Activity",
    getValue: (t) => (t.isRoadmapActivity ? "Yes" : "No"),
  },
  {
    key: "createdAt",
    label: "Concept Note from Business Date",
    getValue: (t) => t.createdAt || "",
  },
  {
    key: "conceptNoteDate",
    label: "Concept Note to KSL Date",
    getValue: (t) => t.conceptNoteDate || "",
  },
  {
    key: "brdCreationDate",
    label: "BRD Creation Date (KSL)",
    getValue: (t) => t.brdCreationDate || "",
  },
  {
    key: "brdApprovalDate",
    label: "BRD Approval Date (Nagad)",
    getValue: (t) => t.brdApprovalDate || "",
  },
  {
    key: "commercialStatus",
    label: "Commercial Status",
    getValue: (t) =>
      t.commercialApprovalLog[t.commercialApprovalLog.length - 1]?.status || "",
  },
  {
    key: "commercialDate",
    label: "Commercial Date",
    getValue: (t) =>
      t.commercialApprovalLog[t.commercialApprovalLog.length - 1]?.date || "",
  },
  {
    key: "commercialHistory",
    label: "Commercial History",
    getValue: (t) =>
      t.commercialApprovalLog
        .map((e) => `[${e.date}] ${e.status}${e.note ? `: ${e.note}` : ""}`)
        .join(" | "),
  },
  {
    key: "kslReleaseDate",
    label: "Release from KSL",
    getValue: (t) => t.kslReleaseDate || "",
  },
  {
    key: "stagingDate",
    label: "Staging Date",
    getValue: (t) => t.stagingDate || "",
  },
  {
    key: "qaStartDate",
    label: "QA Start Date",
    getValue: (t) => t.qaStartDate || "",
  },
  {
    key: "qaDate",
    label: "QA Completion Date",
    getValue: (t) => t.qaDate || "",
  },
  { key: "uatDate", label: "UAT Date", getValue: (t) => t.uatDate || "" },
  {
    key: "goLiveDate",
    label: "Go-Live Date",
    getValue: (t) => t.goLiveDate || "",
  },
  { key: "notes", label: "Remarks", getValue: (t) => t.notes || "" },
];

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isViewer, setIsViewer] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userEmail, setUserEmail] = useState<string>("");
  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const [appConfig, setAppConfig] = useState<AppConfig>({
    enable_jira_fetch: false,
    show_jira_history: false,
    kpi_point_rate: 10000,
    year_points_overrides: {},
    separate_ticket_ids_by_year: {},
  });

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncingJira, setIsSyncingJira] = useState(false);
  const [jiraSyncResult, setJiraSyncResult] = useState<{
    added: number;
    updated: number;
    addedKeys: string[];
  } | null>(null);

  const [tab, setTab] = useState<Tab>("home");
  const [search, setSearch] = useState("");
  const [roadmapOnlyFilter, setRoadmapOnlyFilter] = useState(false);
  const [editingTicket, setEditingTicket] = useState<Ticket | null | undefined>(
    undefined,
  );
  const [ganttTicket, setGanttTicket] = useState<Ticket | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearRoadmapConfirm, setShowClearRoadmapConfirm] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  const [exportScope, setExportScope] = useState<
    "all" | "roadmap" | "selected"
  >("all");
  const [exportSelectedTicketIds, setExportSelectedTicketIds] = useState<
    string[]
  >([]);
  const [exportSelectedFieldKeys, setExportSelectedFieldKeys] = useState<
    string[]
  >(() => EXPORT_AVAILABLE_COLUMNS.map((c) => c.key));
  const [exportTicketSearch, setExportTicketSearch] = useState("");

  // Notification Bell Popover & Due Milestones State
  const [showNotificationPopover, setShowNotificationPopover] = useState(false);
  const [promptDismissedKeys, setPromptDismissedKeys] = useState<string[]>([]);
  const [reschedulingKey, setReschedulingKey] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>("");
  const notifDropdownRef = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    return (localStorage.getItem(THEME_KEY) as "light" | "dark") || "dark";
  });

  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const role = session?.user?.user_metadata?.role;
      setLoggedIn(!!session);
      setUserEmail(session?.user?.email || "");
      setIsViewer(role === "viewer");
      setIsAdmin(role === "admin");
      setCheckingAuth(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const role = session?.user?.user_metadata?.role;
      setLoggedIn(!!session);
      setUserEmail(session?.user?.email || "");
      setIsViewer(role === "viewer");
      setIsAdmin(role === "admin");
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Redirect non-admin users away from admin-only tabs
  useEffect(() => {
    if (!checkingAuth && loggedIn && !isAdmin && (tab === "master" || tab === "kpi")) {
      setTab("home");
    }
  }, [checkingAuth, loggedIn, isAdmin, tab]);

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
      );
    setIsLoading(false);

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

  // Refresh KPI & app config whenever Master Dashboard or KPI view is opened
  useEffect(() => {
    if (loggedIn && isAdmin && (tab === "master" || tab === "kpi")) {
      fetchAppConfig().then(setAppConfig);
    }
  }, [loggedIn, isAdmin, tab]);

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
  const duePrompts = useMemo<DuePromptState[]>(() => {
    if (!loggedIn || isLoading || isViewer) return [];
    const today = getTodayString();

    const stageDefinitions: {
      type: PromptStageType;
      match: (t: Ticket) => boolean;
      titleText: string;
      confirmText: string;
      stageName: string;
      nextStageName: string;
      getDate: (t: Ticket) => string;
    }[] = [
      {
        type: "ksl",
        match: (t) =>
          t.currentStage === "Release from KSL" &&
          Boolean(t.kslReleaseDate && t.kslReleaseDate <= today),
        titleText: "Was Release provided by KSL?",
        confirmText: "Yes, Release Received",
        stageName: "Release from KSL",
        nextStageName: "Staging",
        getDate: (t) => t.kslReleaseDate || "",
      },
      {
        type: "staging",
        match: (t) =>
          t.currentStage === "Staging" &&
          Boolean(t.stagingDate && t.stagingDate <= today && !t.qaStartDate),
        titleText: "Was Staging deployment completed?",
        confirmText: "Yes, Deployed to Staging",
        stageName: "Staging Deployment",
        nextStageName: "QA Start",
        getDate: (t) => t.stagingDate || "",
      },
      {
        type: "qastart",
        match: (t) =>
          t.currentStage === "Staging" &&
          Boolean(t.qaStartDate && t.qaStartDate <= today),
        titleText: "Did QA Testing start?",
        confirmText: "Yes, QA Started",
        stageName: "QA Start",
        nextStageName: "QA Start",
        getDate: (t) => t.qaStartDate || "",
      },
      {
        type: "qa",
        match: (t) =>
          (t.currentStage === "QA Start" ||
            t.currentStage === "QA Completion") &&
          Boolean(t.qaDate && t.qaDate <= today && !t.uatDate),
        titleText: "Was QA completed?",
        confirmText: "Yes, QA Finished",
        stageName: "QA Completion",
        nextStageName: "UAT",
        getDate: (t) => t.qaDate || "",
      },
      {
        type: "uat",
        match: (t) =>
          t.currentStage === "UAT" && Boolean(t.uatDate && t.uatDate <= today),
        titleText: "Was UAT Approved?",
        confirmText: "Yes, UAT Approved",
        stageName: "UAT Approval",
        nextStageName: "Projected to Go Live",
        getDate: (t) => t.uatDate || "",
      },
      {
        type: "golive",
        match: (t) =>
          t.currentStage === "Projected to Go Live" &&
          Boolean(t.goLiveDate && t.goLiveDate <= today),
        titleText: "Did this ticket go live?",
        confirmText: "Yes, Ticket Went Live",
        stageName: "Go-Live",
        nextStageName: "Live",
        getDate: (t) => t.goLiveDate || "",
      },
    ];

    const results: DuePromptState[] = [];

    tickets.forEach((t) => {
      for (const def of stageDefinitions) {
        const key = `${t.id}_${def.type}`;
        if (def.match(t) && !promptDismissedKeys.includes(key)) {
          results.push({
            key,
            ticket: t,
            type: def.type,
            titleText: def.titleText,
            confirmText: def.confirmText,
            stageName: def.stageName,
            nextStageName: def.nextStageName,
            dueDate: def.getDate(t),
          });
          break;
        }
      }
    });

    return results;
  }, [tickets, loggedIn, isLoading, isViewer, promptDismissedKeys]);

  async function handleLogout() {
    setShowNavDrawer(false);
    await supabase.auth.signOut();
    setLoggedIn(false);
    setUserEmail("");
    setIsViewer(false);
    setIsAdmin(false);
    setTickets([]);
  }

  function handleConfirmPromptSuccess(prompt: DuePromptState) {
    if (isViewer) return;
    const today = getTodayString();

    const updated: Ticket = {
      ...prompt.ticket,
      stageOverride: false,
    };

    switch (prompt.type) {
      case "ksl":
        if (!updated.stagingDate) updated.stagingDate = today;
        break;

      case "staging":
        if (!updated.stagingDate) updated.stagingDate = today;
        break;

      case "qastart":
        if (!updated.qaStartDate) updated.qaStartDate = today;
        break;

      case "qa":
        if (!updated.qaDate) updated.qaDate = today;
        break;

      case "uat":
        if (!updated.uatDate) updated.uatDate = today;
        break;

      case "golive":
        if (!updated.goLiveDate) updated.goLiveDate = today;
        break;
    }

    updated.currentStage = deriveStage(updated);
    if (!updated.responsiblePartyOverride) {
      const derived = deriveResponsibleParty(updated.currentStage, updated);
      updated.responsibleParty = (derived as ResponsibleParty) || "Unassigned";
    }

    handleUpdateTicket(updated);
    setReschedulingKey(null);
  }

  function handleSaveReschedule(prompt: DuePromptState) {
    if (isViewer || !rescheduleDate) return;
    const updated: Ticket = {
      ...prompt.ticket,
      stageOverride: false,
    };

    switch (prompt.type) {
      case "ksl":
        updated.kslReleaseDate = rescheduleDate;
        break;
      case "staging":
        updated.stagingDate = rescheduleDate;
        break;
      case "qastart":
        updated.qaStartDate = rescheduleDate;
        break;
      case "qa":
        updated.qaDate = rescheduleDate;
        break;
      case "uat":
        updated.uatDate = rescheduleDate;
        break;
      case "golive":
        updated.goLiveDate = rescheduleDate;
        break;
    }

    updated.currentStage = deriveStage(updated);
    if (!updated.responsiblePartyOverride) {
      const derived = deriveResponsibleParty(updated.currentStage, updated);
      updated.responsibleParty = (derived as ResponsibleParty) || "Unassigned";
    }

    handleUpdateTicket(updated);
    setReschedulingKey(null);
    setRescheduleDate("");
  }

  function handleDismissPrompt(dismissKey: string) {
    setPromptDismissedKeys((prev) => [...prev, dismissKey]);
    if (reschedulingKey === dismissKey) {
      setReschedulingKey(null);
      setRescheduleDate("");
    }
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

  async function handleUpdateKpiRate(newRate: number) {
    if (isViewer || !isAdmin) return;
    const prevRate = appConfig.kpi_point_rate;
    setAppConfig((prev) => ({ ...prev, kpi_point_rate: newRate }));
    try {
      await updateKpiPointRate(newRate);
    } catch (err: any) {
      setAppConfig((prev) => ({ ...prev, kpi_point_rate: prevRate }));
      alert(`Failed to update KPI rate in Supabase: ${err.message}`);
    }
  }

  async function handleUpdateYearPointsOverride(
    year: number,
    points: number | null,
  ) {
    if (isViewer || !isAdmin) return;
    const prevOverrides = appConfig.year_points_overrides;
    const nextOverrides = { ...prevOverrides };
    if (points === null) {
      delete nextOverrides[year];
    } else {
      nextOverrides[year] = points;
    }

    setAppConfig((prev) => ({
      ...prev,
      year_points_overrides: nextOverrides,
    }));

    try {
      await updateYearPointsOverrides(nextOverrides);
    } catch (err: any) {
      setAppConfig((prev) => ({
        ...prev,
        year_points_overrides: prevOverrides,
      }));
      alert(`Failed to update annual KPI points in Supabase: ${err.message}`);
    }
  }

  async function handleUpdateSeparateTicketIdsByYear(
    nextMapping: Record<number, string[]>,
  ) {
    if (isViewer || !isAdmin) return;
    const prevMapping = appConfig.separate_ticket_ids_by_year;

    setAppConfig((prev) => ({
      ...prev,
      separate_ticket_ids_by_year: nextMapping,
    }));

    try {
      await updateSeparateTicketIdsByYear(nextMapping);
    } catch (err: any) {
      setAppConfig((prev) => ({
        ...prev,
        separate_ticket_ids_by_year: prevMapping,
      }));
      alert(
        `Failed to update separate NGN assignments in Supabase: ${err.message}`,
      );
    }
  }

  async function handleSave(t: Ticket) {
    if (isViewer) return;
    setTickets((prev) => {
      const exists = prev.find((x) => x.id === t.id);
      if (exists) return prev.map((x) => (x.id === t.id ? t : x));
      return [...prev, t];
    });
    setEditingTicket(undefined);
    try {
      await upsertTicket(t);
    } catch (err: any) {
      alert(`Failed to save ticket to Supabase: ${err.message}`);
    }
  }

  async function handleUpdateTicket(updated: Ticket) {
    if (isViewer) return;
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    try {
      await upsertTicket(updated);
    } catch (err: any) {
      alert(`Failed to update ticket in Supabase: ${err.message}`);
    }
  }

  async function handleDelete(id: string) {
    if (isViewer) return;
    setTickets((prev) => prev.filter((t) => t.id !== id));
    setEditingTicket(undefined);
    try {
      await deleteTicketDb(id);
    } catch (err: any) {
      alert(`Failed to delete ticket from Supabase: ${err.message}`);
    }
  }

  async function handleBatchDelete(ids: string[]) {
    if (isViewer || ids.length === 0) return;
    const idSet = new Set(ids);
    setTickets((prev) => prev.filter((t) => !idSet.has(t.id)));

    try {
      await Promise.all(ids.map((id) => deleteTicketDb(id)));
    } catch (err: any) {
      alert(`Failed to delete tickets from database: ${err.message}`);
    }
  }

  async function handleClearAll() {
    if (isViewer) return;
    setTickets([]);
    setShowClearConfirm(false);
    try {
      await clearAllTickets();
    } catch (err: any) {
      alert(`Failed to clear tickets in Supabase: ${err.message}`);
    }
  }

  async function handleConfirmClearRoadmap() {
    if (isViewer) return;
    const roadmapTickets = tickets.filter((t) => Boolean(t.isRoadmapActivity));
    setShowClearRoadmapConfirm(false);
    if (roadmapTickets.length === 0) return;

    const updatedTickets = tickets.map((t) =>
      t.isRoadmapActivity ? { ...t, isRoadmapActivity: false } : t,
    );

    setTickets(updatedTickets);

    try {
      const toUpdate = roadmapTickets.map((t) => ({
        ...t,
        isRoadmapActivity: false,
      }));
      await upsertTicketsBatch(toUpdate);
    } catch (err: any) {
      alert(`Failed to clear roadmap tickets in Supabase: ${err.message}`);
    }
  }

  async function handleSyncRecentJira() {
    if (isViewer || isSyncingJira) return;
    setIsSyncingJira(true);

    try {
      const jiraIssues = await fetchRecentJiraTickets(20);
      if (!jiraIssues.length) {
        alert("No Jira issues returned.");
        setIsSyncingJira(false);
        return;
      }

      const existingNormalizedMap = new Map<string, Ticket>();
      tickets.forEach((t) => {
        existingNormalizedMap.set(normalizeJiraKey(t.ticketId), t);
      });

      let addedCount = 0;
      let updatedCount = 0;
      const addedKeys: string[] = [];
      const toUpsert: Ticket[] = [];

      jiraIssues.forEach((issue) => {
        const canonicalKey = normalizeJiraKey(issue.ticketId);
        const existing = existingNormalizedMap.get(canonicalKey);

        if (existing) {
          let changed = false;
          const updated: Ticket = { ...existing };

          if (
            (!existing.conceptNoteDate || existing.conceptNoteDate === "N/A") &&
            issue.createdDate
          ) {
            updated.conceptNoteDate = issue.createdDate;
            changed = true;
          }

          if (changed) {
            if (!updated.stageOverride) {
              updated.currentStage = deriveStage(updated);
            }
            if (!updated.responsiblePartyOverride) {
              updated.responsibleParty =
                (deriveResponsibleParty(
                  updated.currentStage,
                  updated,
                ) as ResponsibleParty) || "Unassigned";
            }
            toUpsert.push(updated);
            existingNormalizedMap.set(canonicalKey, updated);
            updatedCount++;
          }
        } else {
          const initStage = deriveStage({
            conceptNoteDate: issue.createdDate,
            brdCreationDate: "",
            brdApprovalDate: "",
            commercialApprovalLog: [],
            kslReleaseDate: "",
            stagingDate: "",
            qaStartDate: "",
            qaDate: "",
            uatDate: "",
            goLiveDate: "",
          } as any);

          const initParty =
            (deriveResponsibleParty(initStage, {
              conceptNoteDate: issue.createdDate,
            }) as ResponsibleParty) || "Unassigned";

          const newTicket: Ticket = {
            id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            ticketId: canonicalKey,
            title: issue.title,
            createdAt: "",
            conceptNoteDate: issue.createdDate,
            conceptNoteSameAsCreated: false,
            brdCreationDate: "",
            brdApprovalDate: "",
            commercialApprovalLog: [],
            kslReleaseDate: "",
            stagingDate: "",
            qaStartDate: "",
            qaDate: "",
            uatDate: "",
            goLiveDate: "",
            createdTimestamp: Date.now(),
            currentStage: initStage,
            stageOverride: false,
            responsibleParty: initParty,
            responsiblePartyOverride: false,
            isRoadmapActivity: false,
            notes: "",
          };

          toUpsert.push(newTicket);
          existingNormalizedMap.set(canonicalKey, newTicket);
          addedKeys.push(canonicalKey);
          addedCount++;
        }
      });

      if (toUpsert.length > 0) {
        await upsertTicketsBatch(toUpsert);

        setJiraSyncResult({
          added: addedCount,
          updated: updatedCount,
          addedKeys,
        });
      } else {
        setJiraSyncResult({
          added: 0,
          updated: 0,
          addedKeys: [],
        });
      }
    } catch (err: any) {
      alert(`Jira Sync Failed: ${err.message}`);
    } finally {
      setIsSyncingJira(false);
    }
  }

  function openExportModal() {
    if (tickets.length === 0) {
      alert("No tickets available to export.");
      return;
    }
    setExportScope("all");
    setExportSelectedTicketIds(tickets.map((t) => t.id));
    setExportSelectedFieldKeys(EXPORT_AVAILABLE_COLUMNS.map((c) => c.key));
    setExportTicketSearch("");
    setShowExportModal(true);
  }

  function handleExportMonth(monthTickets: Ticket[]) {
    if (!monthTickets.length) return;
    setExportScope("selected");
    setExportSelectedTicketIds(monthTickets.map((t) => t.id));
    setExportSelectedFieldKeys(EXPORT_AVAILABLE_COLUMNS.map((c) => c.key));
    setExportTicketSearch("");
    setShowExportModal(true);
  }

  function handlePerformExport() {
    if (exportSelectedFieldKeys.length === 0) {
      alert("Please select at least one field to export.");
      return;
    }

    let sourceTickets: Ticket[] = [];
    if (exportScope === "all") {
      sourceTickets = tickets;
    } else if (exportScope === "roadmap") {
      sourceTickets = tickets.filter((t) => Boolean(t.isRoadmapActivity));
    } else {
      sourceTickets = tickets.filter((t) =>
        exportSelectedTicketIds.includes(t.id),
      );
    }

    if (sourceTickets.length === 0) {
      alert("No tickets match your export selection.");
      return;
    }

    const activeColumns = EXPORT_AVAILABLE_COLUMNS.filter((col) =>
      exportSelectedFieldKeys.includes(col.key),
    );

    const rows = sourceTickets.map((t, index) => {
      const rowData: Record<string, any> = {
        SL: index + 1,
      };
      activeColumns.forEach((col) => {
        rowData[col.label] = col.getValue(t);
      });
      return rowData;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);

    const colWidths = Object.keys(rows[0] || {}).map((key) => {
      const maxLen = Math.max(
        key.length,
        ...rows.map((r) => String(r[key as keyof typeof r] || "").length),
      );
      return { wch: Math.min(Math.max(maxLen + 3, key === "SL" ? 6 : 12), 45) };
    });
    worksheet["!cols"] = colWidths;

    const workbook = XLSX.utils.book_new();
    const sheetName =
      exportScope === "roadmap" ? "Roadmap Tickets" : "NGN Tickets";
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

    const suffix =
      exportScope === "roadmap"
        ? "roadmap"
        : exportScope === "selected"
          ? "custom"
          : "all";
    const fileName = `ngn-tickets-${suffix}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    setShowExportModal(false);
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

          const parsedTickets: Ticket[] = rows.map((r, i) => {
            const rawId = String(
              r["Ticket ID"] || r["NGN ID"] || r["ID"] || `PROJECT-${i + 1}`,
            ).trim();
            const rawTitle = String(
              r["Title"] ||
                r["Feature/Task Name"] ||
                r["Feature Name"] ||
                "Untitled",
            ).trim();
            let currentStage = (r["Current Stage"] ||
              r["Stage"] ||
              r["Status"] ||
              "Concept") as Stage;
            if ((currentStage as string) === "Pending Go Live") {
              currentStage = "Projected to Go Live";
            } else if ((currentStage as string) === "QA") {
              currentStage = "QA Completion";
            }

            const createdAt = parseExcelDate(
              r["Concept Note from Business Date"] ??
                r["Concept Note from Business"] ??
                r["Concept from Business"] ??
                r["Concept Note received from Business"] ??
                r["Concept Note Creation Date"] ??
                r["CN Creation Date"] ??
                r["Creation Date"] ??
                r["Created At"],
            );

            const conceptNoteDate = parseExcelDate(
              r["Concept Note to KSL Date"] ??
                r["Concept Note to KonaSL / Jira Creation Date"] ??
                r["CN to KSL Date"] ??
                r["Concept Note Date"] ??
                r["Concept Note to KSL"] ??
                r["Concept Note provided (NGN Creation)"],
            );

            const brdCreationDate = parseExcelDate(
              r["BRD Creation Date (KSL)"] ??
                r["BRD Creation Date"] ??
                r["BRD Draft Date"] ??
                r["BRD Draft"],
            );

            const brdApprovalDate = parseExcelDate(
              r["BRD Approval Date (Nagad)"] ??
                r["BRD Approval Date"] ??
                r["BRD Approval"] ??
                r["BRD Finalization Date (from Nagad to KSL)"],
            );

            const kslReleaseDate = parseExcelDate(
              r["Release from KSL"] ??
                r["Release from KonaSL"] ??
                r["KSL Release Date"] ??
                r["KSL Release"],
            );

            const stagingDate = parseExcelDate(
              r["Staging Date"] ??
                r["Staging Deployment"] ??
                r["Staging"] ??
                r["Deployment on Nagad Staging Server"],
            );

            const qaStartDate = parseExcelDate(
              r["QA Start Date"] ?? r["QA Start"],
            );

            const qaDate = parseExcelDate(
              r["QA Completion Date"] ??
                r["QA Date"] ??
                r["QA Release Date (from KSL to Nagad)"],
            );

            const uatDate = parseExcelDate(
              r["UAT Date"] ??
                r["UAT Approval Date"] ??
                r["UAT Completion Date"] ??
                r["UAT Approval"],
            );

            const goLiveDate = parseExcelDate(
              r["Go-Live Date"] ??
                r["Go Live Date"] ??
                r["Go-Live"] ??
                r["Live Date"] ??
                r["Deployment on Nagad Production Server"],
            );

            const notes = String(r["Remarks"] || r["Notes"] || "").trim();

            const commHistory = r["Commercial History"] || "";
            const commStatus =
              r["Commercial Status"] || r["Commercial Proposal Status"] || "";
            const commDate = r["Commercial Date"] || "";
            const commercialApprovalLog = parseCommercialEntries(
              commHistory,
              commStatus,
              commDate,
            );
            const isRoadmapActivity =
              String(r["Roadmap Activity"] || r["Roadmap"]).toLowerCase() ===
              "yes";
            const isStageOverridden =
              String(r["Stage Override"]).toLowerCase() === "yes";

            const functionalOwner = String(
              r["Requirement Functional Owner"] ??
                r["Functional Owner"] ??
                r["Owner"] ??
                r["Requirement Owner"] ??
                r["Team"] ??
                "",
            ).trim();

            const rawResponsibleParty = (
              r["Responsible Party"] ??
              r["Current Responsible Party"] ??
              r["Currently Responsible"] ??
              r["Responsible"] ??
              r["Party"] ??
              ""
            )
              .toString()
              .trim();

            const isPartyOverridden =
              String(r["Responsible Party Override"] ?? "").toLowerCase() ===
                "yes" ||
              Boolean(
                rawResponsibleParty &&
                (rawResponsibleParty === "Nagad" ||
                  rawResponsibleParty === "KonaSL"),
              );

            const autoStage = deriveStage({
              conceptNoteDate,
              brdCreationDate,
              brdApprovalDate,
              commercialApprovalLog,
              kslReleaseDate,
              stagingDate,
              qaStartDate,
              qaDate,
              uatDate,
              goLiveDate,
            });

            const effectiveStage = isStageOverridden ? currentStage : autoStage;

            const autoResponsibleParty = deriveResponsibleParty(
              effectiveStage,
              {
                conceptNoteDate,
              },
            );

            const effectiveResponsibleParty: ResponsibleParty =
              rawResponsibleParty === "Nagad" ||
              rawResponsibleParty === "KonaSL"
                ? (rawResponsibleParty as ResponsibleParty)
                : (autoResponsibleParty as ResponsibleParty) || "Unassigned";

            return {
              id: `t_${Date.now()}_${i}`,
              ticketId: rawId,
              title: rawTitle,
              createdAt,
              createdTimestamp: Date.now() - (rows.length - i) * 60000,
              conceptNoteDate,
              conceptNoteSameAsCreated: Boolean(
                createdAt && createdAt === conceptNoteDate,
              ),
              brdCreationDate,
              brdApprovalDate,
              commercialApprovalLog,
              kslReleaseDate,
              stagingDate,
              qaStartDate,
              qaDate,
              uatDate,
              goLiveDate,
              currentStage: effectiveStage,
              stageOverride: isStageOverridden,
              responsibleParty: effectiveResponsibleParty,
              responsiblePartyOverride: isPartyOverridden,
              functionalOwner: functionalOwner || undefined,
              notes,
              isRoadmapActivity,
            };
          });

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

  const visibleNavItems = useMemo(() => {
    if (isAdmin) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) => !item.adminOnly);
  }, [isAdmin]);

  const currentTabMeta = useMemo(() => {
    return (
      visibleNavItems.find((item) => item.key === tab) || visibleNavItems[0]
    );
  }, [visibleNavItems, tab]);

  const exportFilteredTickets = useMemo(() => {
    const q = exportTicketSearch.toLowerCase().trim();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.ticketId.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q)),
    );
  }, [tickets, exportTicketSearch]);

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
                  {isAdmin && (
                    <span className="text-[9px] font-semibold tracking-wider uppercase px-1 py-0.2 bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 rounded">
                      Admin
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

          {/* Right section */}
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

            {/* Notification Bell Popover */}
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

      {/* Slide-over Navigation Drawer */}
      <div
        onClick={() => setShowNavDrawer(false)}
        className={`fixed inset-0 z-50 bg-slate-900/40 dark:bg-black/70 backdrop-blur-xs cursor-pointer transition-opacity duration-300 ease-in-out ${
          showNavDrawer
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-72 sm:w-80 h-full bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-white/10 shadow-2xl flex flex-col p-4 sm:p-5 overflow-y-auto cursor-default transition-transform duration-300 ease-in-out ${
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
                  className={`w-full text-left p-2.5 sm:p-3 rounded-xl border transition-all flex items-start gap-2.5 sm:gap-3 group cursor-pointer ${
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
                    {isAdmin && (
                      <span className="text-[9px] font-semibold uppercase px-1.5 py-0.2 bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 rounded">
                        Admin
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

      {/* Main content viewport */}
      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-500 dark:text-zinc-400">
          <svg
            className="animate-spin w-6 h-6 mb-3 text-orange-600"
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
          <span className="text-xs font-medium tracking-wide">
            Syncing with Supabase…
          </span>
        </div>
      ) : displayedTickets.length === 0 &&
        tickets.length === 0 &&
        tab !== "calendar" &&
        tab !== "records" &&
        tab !== "roadmap" &&
        tab !== "kpi" &&
        tab !== "releases" &&
        tab !== "multigantt" &&
        tab !== "chat" ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4 sm:px-6">
          <div className="w-14 h-14 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 shadow-xs flex items-center justify-center mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect
                x="3"
                y="3"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <rect
                x="13"
                y="3"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <rect
                x="3"
                y="13"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <rect
                x="13"
                y="13"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-slate-800 dark:text-zinc-300 mb-1">
            No NGN tickets yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-600 mb-5 max-w-xs">
            {isViewer
              ? "There are currently no tickets available to display."
              : "Add your first ticket to start tracking its lifecycle from concept note through go-live."}
          </p>
          {!isViewer && (
            <button
              onClick={() => setEditingTicket(null)}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-sm font-semibold text-white transition-colors shadow-lg shadow-orange-600/30 cursor-pointer"
            >
              + New Ticket
            </button>
          )}
        </div>
      ) : tab === "chat" ? (
        <ChatbotView
          tickets={tickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
        />
      ) : tab === "multigantt" ? (
        <MultiGanttView
          tickets={tickets}
          onOpenTicket={(t) => setEditingTicket(t)}
          onOpenSoloGantt={(t) => setGanttTicket(t)}
        />
      ) : tab === "master" && isAdmin ? (
        <MasterDashboardView
          tickets={tickets}
          pointRate={appConfig.kpi_point_rate}
          readOnly={isViewer}
          yearPointsOverrides={appConfig.year_points_overrides}
          separateTicketIdsByYear={appConfig.separate_ticket_ids_by_year}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "home" ? (
        <CardView
          tickets={displayedTickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onDeleteAll={() => setShowClearConfirm(true)}
          onDeleteSelected={handleBatchDelete}
          onExportMonth={handleExportMonth}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "board" ? (
        <BoardView
          tickets={displayedTickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
        />
      ) : tab === "records" ? (
        <ListView
          tickets={displayedTickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onDeleteAll={() => setShowClearConfirm(true)}
          onDeleteSelected={handleBatchDelete}
          onExportMonth={handleExportMonth}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "roadmap" ? (
        <RoadmapView
          tickets={tickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onClearRoadmapAll={() => setShowClearRoadmapConfirm(true)}
          onDeleteSelected={handleBatchDelete}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "kpi" && isAdmin ? (
        <KpiView
          tickets={tickets}
          pointRate={appConfig.kpi_point_rate}
          readOnly={isViewer}
          yearPointsOverrides={appConfig.year_points_overrides}
          separateTicketIdsByYear={appConfig.separate_ticket_ids_by_year}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onUpdatePointRate={handleUpdateKpiRate}
          onUpdateYearPointsOverride={handleUpdateYearPointsOverride}
          onUpdateSeparateTicketIdsByYear={handleUpdateSeparateTicketIdsByYear}
        />
      ) : tab === "releases" ? (
        <ReleaseDatesView
          tickets={tickets}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
        />
      ) : (
        <CalendarView
          tickets={displayedTickets}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
        />
      )}

      {/* Ticket modal */}
      {editingTicket !== undefined && (
        <TicketModal
          ticket={editingTicket}
          existingTickets={tickets}
          readOnly={isViewer}
          showJiraHistory={appConfig.show_jira_history}
          onSave={handleSave}
          onDelete={handleDelete}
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

      {/* Custom Export Modal */}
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
                onClick={handleClearAll}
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
                onClick={handleConfirmClearRoadmap}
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
    </div>
  );
}