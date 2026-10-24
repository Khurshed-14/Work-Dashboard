import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import * as XLSX from "xlsx";
import { Ticket, Stage, CommercialEntry, CommercialStatus, ResponsibleParty } from "@/types/types";
import { deriveStage, deriveResponsibleParty } from "@/features/tickets/utils/utils";
import BoardView from "@/views/BoardView";
import CardView from "@/views/CardView";
import CalendarView from "@/views/CalendarView";
import ListView from "@/views/ListView";
import RoadmapView from "@/views/RoadmapView";
import ReleaseDatesView from "@/views/ReleaseDatesView";
import ChatbotView from "@/features/ai-assistant/components/ChatbotView";
import MultiGanttView from "@/views/MultiGanttView";
import TicketModal from "@/components/ui/TicketModal";
import LoginPage from "@/features/auth/components/LoginPage";
import TicketGantt from "@/features/tickets/components/TicketGantt";
import ChangePasswordModal from "@/components/ui/ChangePasswordModal";
import SplashScreen from "@/components/ui/SplashScreen";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useTickets } from "@/features/tickets/hooks/useTickets";

const THEME_KEY = "ngn-theme";

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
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
  if (!s || s === "—" || s === "-" || s === "null" || s === "undefined") return "";
  if (s.toUpperCase() === "N/A" || s.toUpperCase() === "NA") return "N/A";
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = String(isoMatch[2]).padStart(2, "0");
    const d = String(isoMatch[3]).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "number" || (!isNaN(Number(s)) && !s.includes("-") && !s.includes("/"))) {
    const num = Number(val);
    try {
      if (XLSX.SSF && typeof XLSX.SSF.parse_date_code === "function") {
        const parsed = XLSX.SSF.parse_date_code(num);
        if (parsed && parsed.y && parsed.m && parsed.d) {
          return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
        }
      }
    } catch {
      const jsDate = new Date(Math.round((num - 25569) * 86400 * 1000));
      if (!isNaN(jsDate.getTime())) {
        return `${jsDate.getUTCFullYear()}-${String(jsDate.getUTCMonth() + 1).padStart(2, "0")}-${String(jsDate.getUTCDate()).padStart(2, "0")}`;
      }
    }
  }
  const nameMonthMatch = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})/);
  if (nameMonthMatch) {
    const day = String(nameMonthMatch[1]).padStart(2, "0");
    const monKey = nameMonthMatch[2].toLowerCase();
    const month = MONTH_MAP[monKey] || MONTH_MAP[monKey.slice(0, 3)] || "01";
    let yr = nameMonthMatch[3];
    if (yr.length === 2) yr = Number(yr) < 50 ? `20${yr}` : `19${yr}`;
    return `${yr}-${month}-${day}`;
  }
  const slashMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let yr = slashMatch[3];
    if (yr.length === 2) yr = Number(yr) < 50 ? `20${yr}` : `19${yr}`;
    if (p1 > 12) return `${yr}-${String(p2).padStart(2, "0")}-${String(p1).padStart(2, "0")}`;
    if (p2 > 12) return `${yr}-${String(p1).padStart(2, "0")}-${String(p2).padStart(2, "0")}`;
    return `${yr}-${String(p2).padStart(2, "0")}-${String(p1).padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  }
  return s;
}

function parseCommercialEntries(historyStr?: string, statusStr?: string, dateVal?: any): CommercialEntry[] {
  const entries: CommercialEntry[] = [];
  if (historyStr && historyStr.trim()) {
    const segments = historyStr.split("|");
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i].trim();
      const match = seg.match(/^\[(.*?)\]\s*([^:]+)(?::\s*(.*))?$/);
      if (match) {
        entries.push({ id: `comm_${Date.now()}_${i}`, date: parseExcelDate(match[1]), status: match[2].trim() as CommercialStatus, note: match[3]?.trim() || undefined });
      }
    }
  }
  if (entries.length === 0 && statusStr && statusStr.trim()) {
    entries.push({ id: `comm_${Date.now()}_0`, date: parseExcelDate(dateVal), status: statusStr.trim() as CommercialStatus, note: undefined });
  }
  return entries;
}

type Tab = "home" | "board" | "records" | "roadmap" | "multigantt" | "releases" | "calendar" | "chat";
type PromptStageType = "ksl" | "staging" | "qastart" | "qa" | "uat" | "golive";

interface DuePromptState {
  ticket: Ticket;
  type: PromptStageType;
  titleText: string;
  stageName: string;
  nextStageName: string;
  dueDate: string;
}

const NAV_ITEMS: { key: Tab; label: string; icon: string; description: string }[] = [
  { key: "home", label: "Home", icon: "⊞", description: "Overview and sorted ticket cards" },
  { key: "board", label: "Board", icon: "⋮⋮", description: "Kanban workflow stages and transitions" },
  { key: "records", label: "Records", icon: "≡", description: "Spreadsheet grid and advanced filtering" },
  { key: "roadmap", label: "Roadmap", icon: "⚑", description: "Selected roadmap activities and milestones" },
  { key: "multigantt", label: "Multi Gantt", icon: "▤", description: "Compare multiple ticket timelines on one canvas" },
  { key: "releases", label: "Release Dates", icon: "◷", description: "Upcoming delivery pipeline from KonaSL" },
  { key: "calendar", label: "Calendar", icon: "▦", description: "Monthly schedule and go-live timelines" },
  { key: "chat", label: "AI Assistant", icon: "✦", description: "Query tickets with Gemini natural language" },
];

const EXPORT_AVAILABLE_COLUMNS: any[] = [
  { key: "ticketId", label: "Ticket ID", getValue: (t: Ticket) => t.ticketId },
  { key: "title", label: "Title", getValue: (t: Ticket) => t.title },
  { key: "responsibleParty", label: "Responsible Party", getValue: (t: Ticket) => t.responsibleParty || "Unassigned" },
  { key: "functionalOwner", label: "Requirement Functional Owner", getValue: (t: Ticket) => t.functionalOwner || "" },
  { key: "currentStage", label: "Current Stage", getValue: (t: Ticket) => t.currentStage },
  { key: "isRoadmapActivity", label: "Roadmap Activity", getValue: (t: Ticket) => (t.isRoadmapActivity ? "Yes" : "No") },
  { key: "createdAt", label: "Concept Note Creation Date", getValue: (t: Ticket) => t.createdAt || "" },
  { key: "conceptNoteDate", label: "Concept Note to KSL Date", getValue: (t: Ticket) => t.conceptNoteDate || "" },
  { key: "brdCreationDate", label: "BRD Creation Date (KSL)", getValue: (t: Ticket) => t.brdCreationDate || "" },
  { key: "brdApprovalDate", label: "BRD Approval Date (Nagad)", getValue: (t: Ticket) => t.brdApprovalDate || "" },
  { key: "commercialStatus", label: "Commercial Status", getValue: (t: Ticket) => t.commercialApprovalLog[t.commercialApprovalLog.length - 1]?.status || "" },
  { key: "commercialDate", label: "Commercial Date", getValue: (t: Ticket) => t.commercialApprovalLog[t.commercialApprovalLog.length - 1]?.date || "" },
  { key: "commercialHistory", label: "Commercial History", getValue: (t: Ticket) => t.commercialApprovalLog.map((e) => `[${e.date}] ${e.status}${e.note ? `: ${e.note}` : ""}`).join(" | ") },
  { key: "kslReleaseDate", label: "Release from KSL", getValue: (t: Ticket) => t.kslReleaseDate || "" },
  { key: "stagingDate", label: "Staging Date", getValue: (t: Ticket) => t.stagingDate || "" },
  { key: "qaStartDate", label: "QA Start Date", getValue: (t: Ticket) => t.qaStartDate || "" },
  { key: "qaDate", label: "QA Completion Date", getValue: (t: Ticket) => t.qaDate || "" },
  { key: "uatDate", label: "UAT Date", getValue: (t: Ticket) => t.uatDate || "" },
  { key: "goLiveDate", label: "Go-Live Date", getValue: (t: Ticket) => t.goLiveDate || "" },
  { key: "notes", label: "Remarks", getValue: (t: Ticket) => t.notes || "" },
];

export default function App() {
  const { loggedIn, userEmail, isViewer, checkingAuth, login, logout } = useAuth();
  const { 
    tickets, 
    isLoading, 
    setTickets, 
    handleUpdateTicket, 
    handleSaveTicket, 
    handleDeleteTicket, 
    handleClearAllTickets, 
    handleUpsertTicketsBatch 
  } = useTickets();

  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<Tab>("home");
  const [search, setSearch] = useState("");
  const [roadmapOnlyFilter, setRoadmapOnlyFilter] = useState(false);
  const [editingTicket, setEditingTicket] = useState<Ticket | null | undefined>(undefined);
  const [ganttTicket, setGanttTicket] = useState<Ticket | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [exportScope, setExportScope] = useState<"all" | "roadmap" | "selected">("all");
  const [exportSelectedTicketIds, setExportSelectedTicketIds] = useState<string[]>([]);
  const [exportSelectedFieldKeys, setExportSelectedFieldKeys] = useState<string[]>(() => EXPORT_AVAILABLE_COLUMNS.map((c) => c.key));
  const [exportTicketSearch, setExportTicketSearch] = useState("");
  const [duePrompt, setDuePrompt] = useState<DuePromptState | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>("");
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [promptDismissedKeys, setPromptDismissedKeys] = useState<string[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">(() => (localStorage.getItem(THEME_KEY) as "light" | "dark") || "dark");
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setSearch(""); }, [tab]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark"); else root.classList.remove("dark");
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (showNavDrawer) setShowNavDrawer(false);
        else if (showClearConfirm) setShowClearConfirm(false);
        else if (showExportModal) setShowExportModal(false);
        else if (showChangePassword) setShowChangePassword(false);
        else if (ganttTicket) setGanttTicket(null);
        else if (duePrompt) handleDismissPrompt(`${duePrompt.ticket.id}_${duePrompt.type}`);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showNavDrawer, showClearConfirm, showExportModal, showChangePassword, ganttTicket, duePrompt]);

  useEffect(() => {
    if (!loggedIn || isLoading || isViewer || duePrompt) return;
    const today = getTodayString();
    const candidates: any[] = [
      { type: "ksl", match: (t: Ticket) => t.currentStage === "Release from KSL" && Boolean(t.kslReleaseDate && t.kslReleaseDate < today), titleText: "Was Release Provided from KSL?", stageName: "Release from KSL", nextStageName: "Staging", getDate: (t: Ticket) => t.kslReleaseDate || "" },
      { type: "staging", match: (t: Ticket) => t.currentStage === "Staging" && Boolean(t.stagingDate && t.stagingDate < today), titleText: "Was Staging Deployment completed?", stageName: "Staging Deployment", nextStageName: "QA Start", getDate: (t: Ticket) => t.stagingDate || "" },
      { type: "qastart", match: (t: Ticket) => t.currentStage === "QA Start" && Boolean(t.qaStartDate && t.qaStartDate < today), titleText: "Did QA Testing start?", stageName: "QA Start", nextStageName: "QA Completion", getDate: (t: Ticket) => t.qaStartDate || "" },
      { type: "qa", match: (t: Ticket) => t.currentStage === "QA Completion" && Boolean(t.qaDate && t.qaDate < today), titleText: "Was QA completed?", stageName: "QA Completion", nextStageName: "UAT", getDate: (t: Ticket) => t.qaDate || "" },
      { type: "uat", match: (t: Ticket) => t.currentStage === "UAT" && Boolean(t.uatDate && t.uatDate < today), titleText: "Was UAT Approved?", stageName: "UAT Approval", nextStageName: "Projected to Go Live", getDate: (t: Ticket) => t.uatDate || "" },
      { type: "golive", match: (t: Ticket) => t.currentStage === "Projected to Go Live" && Boolean(t.goLiveDate && t.goLiveDate < today), titleText: "Did this ticket go live?", stageName: "Projected to Go Live", nextStageName: "Live", getDate: (t: Ticket) => t.goLiveDate || "" },
    ];
    for (const c of candidates) {
      const found = tickets.find((t) => c.match(t) && !promptDismissedKeys.includes(`${t.id}_${c.type}`));
      if (found) {
        setDuePrompt({ ticket: found, type: c.type, titleText: c.titleText, stageName: c.stageName, nextStageName: c.nextStageName, dueDate: c.getDate(found) });
        setRescheduleDate(today);
        setIsRescheduling(false);
        break;
      }
    }
  }, [tickets, loggedIn, isLoading, isViewer, promptDismissedKeys, duePrompt]);

  async function handleLogout() {
    setShowNavDrawer(false);
    await logout();
    setTickets([]);
  }

  function handleConfirmPromptSuccess(prompt: DuePromptState) {
    if (isViewer) return;
    const today = getTodayString();
    const updated: Ticket = { ...prompt.ticket, stageOverride: false };
    switch (prompt.type) {
      case "ksl": updated.stagingDate = today; break;
      case "staging": updated.qaStartDate = today; break;
      case "qastart": updated.qaDate = today; break;
      case "qa": updated.uatDate = today; break;
      case "uat": updated.goLiveDate = prompt.ticket.goLiveDate || today; break;
      case "golive": updated.goLiveDate = today; updated.currentStage = "Live"; break;
    }
    updated.currentStage = deriveStage(updated);
    if (!updated.responsiblePartyOverride) {
      const derived = deriveResponsibleParty(updated.currentStage, updated);
      updated.responsibleParty = (derived as ResponsibleParty) || "Unassigned";
    }
    handleUpdateTicket(updated);
    setDuePrompt(null);
    setIsRescheduling(false);
  }

  function handleSaveReschedule(prompt: DuePromptState) {
    if (isViewer || !rescheduleDate) return;
    const updated: Ticket = { ...prompt.ticket, stageOverride: false };
    switch (prompt.type) {
      case "ksl": updated.kslReleaseDate = rescheduleDate; break;
      case "staging": updated.stagingDate = rescheduleDate; break;
      case "qastart": updated.qaStartDate = rescheduleDate; break;
      case "qa": updated.qaDate = rescheduleDate; break;
      case "uat": updated.uatDate = rescheduleDate; break;
      case "golive": updated.goLiveDate = rescheduleDate; break;
    }
    updated.currentStage = deriveStage(updated);
    if (!updated.responsiblePartyOverride) {
      const derived = deriveResponsibleParty(updated.currentStage, updated);
      updated.responsibleParty = (derived as ResponsibleParty) || "Unassigned";
    }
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
    window.requestAnimationFrame(() => { window.requestAnimationFrame(() => { root.classList.remove("disable-transitions"); }); });
  }

  async function handleSave(t: Ticket) {
    if (isViewer) return;
    setEditingTicket(undefined);
    await handleSaveTicket(t);
  }

  async function handleDelete(id: string) {
    if (isViewer) return;
    setEditingTicket(undefined);
    await handleDeleteTicket(id);
  }

  async function handleClearAll() {
    if (isViewer) return;
    setShowClearConfirm(false);
    await handleClearAllTickets();
  }

  function openExportModal() {
    if (tickets.length === 0) { alert("No tickets available to export."); return; }
    setExportScope("all");
    setExportSelectedTicketIds(tickets.map((t) => t.id));
    setExportSelectedFieldKeys(EXPORT_AVAILABLE_COLUMNS.map((c) => c.key));
    setExportTicketSearch("");
    setShowExportModal(true);
  }

  function handlePerformExport() {
    if (exportSelectedFieldKeys.length === 0) { alert("Please select at least one field to export."); return; }
    let sourceTickets: Ticket[] = [];
    if (exportScope === "all") sourceTickets = tickets;
    else if (exportScope === "roadmap") sourceTickets = tickets.filter((t) => Boolean(t.isRoadmapActivity));
    else sourceTickets = tickets.filter((t) => exportSelectedTicketIds.includes(t.id));
    if (sourceTickets.length === 0) { alert("No tickets match your export selection."); return; }
    const activeColumns = EXPORT_AVAILABLE_COLUMNS.filter((col) => exportSelectedFieldKeys.includes(col.key));
    const rows = sourceTickets.map((t, index) => {
      const rowData: Record<string, any> = { SL: index + 1 };
      activeColumns.forEach((col) => { rowData[col.label] = col.getValue(t); });
      return rowData;
    });
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const colWidths = Object.keys(rows[0] || {}).map((key) => {
      const maxLen = Math.max(key.length, ...rows.map((r) => String(r[key as keyof typeof r] || "").length));
      return { wch: Math.min(Math.max(maxLen + 3, key === "SL" ? 6 : 12), 45) };
    });
    worksheet["!cols"] = colWidths;
    const workbook = XLSX.utils.book_new();
    const sheetName = exportScope === "roadmap" ? "Roadmap Tickets" : "NGN Tickets";
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    const suffix = exportScope === "roadmap" ? "roadmap" : exportScope === "selected" ? "custom" : "all";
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
            await handleUpsertTicketsBatch(data);
          }
        } catch { alert("Failed to parse JSON file."); }
      };
      reader.readAsText(file);
    } else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls") || fileName.endsWith(".csv")) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const data = new Uint8Array(ev.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: "array", cellDates: false, raw: true });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: "" });
          if (!Array.isArray(rows) || rows.length === 0) { alert("No data found in the imported spreadsheet."); return; }
          const parsedTickets: Ticket[] = rows.map((r, i) => {
            const rawId = String(r["Ticket ID"] || r["NGN ID"] || r["ID"] || `PROJECT-${i + 1}`).trim();
            const rawTitle = String(r["Title"] || r["Feature/Task Name"] || r["Feature Name"] || "Untitled").trim();
            let currentStage = (r["Current Stage"] || r["Stage"] || r["Status"] || "Concept") as Stage;
            if ((currentStage as string) === "Pending Go Live") currentStage = "Projected to Go Live";
            else if ((currentStage as string) === "QA") currentStage = "QA Completion";
            const createdAt = parseExcelDate(r["Concept Note Creation Date"] ?? r["CN Creation Date"] ?? r["Creation Date"] ?? r["Created At"] ?? r["Concept Note received from Business"]);
            const conceptNoteDate = parseExcelDate(r["Concept Note to KSL Date"] ?? r["Concept Note to KonaSL / Jira Creation Date"] ?? r["CN to KSL Date"] ?? r["Concept Note Date"] ?? r["Concept Note to KSL"] ?? r["Concept Note provided (NGN Creation)"]);
            const brdCreationDate = parseExcelDate(r["BRD Creation Date (KSL)"] ?? r["BRD Creation Date"] ?? r["BRD Draft Date"] ?? r["BRD Draft"]);
            const brdApprovalDate = parseExcelDate(r["BRD Approval Date (Nagad)"] ?? r["BRD Approval Date"] ?? r["BRD Approval"] ?? r["BRD Finalization Date (from Nagad to KSL)"]);
            const kslReleaseDate = parseExcelDate(r["Release from KSL"] ?? r["Release from KonaSL"] ?? r["KSL Release Date"] ?? r["KSL Release"]);
            const stagingDate = parseExcelDate(r["Staging Date"] ?? r["Staging Deployment"] ?? r["Staging"] ?? r["Deployment on Nagad Staging Server"]);
            const qaStartDate = parseExcelDate(r["QA Start Date"] ?? r["QA Start"]);
            const qaDate = parseExcelDate(r["QA Completion Date"] ?? r["QA Date"] ?? r["QA Release Date (from KSL to Nagad)"]);
            const uatDate = parseExcelDate(r["UAT Date"] ?? r["UAT Approval Date"] ?? r["UAT Completion Date"] ?? r["UAT Approval"]);
            const goLiveDate = parseExcelDate(r["Go-Live Date"] ?? r["Go Live Date"] ?? r["Go-Live"] ?? r["Live Date"] ?? r["Deployment on Nagad Production Server"]);
            const notes = String(r["Remarks"] || r["Notes"] || "").trim();
            const commHistory = r["Commercial History"] || "";
            const commStatus = r["Commercial Status"] || r["Commercial Proposal Status"] || "";
            const commDate = r["Commercial Date"] || "";
            const commercialApprovalLog = parseCommercialEntries(commHistory, commStatus, commDate);
            const isRoadmapActivity = String(r["Roadmap Activity"] || r["Roadmap"]).toLowerCase() === "yes";
            const isStageOverridden = String(r["Stage Override"]).toLowerCase() === "yes";
            const functionalOwner = String(r["Requirement Functional Owner"] ?? r["Functional Owner"] ?? r["Owner"] ?? r["Requirement Owner"] ?? r["Team"] ?? "").trim();
            const rawResponsibleParty = (r["Responsible Party"] ?? r["Current Responsible Party"] ?? r["Currently Responsible"] ?? r["Responsible"] ?? r["Party"] ?? "").toString().trim();
            const isPartyOverridden = String(r["Responsible Party Override"] ?? "").toLowerCase() === "yes" || Boolean(rawResponsibleParty && (rawResponsibleParty === "Nagad" || rawResponsibleParty === "KonaSL"));
            const autoStage = deriveStage({ conceptNoteDate, brdCreationDate, brdApprovalDate, commercialApprovalLog, kslReleaseDate, stagingDate, qaStartDate, qaDate, uatDate, goLiveDate });
            const effectiveStage = isStageOverridden ? currentStage : autoStage;
            const autoResponsibleParty = deriveResponsibleParty(effectiveStage, { conceptNoteDate });
            const effectiveResponsibleParty: ResponsibleParty = rawResponsibleParty === "Nagad" || rawResponsibleParty === "KonaSL" ? (rawResponsibleParty as ResponsibleParty) : (autoResponsibleParty as ResponsibleParty) || "Unassigned";
            return { id: `t_${Date.now()}_${i}`, ticketId: rawId, title: rawTitle, createdAt, createdTimestamp: Date.now() - (rows.length - i) * 60000, conceptNoteDate, conceptNoteSameAsCreated: Boolean(createdAt && createdAt === conceptNoteDate), brdCreationDate, brdApprovalDate, commercialApprovalLog, kslReleaseDate, stagingDate, qaStartDate, qaDate, uatDate, goLiveDate, currentStage: effectiveStage, stageOverride: isStageOverridden, responsibleParty: effectiveResponsibleParty, responsiblePartyOverride: isPartyOverridden, functionalOwner: functionalOwner || undefined, notes, isRoadmapActivity };
          });
          setTickets((prev) => {
            const map = new Map(prev.map((t) => [t.ticketId, t]));
            parsedTickets.forEach((t) => map.set(t.ticketId, t));
            return Array.from(map.values());
          });
          await handleUpsertTicketsBatch(parsedTickets);
        } catch (err: any) {
          alert(`Failed to parse the Excel file: ${err?.message || "Please ensure it has valid columns."}`);
        }
      };
      reader.readAsArrayBuffer(file);
    }
    e.target.value = "";
  }

  const roadmapCount = useMemo(() => tickets.filter((t) => Boolean(t.isRoadmapActivity)).length, [tickets]);
  const displayedTickets = useMemo(() => {
    let list = tickets;
    if (roadmapOnlyFilter && tab !== "roadmap") list = list.filter((t) => Boolean(t.isRoadmapActivity));
    const q = search.toLowerCase().trim();
    if (q) list = list.filter((t) => t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q) || (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q)));
    return list;
  }, [tickets, roadmapOnlyFilter, tab, search]);
  const currentTabMeta = useMemo(() => NAV_ITEMS.find((item) => item.key === tab) || NAV_ITEMS[0], [tab]);
  const exportFilteredTickets = useMemo(() => {
    const q = exportTicketSearch.toLowerCase().trim();
    if (!q) return tickets;
    return tickets.filter((t) => t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q) || (t.functionalOwner && t.functionalOwner.toLowerCase().includes(q)));
  }, [tickets, exportTicketSearch]);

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
      <>
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
        <LoginPage onLogin={() => { void login(); setShowSplash(true); }} theme={theme} onToggleTheme={toggleTheme} />
      </>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-white overflow-hidden">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      <header className="flex-shrink-0 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-950 z-20">
        <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 h-13">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button onClick={() => setShowNavDrawer(true)} aria-label="Open navigation menu" title="Menu" className="p-1.5 sm:p-2 -ml-1 rounded-xl text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200/80 dark:border-white/8 transition-colors flex items-center justify-center flex-shrink-0 cursor-pointer">
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="5" x2="17" y2="5" />
                <line x1="3" y1="10" x2="17" y2="10" />
                <line x1="3" y1="15" x2="17" y2="15" />
              </svg>
            </button>
            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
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
                  {isViewer && <span className="text-[9px] font-semibold tracking-wider uppercase px-1 py-0.2 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 rounded">Viewer</span>}
                </div>
                <span className="text-[10px] text-slate-500 dark:text-zinc-500 block leading-tight">SPD Tracker</span>
              </div>
            </div>
            <div className="h-4 w-px bg-slate-200 dark:bg-zinc-800 hidden md:block" />
            <button onClick={() => setShowNavDrawer(true)} className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-zinc-900 hover:bg-slate-200/80 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 transition-colors group cursor-pointer text-left" title="Click to switch view">
              <span className="text-xs opacity-70">{currentTabMeta.icon}</span>
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">{currentTabMeta.label}</span>
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-slate-400 group-hover:text-slate-600 dark:group-hover:text-zinc-300 transition-colors ml-0.5">
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {tab !== "calendar" && tab !== "records" && tab !== "roadmap" && tab !== "releases" && tab !== "multigantt" && tab !== "chat" && (
              <div className="relative w-32 md:w-44 lg:w-56 hidden sm:block">
                <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-600" width="12" height="12" viewBox="0 0 13 13" fill="none">
                  <circle cx="5.5" cy="5.5" r="4" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M9 9l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <input className="w-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg pl-7 pr-2 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            )}
            {tab !== "roadmap" && tab !== "releases" && tab !== "multigantt" && tab !== "chat" && (
              <button onClick={() => setRoadmapOnlyFilter((prev) => !prev)} title="Show only Roadmap-active tickets" className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${roadmapOnlyFilter ? "bg-orange-600 text-white border-orange-600 shadow-sm shadow-orange-600/30" : "bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-orange-500 dark:hover:border-orange-500"}`}>
                <span className="text-[11px]">⚑</span>
                <span className="hidden xl:inline">Roadmap Only</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${roadmapOnlyFilter ? "bg-white/20 text-white font-bold" : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"}`}>{roadmapCount}</span>
              </button>
            )}
            <button onClick={toggleTheme} aria-label="Toggle theme" className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 transition-colors cursor-pointer">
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
            <button onClick={openExportModal} className="hidden sm:inline-block px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-white dark:bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-slate-200 dark:border-white/8 cursor-pointer">
              Export
            </button>
            {!isViewer && (
              <>
                <button onClick={() => importRef.current?.click()} className="hidden sm:inline-block px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-white dark:bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-slate-200 dark:border-white/8 cursor-pointer">
                  Import
                </button>
                <input ref={importRef} type="file" accept=".xlsx,.xls,.csv,.json" className="hidden" onChange={handleImportFile} />
              </>
            )}
            {!isViewer && (
              <button onClick={() => setEditingTicket(null)} className="flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 active:scale-95 transition-all text-xs font-semibold text-white shadow-sm shadow-orange-600/25 flex-shrink-0 cursor-pointer">
                <span className="text-sm leading-none font-bold">+</span>
                <span className="hidden sm:inline">New Ticket</span>
              </button>
            )}
          </div>
        </div>
      </header>
      {showNavDrawer && (
        <div onClick={() => setShowNavDrawer(false)} className="fixed inset-0 z-50 bg-slate-900/40 dark:bg-black/70 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150">
          <div onClick={(e) => e.stopPropagation()} className="w-72 sm:w-80 h-full bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-white/10 shadow-2xl flex flex-col p-4 sm:p-5 overflow-y-auto cursor-default animate-in slide-in-from-left duration-200">
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 dark:border-white/8 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-orange-600 flex items-center justify-center shadow-sm shadow-orange-600/30 text-white font-bold text-xs">NGN</div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-none">Navigation</h2>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-500">SPD Tracker Views</span>
                </div>
              </div>
              <button onClick={() => setShowNavDrawer(false)} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors text-base">✕</button>
            </div>
            <div className="space-y-1 sm:space-y-1.5 flex-1 py-1">
              {NAV_ITEMS.map(({ key, label, icon, description }) => {
                const isActive = tab === key;
                return (
                  <button key={key} onClick={() => { setTab(key); setShowNavDrawer(false); }} className={`w-full text-left p-2.5 sm:p-3 rounded-xl border transition-all flex items-start gap-2.5 sm:gap-3 group cursor-pointer ${isActive ? "bg-orange-50 dark:bg-orange-950/40 border-orange-500/40 text-orange-950 dark:text-orange-200 shadow-xs" : "bg-white dark:bg-zinc-900/50 hover:bg-slate-50 dark:hover:bg-zinc-800/80 border-transparent hover:border-slate-200 dark:hover:border-white/8 text-slate-700 dark:text-zinc-300"}`}>
                    <div className={`w-7 sm:w-8 h-7 sm:h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0 transition-colors ${isActive ? "bg-orange-600 text-white shadow-xs shadow-orange-600/30" : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 group-hover:bg-slate-200 dark:group-hover:bg-zinc-700"}`}>{icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold leading-snug ${isActive ? "text-orange-600 dark:text-orange-400" : "text-slate-900 dark:text-white"}`}>{label}</span>
                        {isActive && <span className="w-1.5 h-1.5 rounded-full bg-orange-600 dark:bg-orange-400" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">{description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="sm:hidden pt-2 border-t border-slate-100 dark:border-white/8 space-y-1.5">
              <button onClick={() => { setShowNavDrawer(false); openExportModal(); }} className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors flex items-center gap-2"><span>📥</span><span>Export Tickets to Excel</span></button>
              {!isViewer && (
                <button onClick={() => { setShowNavDrawer(false); importRef.current?.click(); }} className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors flex items-center gap-2"><span>📤</span><span>Import Spreadsheet</span></button>
              )}
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-white/8 mt-2 space-y-2">
              <div className="bg-slate-50 dark:bg-zinc-800/60 p-2.5 sm:p-3 rounded-xl border border-slate-200/80 dark:border-white/5">
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <div className="w-7 sm:w-8 h-7 sm:h-8 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center flex-shrink-0 font-bold text-xs">{userEmail ? userEmail.slice(0, 2).toUpperCase() : "U"}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-zinc-500 tracking-wider">Signed in</span>
                      {isViewer && <span className="text-[9px] font-semibold uppercase px-1.5 py-0.2 bg-slate-200 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300 rounded">Viewer</span>}
                    </div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate mt-0.5">{userEmail || "User Account"}</p>
                  </div>
                </div>
              </div>
              {!isViewer && (
                <button onClick={() => { setShowNavDrawer(false); setShowChangePassword(true); }} className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors flex items-center gap-2 cursor-pointer">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 dark:text-zinc-500">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>Change Password</span>
                </button>
              )}
              <button onClick={handleLogout} className="w-full text-left px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors flex items-center gap-2 cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 15l3 3 3-3" />
                  <path d="M12 12V3" />
                </svg>
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
        <div key={tab} className="view-enter flex-1 flex flex-col min-h-0">
          {tab === "home" && <CardView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} />}
          {tab === "board" && <BoardView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} onUpdateTicket={handleUpdateTicket} />}
          {tab === "records" && <ListView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} onUpdateTicket={handleUpdateTicket} />}
          {tab === "roadmap" && <RoadmapView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} onUpdateTicket={handleUpdateTicket} />}
          {tab === "multigantt" && <MultiGanttView tickets={displayedTickets} onOpenTicket={setEditingTicket} onOpenSoloGantt={setGanttTicket} />}
          {tab === "releases" && <ReleaseDatesView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} />}
          {tab === "calendar" && <CalendarView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} />}
          {tab === "chat" && <ChatbotView tickets={displayedTickets} onOpen={setEditingTicket} onOpenGantt={setGanttTicket} onUpdateTicket={handleUpdateTicket} />}
        </div>
        {editingTicket && <TicketModal ticket={editingTicket} onSave={handleSave} onDelete={handleDelete} onClose={() => setEditingTicket(undefined)} />}
        {ganttTicket && (
          <div
            onClick={() => setGanttTicket(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl p-5 max-h-[90dvh] overflow-y-auto shadow-2xl cursor-default animate-in zoom-in-95"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Ticket Timeline</h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    <span className="font-mono font-semibold">{ganttTicket.ticketId}</span>
                    {ganttTicket.title ? ` · ${ganttTicket.title}` : ""}
                  </p>
                </div>
                <button
                  onClick={() => setGanttTicket(null)}
                  aria-label="Close timeline"
                  className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  ✕
                </button>
              </div>
              <TicketGantt ticket={ganttTicket} />
            </div>
          </div>
        )}
        {showClearConfirm && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Clear all tickets?</h3>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mb-6">This will permanently delete all records from the database. This action cannot be undone.</p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowClearConfirm(false)} className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors">Cancel</button>
                <button onClick={handleClearAll} className="px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-500 rounded-xl transition-colors">Delete All</button>
              </div>
            </div>
          </div>
        )}
        {showExportModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl p-6 max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl animate-in zoom-in-95">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Export Tickets</h3>
              <div className="flex flex-col gap-4 mb-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-zinc-500 uppercase mb-1">Export Scope</label>
                    <div className="flex gap-2">
                      <button onClick={() => setExportScope("all")} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${exportScope === "all" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"}`}>All Tickets</button>
                      <button onClick={() => setExportScope("roadmap")} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${exportScope === "roadmap" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"}`}>Roadmap Only</button>
                      <button onClick={() => setExportScope("selected")} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${exportScope === "selected" ? "bg-orange-600 text-white shadow-sm" : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"}`}>Selected</button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-zinc-500 uppercase mb-1">Filter Tickets</label>
                    <input className="w-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-orange-500" placeholder="Search tickets..." value={exportTicketSearch} onChange={(e) => setExportTicketSearch(e.target.value)} />
                  </div>
                </div>
                {exportScope === "selected" && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-bold text-slate-500 dark:text-zinc-500 uppercase">
                        Select Tickets
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums">
                          {exportSelectedTicketIds.length} selected
                        </span>
                        <button
                          onClick={() => setExportSelectedTicketIds(exportFilteredTickets.map((t) => t.id))}
                          className="text-[10px] font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-500 transition-colors"
                        >
                          Select shown
                        </button>
                        <button
                          onClick={() => setExportSelectedTicketIds([])}
                          className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/8 bg-slate-50/50 dark:bg-zinc-900/50 divide-y divide-slate-100 dark:divide-white/5">
                      {exportFilteredTickets.length === 0 ? (
                        <p className="px-3 py-4 text-xs text-center text-slate-400 dark:text-zinc-500">
                          No tickets match your search.
                        </p>
                      ) : (
                        exportFilteredTickets.map((t) => {
                          const isSelected = exportSelectedTicketIds.includes(t.id);
                          return (
                            <label
                              key={t.id}
                              className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-white dark:hover:bg-zinc-800/60 transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() =>
                                  setExportSelectedTicketIds((prev) =>
                                    isSelected ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                                  )
                                }
                                className="h-3.5 w-3.5 shrink-0 accent-orange-600 cursor-pointer"
                              />
                              <span className="text-[10px] font-mono font-medium text-slate-500 dark:text-zinc-400 shrink-0">
                                {t.ticketId}
                              </span>
                              <span className="text-xs text-slate-700 dark:text-zinc-300 truncate">
                                {t.title || "Untitled"}
                              </span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-zinc-500 uppercase mb-1">Fields to Export</label>
                  <div className="flex flex-wrap gap-2">
                    {EXPORT_AVAILABLE_COLUMNS.map((col) => (
                      <button key={col.key} onClick={() => setExportSelectedFieldKeys(prev => prev.includes(col.key) ? prev.filter(k => k !== col.key) : [...prev, col.key])} className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-all ${exportSelectedFieldKeys.includes(col.key) ? "bg-orange-600 text-white" : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400"}`}>{col.label}</button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowExportModal(false)} className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors">Cancel</button>
                <button onClick={handlePerformExport} className="px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-500 rounded-xl transition-colors">Export to Excel</button>
              </div>
            </div>
          </div>
        )}
        {showChangePassword && (
          <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
        )}
        {duePrompt && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 flex items-center justify-center text-xl">⚠️</div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{duePrompt.titleText}</h3>
              </div>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mb-4">
                Ticket <span className="font-bold text-slate-800 dark:text-zinc-200">{duePrompt.ticket.ticketId}</span> is currently in <span className="font-bold text-slate-800 dark:text-zinc-200">{duePrompt.stageName}</span>.
                The recorded date was <span className="font-bold text-slate-800 dark:text-zinc-200">{duePrompt.dueDate}</span>.
              </p>
              <div className="flex flex-col gap-3">
                <button onClick={() => handleConfirmPromptSuccess(duePrompt)} className="w-full py-2.5 text-sm font-bold text-white bg-orange-600 hover:bg-orange-500 rounded-xl transition-colors">Yes, it moved to {duePrompt.nextStageName}</button>
                <button onClick={() => { setIsRescheduling(true); setRescheduleDate(getTodayString()); }} className="w-full py-2.5 text-sm font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors">Reschedule Date</button>
                <button onClick={() => handleDismissPrompt(`${duePrompt.ticket.id}_${duePrompt.type}`)} className="w-full py-2.5 text-sm font-medium text-slate-500 dark:text-zinc-500 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors">Dismiss</button>
              </div>
              {isRescheduling && (
                <div className="flex flex-col gap-3 mt-4 animate-in slide-in-from-top-2 duration-200">
                  <div className="flex items-center gap-2">
                    <input type="date" className="flex-1 bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-500" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} />
                    <button onClick={() => handleSaveReschedule(duePrompt)} className="px-4 py-2 text-sm font-bold text-white bg-orange-600 hover:bg-orange-500 rounded-xl transition-colors">Save</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
