import { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import { Ticket } from "./types";
import { deriveStage } from "./utils";
import BoardView from "./BoardView";
import CardView from "./CardView";
import CalendarView from "./CalendarView";
import ListView from "./ListView";
import TicketModal from "./TicketModal";
import LoginPage from "./LoginPage";
import TicketGantt from "./TicketGantt";

const STORAGE_KEY = "ngn-tickets";
const THEME_KEY = "ngn-theme";

function syncTicketStages(tickets: Ticket[]): Ticket[] {
  return tickets.map((t) => {
    if (t.stageOverride) return t;
    const derived = deriveStage(t);
    return t.currentStage !== derived ? { ...t, currentStage: derived } : t;
  });
}

function loadTickets(): Ticket[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Ticket[];
    return syncTicketStages(parsed);
  } catch {
    return [];
  }
}

function saveTickets(tickets: Ticket[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
}

function normalizeDate(val: any): string {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "number") {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return s;
}

type Tab = "home" | "board" | "records" | "calendar";

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>(loadTickets);
  const [tab, setTab] = useState<Tab>("home");
  const [search, setSearch] = useState("");
  const [editingTicket, setEditingTicket] = useState<Ticket | null | undefined>(undefined);
  const [ganttTicket, setGanttTicket] = useState<Ticket | null>(null);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    return (localStorage.getItem(THEME_KEY) as "light" | "dark") || "dark";
  });

  const importRef = useRef<HTMLInputElement>(null);

  // Auto-sync stages on mount and when tickets change
  useEffect(() => {
    setTickets((prev) => syncTicketStages(prev));
  }, []);

  useEffect(() => {
    saveTickets(tickets);
  }, [tickets]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // Close Gantt modal on Escape key press
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && ganttTicket) {
        setGanttTicket(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [ganttTicket]);

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function handleSave(t: Ticket) {
    const finalTicket = t.stageOverride ? t : { ...t, currentStage: deriveStage(t) };
    setTickets((prev) => {
      const exists = prev.find((x) => x.id === finalTicket.id);
      if (exists) return prev.map((x) => (x.id === finalTicket.id ? finalTicket : x));
      return [...prev, finalTicket];
    });
    setEditingTicket(undefined);
  }

  function handleDelete(id: string) {
    setTickets((prev) => prev.filter((t) => t.id !== id));
    setEditingTicket(undefined);
  }

  function exportXLSX() {
    if (tickets.length === 0) {
      alert("No tickets available to export.");
      return;
    }

    const rows = tickets.map((t) => {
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
        "Staging Date": t.stagingDate || "",
        "QA Date": t.qaDate || "",
        "UAT Date": t.uatDate || "",
        "Go-Live Date": t.goLiveDate || "",
        "Stage Override": t.stageOverride ? "Yes" : "No",
        "Notes": t.notes || "",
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
    XLSX.utils.book_append_sheet(workbook, worksheet, "NGN Tickets");

    const fileName = `ngn-tickets-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  }

  function importXLSX(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const buffer = ev.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: "" });

        const parsedTickets: Ticket[] = rawRows
          .map((row) => {
            const r: Record<string, any> = {};
            Object.keys(row).forEach((k) => {
              r[k.trim().toLowerCase()] = row[k];
            });

            const ticketId = String(r["ticket id"] || r["ticketid"] || r["id"] || "").trim();
            const title = String(r["title"] || r["summary"] || "").trim();

            if (!ticketId && !title) return null;

            const commLog: { id: string; date: string; status: any; note?: string }[] = [];
            const rawHistory = String(r["commercial history"] || "").trim();

            if (rawHistory) {
              rawHistory.split(" | ").forEach((entry, idx) => {
                const match = entry.match(/^\[(.*?)\]\s*([^:]+)(?::\s*(.*))?$/);
                if (match) {
                  commLog.push({
                    id: `comm-import-${Date.now()}-${idx}`,
                    date: normalizeDate(match[1]?.trim()),
                    status: match[2]?.trim() || "Sent",
                    note: match[3]?.trim() || "",
                  });
                }
              });
            } else if (r["commercial status"] || r["commercial date"]) {
              commLog.push({
                id: `comm-import-${Date.now()}-0`,
                date: normalizeDate(r["commercial date"]),
                status: r["commercial status"] || "Sent",
                note: "",
              });
            }

            const createdAt = normalizeDate(r["created at"] || r["created"]);
            const createdTimestamp = createdAt ? new Date(createdAt).getTime() || Date.now() : Date.now();
            const stageOverride = String(r["stage override"]).toLowerCase() === "yes";

            const partialTicket = {
              id: ticketId || `ticket-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              ticketId: ticketId || "NGN-0000",
              title: title || "Untitled",
              createdAt,
              createdTimestamp,
              conceptNoteDate: normalizeDate(r["concept note date"]),
              conceptNoteSameAsCreated: false,
              brdCreationDate: normalizeDate(r["brd creation date (ksl)"] || r["brd creation date"]),
              brdApprovalDate: normalizeDate(r["brd approval date (nagad)"] || r["brd approval date"]),
              commercialApprovalLog: commLog,
              stagingDate: normalizeDate(r["staging date"]),
              qaDate: normalizeDate(r["qa date"]),
              uatDate: normalizeDate(r["uat date"]),
              goLiveDate: normalizeDate(r["go-live date"] || r["go live date"]),
              stageOverride,
              notes: String(r["notes"] || ""),
            };

            const currentStage = stageOverride
              ? r["current stage"] || "Concept"
              : deriveStage(partialTicket);

            return {
              ...partialTicket,
              currentStage,
            };
          })
          .filter((t): t is Ticket => t !== null);

        if (parsedTickets.length > 0) {
          setTickets((prev) => {
            const map = new Map(prev.map((t) => [t.ticketId || t.id, t]));
            parsedTickets.forEach((t) => map.set(t.ticketId || t.id, t));
            return syncTicketStages(Array.from(map.values()));
          });
        } else {
          alert("No valid ticket rows found. Check column headers in your XLSX sheet.");
        }
      } catch (err) {
        console.error(err);
        alert("Failed to parse XLSX file.");
      }
    };

    reader.readAsArrayBuffer(file);
    e.target.value = "";
  }

  const filtered = tickets.filter((t) => {
    const q = search.toLowerCase();
    return !q || t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q);
  });

  if (!loggedIn) {
    return <LoginPage onLogin={() => setLoggedIn(true)} />;
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-white overflow-hidden transition-colors">
      {/* Top bar */}
      <header className="flex-shrink-0 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-zinc-950">
        <div className="flex items-center gap-3 px-5 h-13 border-b border-slate-100 dark:border-white/5">
          {/* Logo */}
          <div className="flex items-center gap-2 mr-2">
            <div className="w-6 h-6 rounded-md bg-orange-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-orange-600/30">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <rect x="1" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.95" />
                <rect x="7" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
                <rect x="1" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
                <rect x="7" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.35" />
              </svg>
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">NGN Board</span>
              <span className="text-xs text-slate-500 dark:text-zinc-500 ml-1">SPD Tracker</span>
            </div>
          </div>

          {/* Tab nav */}
          <nav className="flex bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg p-0.5 gap-0.5">
            {(
              [
                { key: "home",     label: "Home",     icon: "⊞" },
                { key: "board",    label: "Board",    icon: "⋮⋮" },
                { key: "records",  label: "Records",  icon: "≡" },
                { key: "calendar", label: "Calendar", icon: "▦" },
              ] as { key: Tab; label: string; icon: string }[]
            ).map(({ key, label, icon }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  tab === key
                    ? "bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                }`}
              >
                <span className="text-[10px] opacity-60">{icon}</span>
                {label}
              </button>
            ))}
          </nav>

          {/* Search */}
          {tab !== "calendar" && tab !== "records" && (
            <div className="relative flex-1 max-w-xs">
              <svg
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-600"
                width="13" height="13" viewBox="0 0 13 13" fill="none"
              >
                <circle cx="5.5" cy="5.5" r="4" stroke="currentColor" strokeWidth="1.5" />
                <path d="M9 9l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                className="w-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg pl-8 pr-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors"
                placeholder="Search by ID or title…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}

          <div className="flex-1" />

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/8 transition-colors"
          >
            {theme === "dark" ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="5" />
                <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          {/* Export / Import */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={exportXLSX}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-white dark:bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-slate-200 dark:border-white/8"
            >
              Export
            </button>
            <button
              onClick={() => importRef.current?.click()}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-white dark:bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-slate-200 dark:border-white/8"
            >
              Import
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".xlsx, .xls"
              className="hidden"
              onChange={importXLSX}
            />
          </div>

          {/* New ticket */}
          <button
            onClick={() => setEditingTicket(null)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 active:scale-95 transition-all text-xs font-semibold text-white shadow-md shadow-orange-600/25"
          >
            <span className="text-base leading-none -mt-px">+</span>
            New Ticket
          </button>
        </div>
      </header>

      {/* Main content */}
      {filtered.length === 0 && tickets.length === 0 && tab !== "calendar" && tab !== "records" ? (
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
            Add your first ticket to start tracking its lifecycle from concept note through go-live.
          </p>
          <button
            onClick={() => setEditingTicket(null)}
            className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-sm font-semibold text-white transition-colors shadow-lg shadow-orange-600/30"
          >
            + New Ticket
          </button>
        </div>
      ) : tab === "home" ? (
        <CardView 
          tickets={filtered} 
          onOpen={(t) => setEditingTicket(t)} 
          onOpenGantt={(t) => setGanttTicket(t)} 
        />
      ) : tab === "board" ? (
        <BoardView 
          tickets={filtered} 
          onOpen={(t) => setEditingTicket(t)} 
          onOpenGantt={(t) => setGanttTicket(t)} 
        />
      ) : tab === "records" ? (
        <ListView tickets={tickets} onOpen={(t) => setEditingTicket(t)} />
      ) : (
        <CalendarView tickets={tickets} onOpen={(t) => setEditingTicket(t)} />
      )}

      {/* Ticket modal */}
      {editingTicket !== undefined && (
        <TicketModal
          ticket={editingTicket}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditingTicket(undefined)}
        />
      )}

      {/* Gantt modal */}
      {ganttTicket && (
        <div
          onClick={() => setGanttTicket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/70 backdrop-blur-sm cursor-default"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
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
    </div>
  );
}