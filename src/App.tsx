import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import * as XLSX from "xlsx";
import { Ticket, Stage, CommercialEntry, CommercialStatus } from "./types";
import { deriveStage } from "./utils";
import BoardView from "./BoardView";
import CardView from "./CardView";
import CalendarView from "./CalendarView";
import ListView from "./ListView";
import RoadmapView from "./RoadmapView";
import ReleaseDatesView from "./ReleaseDatesView";
import TicketModal from "./TicketModal";
import LoginPage from "./LoginPage";
import TicketGantt from "./TicketGantt";
import ChangePasswordModal from "./ChangePasswordModal";
import { supabase } from "./supabaseClient";
import {
  fetchTickets,
  upsertTicket,
  upsertTicketsBatch,
  deleteTicket as deleteTicketDb,
  clearAllTickets,
  subscribeToTickets,
} from "./ticketService";

const THEME_KEY = "ngn-theme";

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseExcelDate(val: any): string {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (typeof val === "number") {
    const jsDate = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(jsDate.getTime())) {
      const y = jsDate.getFullYear();
      const m = String(jsDate.getMonth() + 1).padStart(2, "0");
      const d = String(jsDate.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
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
  dateVal?: any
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

type Tab = "home" | "board" | "records" | "roadmap" | "releases" | "calendar";

type PromptStageType = "ksl" | "staging" | "qastart" | "qa" | "uat" | "golive";

interface DuePromptState {
  ticket: Ticket;
  type: PromptStageType;
  titleText: string;
  stageName: string;
  nextStageName: string;
  dueDate: string;
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isViewer, setIsViewer] = useState(false);
  const [userEmail, setUserEmail] = useState<string>("");
  const [showUserMenu, setShowUserMenu] = useState(false);

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [tab, setTab] = useState<Tab>("home");
  const [search, setSearch] = useState("");
  const [roadmapOnlyFilter, setRoadmapOnlyFilter] = useState(false);
  const [editingTicket, setEditingTicket] = useState<Ticket | null | undefined>(undefined);
  const [ganttTicket, setGanttTicket] = useState<Ticket | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  const [duePrompt, setDuePrompt] = useState<DuePromptState | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>("");
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [promptDismissedKeys, setPromptDismissedKeys] = useState<string[]>([]);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    return (localStorage.getItem(THEME_KEY) as "light" | "dark") || "dark";
  });

  const importRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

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

    setIsLoading(true);
    fetchTickets()
      .then((data) => setTickets(data))
      .catch((err) => alert(`Error loading tickets from Supabase: ${err.message}`));
    setIsLoading(false);

    const channel = subscribeToTickets(
      (newTicket) => {
        setTickets((prev) => {
          if (prev.some((t) => t.id === newTicket.id)) return prev;
          return [newTicket, ...prev];
        });
      },
      (updatedTicket) => {
        setTickets((prev) =>
          prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
        );
      },
      (deletedId) => {
        setTickets((prev) => prev.filter((t) => t.id !== deletedId));
      }
    );

    return () => {
      supabase.removeChannel(channel);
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

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (showClearConfirm) {
          setShowClearConfirm(false);
        } else if (showExportModal) {
          setShowExportModal(false);
        } else if (showChangePassword) {
          setShowChangePassword(false);
        } else if (showUserMenu) {
          setShowUserMenu(false);
        } else if (ganttTicket) {
          setGanttTicket(null);
        } else if (duePrompt) {
          handleDismissPrompt(`${duePrompt.ticket.id}_${duePrompt.type}`);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showClearConfirm, showExportModal, showChangePassword, showUserMenu, ganttTicket, duePrompt]);

  // Check for past-due stages and prompt user
  useEffect(() => {
    if (!loggedIn || isLoading || isViewer || duePrompt) return;
    const today = getTodayString();

    const candidates: {
      type: PromptStageType;
      match: (t: Ticket) => boolean;
      titleText: string;
      stageName: string;
      nextStageName: string;
      getDate: (t: Ticket) => string;
    }[] = [
      {
        type: "ksl",
        match: (t) => t.currentStage === "Release from KSL" && Boolean(t.kslReleaseDate && t.kslReleaseDate < today),
        titleText: "Was Release Provided from KSL?",
        stageName: "Release from KSL",
        nextStageName: "Staging",
        getDate: (t) => t.kslReleaseDate || "",
      },
      {
        type: "staging",
        match: (t) => t.currentStage === "Staging" && Boolean(t.stagingDate && t.stagingDate < today),
        titleText: "Was Staging Deployment completed?",
        stageName: "Staging Deployment",
        nextStageName: "QA Start",
        getDate: (t) => t.stagingDate || "",
      },
      {
        type: "qastart",
        match: (t) => t.currentStage === "QA Start" && Boolean(t.qaStartDate && t.qaStartDate < today),
        titleText: "Did QA Testing start?",
        stageName: "QA Start",
        nextStageName: "QA Completion",
        getDate: (t) => t.qaStartDate || "",
      },
      {
        type: "qa",
        match: (t) => t.currentStage === "QA Completion" && Boolean(t.qaDate && t.qaDate < today),
        titleText: "Was QA completed?",
        stageName: "QA Completion",
        nextStageName: "UAT",
        getDate: (t) => t.qaDate || "",
      },
      {
        type: "uat",
        match: (t) => t.currentStage === "UAT" && Boolean(t.uatDate && t.uatDate < today),
        titleText: "Was UAT Approved?",
        stageName: "UAT Approval",
        nextStageName: "Projected to Go Live",
        getDate: (t) => t.uatDate || "",
      },
      {
        type: "golive",
        match: (t) => t.currentStage === "Projected to Go Live" && Boolean(t.goLiveDate && t.goLiveDate < today),
        titleText: "Did this ticket go live?",
        stageName: "Projected to Go Live",
        nextStageName: "Live",
        getDate: (t) => t.goLiveDate || "",
      },
    ];

    for (const c of candidates) {
      const found = tickets.find((t) => c.match(t) && !promptDismissedKeys.includes(`${t.id}_${c.type}`));
      if (found) {
        setDuePrompt({
          ticket: found,
          type: c.type,
          titleText: c.titleText,
          stageName: c.stageName,
          nextStageName: c.nextStageName,
          dueDate: c.getDate(found),
        });
        setRescheduleDate(today);
        setIsRescheduling(false);
        break;
      }
    }
  }, [tickets, loggedIn, isLoading, isViewer, promptDismissedKeys, duePrompt]);

  async function handleLogout() {
    await supabase.auth.signOut();
    setShowUserMenu(false);
    setLoggedIn(false);
    setUserEmail("");
    setIsViewer(false);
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
        updated.stagingDate = today;
        break;
      case "staging":
        updated.qaStartDate = today;
        break;
      case "qastart":
        updated.qaDate = today;
        break;
      case "qa":
        updated.uatDate = today;
        break;
      case "uat":
        updated.goLiveDate = prompt.ticket.goLiveDate || today;
        break;
      case "golive":
        updated.goLiveDate = today;
        updated.currentStage = "Live";
        break;
    }

    updated.currentStage = deriveStage(updated);
    handleUpdateTicket(updated);
    setDuePrompt(null);
    setIsRescheduling(false);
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
    handleUpdateTicket(updated);
    setDuePrompt(null);
    setIsRescheduling(false);
  }

  function handleDismissPrompt(dismissKey: string) {
    setPromptDismissedKeys((prev) => [...prev, dismissKey]);
    setDuePrompt(null);
    setIsRescheduling(false);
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

  function triggerExport(exportRoadmapOnly: boolean) {
    const sourceTickets = exportRoadmapOnly
      ? tickets.filter((t) => Boolean(t.isRoadmapActivity))
      : tickets;

    if (sourceTickets.length === 0) {
      alert(
        exportRoadmapOnly
          ? "No roadmap-active tickets available to export."
          : "No tickets available to export."
      );
      setShowExportModal(false);
      return;
    }

    const rows = sourceTickets.map((t) => {
      const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];
      const commHistory = t.commercialApprovalLog
        .map((e) => `[${e.date}] ${e.status}${e.note ? `: ${e.note}` : ""}`)
        .join(" | ");

      return {
        "Ticket ID": t.ticketId,
        "Title": t.title,
        "Current Stage": t.currentStage,
        "Created At": t.createdAt || "",
        "Concept Note Date": t.conceptNoteDate || "",
        "BRD Creation Date (KSL)": t.brdCreationDate || "",
        "BRD Approval Date (Nagad)": t.brdApprovalDate || "",
        "Commercial Status": lastComm?.status || "",
        "Commercial Date": lastComm?.date || "",
        "Commercial History": commHistory,
        "Release from KSL": t.kslReleaseDate || "",
        "Staging Date": t.stagingDate || "",
        "QA Start Date": t.qaStartDate || "",
        "QA Completion Date": t.qaDate || "",
        "UAT Date": t.uatDate || "",
        "Go-Live Date": t.goLiveDate || "",
        "Remarks": t.notes || "",
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);

    const colWidths = Object.keys(rows[0] || {}).map((key) => {
      const maxLen = Math.max(
        key.length,
        ...rows.map((r) => String(r[key as keyof typeof r] || "").length)
      );
      return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
    });
    worksheet["!cols"] = colWidths;

    const workbook = XLSX.utils.book_new();
    const sheetName = exportRoadmapOnly ? "NGN Roadmap Tickets" : "NGN Tickets";
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

    const suffix = exportRoadmapOnly ? "roadmap" : "all";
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
          const workbook = XLSX.read(data, { type: "array", cellDates: true });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet);

          if (!Array.isArray(rows) || rows.length === 0) {
            alert("No data found in the imported spreadsheet.");
            return;
          }

          const parsedTickets: Ticket[] = rows.map((r, i) => {
            const rawId = String(r["Ticket ID"] || r["NGN ID"] || `PROJECT-${i + 1}`).trim();
            const rawTitle = String(r["Title"] || r["Feature/Task Name"] || "Untitled").trim();
            let currentStage = (r["Current Stage"] || r["Status"] || "Concept") as Stage;
            if ((currentStage as string) === "Pending Go Live") {
              currentStage = "Projected to Go Live";
            } else if ((currentStage as string) === "QA") {
              currentStage = "QA Completion";
            }

            const createdAt = parseExcelDate(r["Created At"] || r["Concept Note received from Business"]);
            const conceptNoteDate = parseExcelDate(r["Concept Note Date"] || r["Concept Note provided (NGN Creation)"]);
            const brdCreationDate = parseExcelDate(r["BRD Creation Date (KSL)"]);
            const brdApprovalDate = parseExcelDate(r["BRD Approval Date (Nagad)"] || r["BRD Finalization Date (from Nagad to KSL)"]);
            const kslReleaseDate = parseExcelDate(r["Release from KSL"] || r["KSL Release Date"]);
            const stagingDate = parseExcelDate(r["Staging Date"] || r["Deployment on Nagad Staging Server"]);
            const qaStartDate = parseExcelDate(r["QA Start Date"] || r["QA Start"]);
            const qaDate = parseExcelDate(r["QA Completion Date"] || r["QA Date"] || r["QA Release Date (from KSL to Nagad)"]);
            const uatDate = parseExcelDate(r["UAT Date"] || r["UAT Completion Date"]);
            const goLiveDate = parseExcelDate(r["Go-Live Date"] || r["Deployment on Nagad Production Server"]);
            const notes = String(r["Remarks"] || r["Notes"] || "").trim();

            const commHistory = r["Commercial History"] || "";
            const commStatus = r["Commercial Status"] || r["Commercial Proposal Status"] || "";
            const commDate = r["Commercial Date"] || "";
            const commercialApprovalLog = parseCommercialEntries(commHistory, commStatus, commDate);
            const isRoadmapActivity = String(r["Roadmap Activity"]).toLowerCase() === "yes";
            const isStageOverridden = String(r["Stage Override"]).toLowerCase() === "yes";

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

            return {
              id: `t_${Date.now()}_${i}`,
              ticketId: rawId,
              title: rawTitle,
              createdAt,
              createdTimestamp: Date.now() - (rows.length - i) * 60000,
              conceptNoteDate,
              conceptNoteSameAsCreated: Boolean(createdAt && createdAt === conceptNoteDate),
              brdCreationDate,
              brdApprovalDate,
              commercialApprovalLog,
              kslReleaseDate,
              stagingDate,
              qaStartDate,
              qaDate,
              uatDate,
              goLiveDate,
              currentStage: isStageOverridden ? currentStage : autoStage,
              stageOverride: isStageOverridden,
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
        } catch {
          alert("Failed to parse the Excel file. Please ensure it has valid columns.");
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
      list = list.filter((t) => t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q));
    }
    return list;
  }, [tickets, roadmapOnlyFilter, tab, search]);

  if (checkingAuth) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
        <svg className="animate-spin w-6 h-6 mr-2 text-orange-600" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
          <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
        </svg>
        <span className="text-sm font-medium">Verifying session…</span>
      </div>
    );
  }

  if (!loggedIn) {
    return (
      <LoginPage
        onLogin={() => setLoggedIn(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-white overflow-hidden">
      {/* Top bar */}
      <header className="flex-shrink-0 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-950 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 sm:gap-2.5 px-4 h-13 min-w-max">
          {/* Brand Identity */}
          <div className="flex items-center gap-2 mr-1 flex-shrink-0">
            <div className="w-6 h-6 rounded-md bg-orange-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-orange-600/30">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <rect x="1" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.95" />
                <rect x="7" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
                <rect x="1" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
                <rect x="7" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.35" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-white">NGN Board</span>
                {isViewer && (
                  <span className="text-[9px] font-semibold tracking-wider uppercase px-1 py-0.2 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 rounded">
                    Viewer
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-500 dark:text-zinc-500 block leading-tight">SPD Tracker</span>
            </div>
          </div>

          {/* Navigation Pills */}
          <nav className="flex bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg p-0.5 gap-0.5 flex-shrink-0">
            {(
              [
                { key: "home", label: "Home", icon: "⊞" },
                { key: "board", label: "Board", icon: "⋮⋮" },
                { key: "records", label: "Records", icon: "≡" },
                { key: "roadmap", label: "Roadmap", icon: "⚑" },
                { key: "releases", label: "Release Dates", icon: "◷" },
                { key: "calendar", label: "Calendar", icon: "▦" },
              ] as { key: Tab; label: string; icon: string }[]
            ).map(({ key, label, icon }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  tab === key
                    ? "bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                }`}
              >
                <span className="text-[10px] opacity-75">{icon}</span>
                <span>{label}</span>
              </button>
            ))}
          </nav>

          {/* Search */}
          {tab !== "calendar" && tab !== "records" && tab !== "roadmap" && tab !== "releases" && (
            <div className="relative w-36 lg:w-44 xl:w-56 flex-shrink">
              <svg
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-600"
                width="12" height="12" viewBox="0 0 13 13" fill="none">
                <circle cx="5.5" cy="5.5" r="4" stroke="currentColor" strokeWidth="1.5" />
                <path d="M9 9l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                className="w-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg pl-7 pr-2.5 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors"
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}

          {/* Roadmap Only Toggle Button */}
          {tab !== "roadmap" && tab !== "releases" && (
            <button
              onClick={() => setRoadmapOnlyFilter((prev) => !prev)}
              title="Show only Roadmap-active tickets"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border flex-shrink-0 transition-all ${
                roadmapOnlyFilter
                  ? "bg-orange-600 text-white border-orange-600 shadow-sm shadow-orange-600/30"
                  : "bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-orange-500 dark:hover:border-orange-500"
              }`}
            >
              <span className="text-[11px]">⚑</span>
              <span className="hidden lg:inline">Roadmap Only</span>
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

          {/* Spacer */}
          <div className="flex-1 min-w-2" />

          {/* Theme & User Profile */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 transition-colors"
            >
              {theme === "dark" ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="5" />
                  <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu((prev) => !prev)}
                aria-label="User menu"
                title={userEmail || "Account"}
                className={`p-1.5 rounded-lg border transition-all flex items-center justify-center ${
                  showUserMenu
                    ? "bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 border-orange-500/50"
                    : "text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border-slate-200 dark:border-white/8"
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in duration-100">
                  {userEmail && (
                    <div className="px-3.5 py-2 border-b border-slate-100 dark:border-white/8">
                      <p className="text-[10.5px] uppercase font-bold text-slate-400 dark:text-zinc-500 tracking-wider">
                        Signed in as
                      </p>
                      <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate mt-0.5">
                        {userEmail}
                      </p>
                    </div>
                  )}

                  {!isViewer && (
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        setShowChangePassword(true);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2.5"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 dark:text-zinc-500">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      Change Password
                    </button>
                  )}

                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center gap-2.5"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={() => {
                if (tickets.length === 0) {
                  alert("No tickets available to export.");
                  return;
                }
                setShowExportModal(true);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-white dark:bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-slate-200 dark:border-white/8"
            >
              Export
            </button>

            {!isViewer && (
              <>
                <button
                  onClick={() => importRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-white dark:bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-slate-200 dark:border-white/8"
                >
                  Import
                </button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.json"
                  className="hidden"
                  onChange={handleImportFile}
                />

                {tab !== "calendar" && tickets.length > 0 && (
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    title="Delete all records"
                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors border border-rose-200 dark:border-rose-900/50 flex items-center gap-1"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18" />
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                      <line x1="10" y1="11" x2="10" y2="17" />
                      <line x1="14" y1="11" x2="14" y2="17" />
                    </svg>
                    <span className="hidden xl:inline">Delete All</span>
                  </button>
                )}
              </>
            )}

            {!isViewer && (
              <button
                onClick={() => setEditingTicket(null)}
                className="flex items-center gap-1 px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 active:scale-95 transition-all text-xs font-semibold text-white shadow-sm shadow-orange-600/25 flex-shrink-0"
              >
                <span className="text-sm leading-none font-bold">+</span>
                <span>New Ticket</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main content */}
      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-500 dark:text-zinc-400">
          <svg className="animate-spin w-6 h-6 mb-3 text-orange-600" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
            <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
          </svg>
          <span className="text-xs font-medium tracking-wide">Syncing with Supabase…</span>
        </div>
      ) : displayedTickets.length === 0 && tickets.length === 0 && tab !== "calendar" && tab !== "records" && tab !== "roadmap" && tab !== "releases" ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <div className="w-14 h-14 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 shadow-xs flex items-center justify-center mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="8" height="8" rx="1.5" stroke="#94a3b8" strokeWidth="1.5" />
              <rect x="13" y="3" width="8" height="8" rx="1.5" stroke="#94a3b8" strokeWidth="1.5" />
              <rect x="3" y="13" width="8" height="8" rx="1.5" stroke="#94a3b8" strokeWidth="1.5" />
              <rect x="13" y="13" width="8" height="8" rx="1.5" stroke="#94a3b8" strokeWidth="1.5" />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-slate-800 dark:text-zinc-300 mb-1">No NGN tickets yet</h2>
          <p className="text-sm text-slate-500 dark:text-zinc-600 mb-5 max-w-xs">
            {isViewer
              ? "There are currently no tickets available to display."
              : "Add your first ticket to start tracking its lifecycle from concept note through go-live."}
          </p>
          {!isViewer && (
            <button
              onClick={() => setEditingTicket(null)}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-sm font-semibold text-white transition-colors shadow-lg shadow-orange-600/30"
            >
              + New Ticket
            </button>
          )}
        </div>
      ) : tab === "home" ? (
        <CardView 
          tickets={displayedTickets} 
          onOpen={(t) => setEditingTicket(t)} 
          onOpenGantt={(t) => setGanttTicket(t)} 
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
        />
      ) : tab === "roadmap" ? (
        <RoadmapView
          tickets={tickets}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
        />
      ) : tab === "releases" ? (
        <ReleaseDatesView
          tickets={tickets}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
        />
      ) : (
        <CalendarView tickets={displayedTickets} onOpen={(t) => setEditingTicket(t)} />
      )}

      {/* Ticket modal */}
      {editingTicket !== undefined && (
        <TicketModal
          ticket={editingTicket}
          readOnly={isViewer}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditingTicket(undefined)}
        />
      )}

      {/* Gantt modal */}
      {ganttTicket && (
        <div 
          onClick={() => setGanttTicket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/70 backdrop-blur-sm cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden cursor-default"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/8">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono text-slate-400 dark:text-zinc-500">{ganttTicket.ticketId}</span>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{ganttTicket.title}</h3>
              </div>
              <button
                onClick={() => setGanttTicket(null)}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/8 text-slate-400 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-white transition-colors text-lg"
              >
                ×
              </button>
            </div>
            <div className="p-6">
              <TicketGantt ticket={ganttTicket} />
            </div>
          </div>
        </div>
      )}

      {/* Export Selection Modal */}
      {showExportModal && (
        <div
          onClick={() => setShowExportModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-6 overflow-hidden cursor-default"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center text-lg flex-shrink-0">
                📥
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Export Tickets
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Select which tickets you want to export to Excel.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-5 leading-relaxed">
              Choose whether you would like to export all records or only those currently flagged as roadmap activities.
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => triggerExport(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition-colors flex items-center justify-between"
              >
                <span>Export All Tickets</span>
                <span className="text-[11px] font-mono bg-white dark:bg-zinc-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-white/8">
                  {tickets.length} tickets
                </span>
              </button>

              <button
                onClick={() => triggerExport(true)}
                disabled={roadmapCount === 0}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-xs transition-colors flex items-center justify-between shadow-sm shadow-orange-600/30"
              >
                <span>Export Roadmap Only</span>
                <span className="text-[11px] font-mono bg-orange-700/60 px-2 py-0.5 rounded-md">
                  {roadmapCount} tickets
                </span>
              </button>

              <button
                onClick={() => setShowExportModal(false)}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors mt-1"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}

      {/* Delete All Confirmation Modal */}
      {!isViewer && showClearConfirm && (
        <div 
          onClick={() => setShowClearConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-6 overflow-hidden cursor-default"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-950/50 flex items-center justify-center text-red-600 dark:text-red-400 flex-shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
              Are you sure you want to permanently delete all <b className="text-rose-600 dark:text-rose-400">{tickets.length} tickets</b>? We strongly recommend exporting your current dataset via the <b>Export</b> button before proceeding[cite: 1].
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleClearAll}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors shadow-sm shadow-rose-600/25 active:scale-[0.98]"
              >
                Yes, Delete All Records
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Due / Past Stage Verification Prompt */}
      {!isViewer && duePrompt && (
        <div 
          onClick={() => handleDismissPrompt(`${duePrompt.ticket.id}_${duePrompt.type}`)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs animate-in fade-in duration-150 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-6 overflow-hidden cursor-default"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400">
                🔔
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-zinc-400">
                  {duePrompt.ticket.ticketId}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {duePrompt.titleText}
                </h3>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-300 mb-3 leading-relaxed">
              <strong className="text-slate-900 dark:text-white font-semibold">{duePrompt.ticket.title}</strong>{" "}
              had <strong>{duePrompt.stageName}</strong> targeted for{" "}
              <span className="font-mono font-semibold text-orange-600 dark:text-orange-400">
                {duePrompt.dueDate}
              </span>
              .
            </p>

            {isRescheduling ? (
              <div className="mb-5 bg-slate-50 dark:bg-zinc-800/80 p-3.5 rounded-xl border border-slate-200 dark:border-white/8 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                  New Target Date
                </label>
                <input
                  type="date"
                  min="1900-01-01"
                  max="2099-12-31"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                />
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => setIsRescheduling(false)}
                    className="px-3 py-1 text-xs text-slate-500 dark:text-zinc-400 hover:text-slate-800"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => handleSaveReschedule(duePrompt)}
                    disabled={!rescheduleDate}
                    className="px-3 py-1 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-xs font-semibold"
                  >
                    Save Reschedule
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 mb-2">
                <button
                  onClick={() => handleConfirmPromptSuccess(duePrompt)}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-600/25 active:scale-[0.98]"
                >
                  ✓ Yes, advance to {duePrompt.nextStageName}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsRescheduling(true)}
                    className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-semibold transition-colors"
                  >
                    No, update target date
                  </button>
                  <button
                    onClick={() => handleDismissPrompt(`${duePrompt.ticket.id}_${duePrompt.type}`)}
                    className="py-2 px-3 rounded-xl text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 text-xs font-medium"
                    title="Remind me next time"
                  >
                    Later
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}