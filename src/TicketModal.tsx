import { useState, useEffect, useRef } from "react";
import {
  Ticket,
  Stage,
  CommercialEntry,
  CommercialStatus,
  STAGES,
  COMMERCIAL_STATUSES,
  STAGE_META,
  COMMERCIAL_STATUS_META,
} from "./types";
import { deriveStage, formatDate, newId } from "./utils";
import { fetchJiraIssueHistory, formatJiraDateTime, JiraHistoryRecord } from "./jiraService";

interface Props {
  ticket: Ticket | null;
  readOnly?: boolean;
  onSave: (t: Ticket) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const JIRA_DIRECT_URL = (import.meta.env.VITE_JIRA_BASE_URL || "https://jira.mynagad.com:4169").replace(/\/+$/, "");

/**
 * Automatically parses text (e.g., "This issue relates to SQA-1482")
 * and turns any Jira issue key (SQA-1482, NGN-1702, etc.) into an active, clickable link.
 */
function renderLinkedText(text?: string) {
  if (!text) return null;
  const parts = text.split(/([A-Z][A-Z0-9]+-\d+)/g);

  return parts.map((part, i) => {
    if (/^[A-Z][A-Z0-9]+-\d+$/.test(part)) {
      return (
        <a
          key={i}
          href={`${JIRA_DIRECT_URL}/browse/${part}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#0052cc] hover:underline cursor-pointer font-medium"
        >
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

const EMPTY: Omit<Ticket, "id" | "createdTimestamp" | "isRoadmapActivity"> = {
  ticketId: "",
  title: "",
  createdAt: "",
  conceptNoteDate: "",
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
  currentStage: "Concept",
  stageOverride: false,
  notes: "",
};

export default function TicketModal({ ticket, readOnly = false, onSave, onDelete, onClose }: Props) {
  const isNew = !ticket;
  const [form, setForm] = useState<Omit<Ticket, "id" | "createdTimestamp" | "isRoadmapActivity">>(
    ticket
      ? {
          ticketId: ticket.ticketId,
          title: ticket.title,
          createdAt: ticket.createdAt,
          conceptNoteDate: ticket.conceptNoteDate,
          conceptNoteSameAsCreated: ticket.conceptNoteSameAsCreated,
          brdCreationDate: ticket.brdCreationDate,
          brdApprovalDate: ticket.brdApprovalDate,
          commercialApprovalLog: ticket.commercialApprovalLog,
          kslReleaseDate: ticket.kslReleaseDate || "",
          stagingDate: ticket.stagingDate,
          qaStartDate: ticket.qaStartDate || "",
          qaDate: ticket.qaDate,
          uatDate: ticket.uatDate,
          goLiveDate: ticket.goLiveDate,
          currentStage: ticket.currentStage,
          stageOverride: Boolean(ticket.stageOverride),
          notes: ticket.notes,
        }
      : { ...EMPTY }
  );

  const [idType, setIdType] = useState<"ngn" | "project">(() => {
    if (!ticket?.ticketId) return "ngn";
    return /^NGN-\d{4}$/.test(ticket.ticketId) ? "ngn" : "project";
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newEntry, setNewEntry] = useState<{
    date: string;
    status: CommercialStatus;
    note: string;
  }>({ date: "", status: "Sent", note: "" });
  const [addingEntry, setAddingEntry] = useState(false);

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editEntryForm, setEditEntryForm] = useState<{
    date: string;
    status: CommercialStatus;
    note: string;
  }>({ date: "", status: "Sent", note: "" });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [commercialEntryError, setCommercialEntryError] = useState<string>("");

  // Jira Native Activity State
  const [jiraHistory, setJiraHistory] = useState<JiraHistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [isSortAsc, setIsSortAsc] = useState(true);

  const bodyContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Load Jira History whenever ticket ID is available
  useEffect(() => {
    const rawKey = form.ticketId?.trim();
    if (!rawKey || rawKey === "NGN-" || rawKey === "NGN -") {
      setJiraHistory([]);
      setHistoryError("");
      return;
    }

    let isMounted = true;
    setLoadingHistory(true);
    setHistoryError("");

    fetchJiraIssueHistory(rawKey)
      .then((records) => {
        if (isMounted) {
          setJiraHistory(records);
          setLoadingHistory(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setHistoryError(err.message || "Failed to load Jira history.");
          setLoadingHistory(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [form.ticketId]);

  useEffect(() => {
    if (!form.stageOverride) {
      const derived = deriveStage(form);
      setForm((f) => ({ ...f, currentStage: derived }));
    }
  }, [
    form.conceptNoteDate,
    form.brdCreationDate,
    form.brdApprovalDate,
    form.commercialApprovalLog,
    form.kslReleaseDate,
    form.stagingDate,
    form.qaStartDate,
    form.qaDate,
    form.uatDate,
    form.goLiveDate,
    form.stageOverride,
  ]);

  useEffect(() => {
    if (form.conceptNoteSameAsCreated) {
      setForm((f) => ({ ...f, conceptNoteDate: f.createdAt }));
    }
  }, [form.conceptNoteSameAsCreated, form.createdAt]);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    if (readOnly) return;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  function handleDateChange(key: keyof typeof form, val: string) {
    if (readOnly) return;
    let cleanVal = val;
    if (val) {
      const parts = val.split("-");
      if (parts.length === 3) {
        let [year, month, day] = parts;
        if (year.length > 4) {
          year = year.slice(0, 4);
        }
        cleanVal = `${year}-${month}-${day}`;
      }
    }
    set(key, cleanVal as (typeof form)[typeof key]);
  }

  function handleTicketIdChange(val: string) {
    if (readOnly) return;
    if (idType === "ngn") {
      let cleaned = val.toUpperCase().replace(/[^A-Z0-9-]/g, "");

      if (!cleaned) {
        set("ticketId", "");
        return;
      }

      if (/^\d+$/.test(cleaned)) {
        cleaned = `NGN-${cleaned.slice(0, 4)}`;
      } else {
        const digits = cleaned.replace(/^NGN-?/, "").replace(/[^0-9]/g, "").slice(0, 4);
        cleaned = digits ? `NGN-${digits}` : "NGN-";
      }

      set("ticketId", cleaned);
    } else {
      const cleaned = val.toUpperCase().replace(/[^A-Z0-9-_]/g, "");
      set("ticketId", cleaned);
    }
  }

  function handleToggleOverride(override: boolean) {
    if (readOnly) return;
    if (override) {
      setForm((f) => ({ ...f, stageOverride: true }));
    } else {
      const derived = deriveStage(form);
      setForm((f) => ({ ...f, stageOverride: false, currentStage: derived }));
    }
  }

  function validateChronology(currentForm: typeof form): Record<string, string> {
    const errs: Record<string, string> = {};

    const definedChain: { key: string; label: string; date?: string }[] = [
      { key: "conceptNoteDate", label: "Concept Note", date: currentForm.conceptNoteDate },
      { key: "brdCreationDate", label: "BRD Creation", date: currentForm.brdCreationDate },
      { key: "brdApprovalDate", label: "BRD Approval", date: currentForm.brdApprovalDate },
      {
        key: "commercialApprovalLog",
        label: "Commercial Approval",
        date: currentForm.commercialApprovalLog.length
          ? currentForm.commercialApprovalLog[0].date
          : undefined,
      },
      { key: "kslReleaseDate", label: "Release from KSL", date: currentForm.kslReleaseDate },
      { key: "stagingDate", label: "Staging", date: currentForm.stagingDate },
      { key: "qaStartDate", label: "QA Start", date: currentForm.qaStartDate },
      { key: "qaDate", label: "QA Completion", date: currentForm.qaDate },
      { key: "uatDate", label: "UAT", date: currentForm.uatDate },
      { key: "goLiveDate", label: "Go-Live", date: currentForm.goLiveDate },
    ];

    const populated = definedChain.filter((item) => Boolean(item.date && item.date.trim()));

    for (let i = 1; i < populated.length; i++) {
      const prev = populated[i - 1];
      const curr = populated[i];

      if (curr.date! < prev.date!) {
        errs[curr.key] = `${curr.label} (${curr.date}) cannot be earlier than ${prev.label} (${prev.date})`;
      }
    }

    if (currentForm.commercialApprovalLog.length > 1) {
      for (let i = 1; i < currentForm.commercialApprovalLog.length; i++) {
        const prevEntry = currentForm.commercialApprovalLog[i - 1];
        const currEntry = currentForm.commercialApprovalLog[i];
        if (currEntry.date && prevEntry.date && currEntry.date < prevEntry.date) {
          errs["commercialApprovalLog"] = `Commercial entry #${i + 1} (${currEntry.date}) cannot be earlier than entry #${i} (${prevEntry.date})`;
          break;
        }
      }
    }

    return errs;
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!form.ticketId.trim()) {
      e.ticketId = "Ticket ID is required";
    } else if (idType === "ngn" && !/^NGN-\d{4}$/.test(form.ticketId)) {
      e.ticketId = "Must match format NGN-XXXX (e.g. NGN-0001)";
    }

    if (!form.title.trim()) {
      e.title = "Title is required";
    }

    const chronoErrors = validateChronology(form);
    return { ...e, ...chronoErrors };
  }

  function scrollToFirstError(validationErrors: Record<string, string>) {
    const fieldOrder = [
      "ticketId",
      "title",
      "createdAt",
      "conceptNoteDate",
      "brdCreationDate",
      "brdApprovalDate",
      "commercialApprovalLog",
      "kslReleaseDate",
      "stagingDate",
      "qaStartDate",
      "qaDate",
      "uatDate",
      "goLiveDate",
    ];

    const firstErrorKey = fieldOrder.find((key) => Boolean(validationErrors[key]));
    if (!firstErrorKey || !bodyContainerRef.current) return;

    requestAnimationFrame(() => {
      const container = bodyContainerRef.current;
      if (!container) return;

      const targetEl = container.querySelector<HTMLElement>(`[data-field="${firstErrorKey}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        const input = targetEl.querySelector<HTMLInputElement | HTMLSelectElement>("input, select, textarea");
        if (input) {
          input.focus({ preventScroll: true });
        }
      }
    });
  }

  function handleSave() {
    if (readOnly) return;
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      scrollToFirstError(e);
      return;
    }
    const saved: Ticket = {
      id: ticket?.id ?? newId(),
      createdTimestamp: ticket?.createdTimestamp ?? Date.now(),
      isRoadmapActivity: ticket?.isRoadmapActivity ?? false,
      ...form,
    };
    onSave(saved);
  }

  function addCommercialEntry() {
    if (readOnly || !newEntry.date) return;
    setCommercialEntryError("");

    const priorDates = [form.brdApprovalDate, form.brdCreationDate, form.conceptNoteDate].filter(Boolean);
    const latestPriorDate = priorDates.length > 0 ? [...priorDates].sort().reverse()[0] : "";

    if (latestPriorDate && newEntry.date < latestPriorDate) {
      setCommercialEntryError(`Commercial date (${newEntry.date}) cannot be earlier than preceding milestones (${latestPriorDate})`);
      return;
    }

    if (form.commercialApprovalLog.length > 0) {
      const lastEntry = form.commercialApprovalLog[form.commercialApprovalLog.length - 1];
      if (lastEntry?.date && newEntry.date < lastEntry.date) {
        setCommercialEntryError(`Cannot be earlier than previous commercial round (${lastEntry.date})`);
        return;
      }
    }

    const entry: CommercialEntry = {
      id: newId(),
      date: newEntry.date,
      status: newEntry.status,
      note: newEntry.note,
    };
    setForm((f) => ({
      ...f,
      commercialApprovalLog: [...f.commercialApprovalLog, entry],
    }));
    setNewEntry({ date: "", status: "Sent", note: "" });
    setAddingEntry(false);
  }

  function startEditingEntry(entry: CommercialEntry) {
    if (readOnly) return;
    setEditingEntryId(entry.id);
    setEditEntryForm({
      date: entry.date,
      status: entry.status,
      note: entry.note || "",
    });
    setCommercialEntryError("");
    setAddingEntry(false);
  }

  function saveEditedEntry() {
    if (readOnly || !editingEntryId || !editEntryForm.date) return;
    setCommercialEntryError("");

    const index = form.commercialApprovalLog.findIndex((e) => e.id === editingEntryId);
    if (index === -1) return;

    if (index > 0) {
      const prevEntry = form.commercialApprovalLog[index - 1];
      if (editEntryForm.date < prevEntry.date) {
        setCommercialEntryError(`Cannot be earlier than preceding round (${prevEntry.date})`);
        return;
      }
    }

    setForm((f) => ({
      ...f,
      commercialApprovalLog: f.commercialApprovalLog.map((e) =>
        e.id === editingEntryId
          ? {
              ...e,
              date: editEntryForm.date,
              status: editEntryForm.status,
              note: editEntryForm.note.trim() || undefined,
            }
          : e
      ),
    }));

    setEditingEntryId(null);
  }

  function removeCommercialEntry(id: string) {
    if (readOnly) return;
    if (editingEntryId === id) setEditingEntryId(null);
    setForm((f) => ({
      ...f,
      commercialApprovalLog: f.commercialApprovalLog.filter((e) => e.id !== id),
    }));
  }

  const meta = STAGE_META[form.currentStage];
  const displayedHistory = isSortAsc ? [...jiraHistory] : [...jiraHistory].reverse();

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 pt-6 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs cursor-pointer animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1260px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[94vh] overflow-hidden cursor-default"
      >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-slate-100 dark:border-white/8 flex-shrink-0 bg-white dark:bg-zinc-900">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-slate-700 dark:text-zinc-300">
              {isNew ? "New Ticket" : form.ticketId || "Edit Ticket"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
              {form.currentStage}
            </span>
            {readOnly && (
              <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 rounded-md">
                Read Only
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/8 text-slate-400 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-white transition-colors text-lg"
          >
            ×
          </button>
        </div>

        {/* Side-by-Side Body */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-white/8">
          {/* Left Column: Editable Ticket Details */}
          <div ref={bodyContainerRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Identity */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                  Identity
                </h3>
                {!readOnly && (
                  <div className="flex bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-lg border border-slate-200 dark:border-white/8">
                    <button
                      type="button"
                      onClick={() => {
                        setIdType("ngn");
                        if (!form.ticketId.startsWith("NGN-")) {
                          set("ticketId", "NGN-");
                        }
                      }}
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md transition-colors ${
                        idType === "ngn"
                          ? "bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      NGN Ticket
                    </button>
                    <button
                      type="button"
                      onClick={() => setIdType("project")}
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md transition-colors ${
                        idType === "project"
                          ? "bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      Separate Project
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div data-field="ticketId">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    {idType === "ngn" ? "Ticket ID" : "Project Identifier"}{" "}
                    {!readOnly && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    disabled={readOnly}
                    maxLength={idType === "ngn" ? 8 : 24}
                    className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-hidden focus:border-violet-500 transition-colors font-mono font-medium uppercase disabled:opacity-75 ${
                      errors.ticketId ? "border-red-500" : "border-slate-200 dark:border-white/10"
                    }`}
                    placeholder={idType === "ngn" ? "NGN-0001" : "e.g. PROJECT-NAME"}
                    value={form.ticketId}
                    onChange={(e) => handleTicketIdChange(e.target.value)}
                  />
                  {errors.ticketId && (
                    <p className="text-red-500 text-xs mt-1 font-medium">{errors.ticketId}</p>
                  )}
                </div>
                <div data-field="title">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Title / Summary {!readOnly && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    disabled={readOnly}
                    className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                      errors.title ? "border-red-500" : "border-slate-200 dark:border-white/10"
                    }`}
                    placeholder="Short feature or task name"
                    value={form.title}
                    onChange={(e) => set("title", e.target.value)}
                  />
                  {errors.title && (
                    <p className="text-red-500 text-xs mt-1 font-medium">{errors.title}</p>
                  )}
                </div>
              </div>
            </section>

            {/* Concept & BRD */}
            <section>
              <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
                Concept & BRD
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div data-field="createdAt">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Created At
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75"
                    value={form.createdAt}
                    onChange={(e) => handleDateChange("createdAt", e.target.value)}
                  />
                </div>
                <div data-field="conceptNoteDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Concept Note Date
                  </label>
                  <input
                    type="date"
                    disabled={readOnly || form.conceptNoteSameAsCreated}
                    min="1900-01-01"
                    max="2099-12-31"
                    className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                      errors.conceptNoteDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                    }`}
                    value={form.conceptNoteDate}
                    onChange={(e) => handleDateChange("conceptNoteDate", e.target.value)}
                  />
                  {errors.conceptNoteDate && (
                    <p className="text-red-500 text-xs mt-1 font-medium">{errors.conceptNoteDate}</p>
                  )}
                  {!readOnly && (
                    <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-violet-600 rounded"
                        checked={form.conceptNoteSameAsCreated}
                        onChange={(e) => set("conceptNoteSameAsCreated", e.target.checked)}
                      />
                      <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium">Same as Created At</span>
                    </label>
                  )}
                </div>
                <div data-field="brdCreationDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    BRD Creation Date (KSL)
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                      errors.brdCreationDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                    }`}
                    value={form.brdCreationDate}
                    onChange={(e) => handleDateChange("brdCreationDate", e.target.value)}
                  />
                  {errors.brdCreationDate && (
                    <p className="text-red-500 text-xs mt-1 font-medium">{errors.brdCreationDate}</p>
                  )}
                </div>
                <div data-field="brdApprovalDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    BRD Approval Date (Nagad)
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                      errors.brdApprovalDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                    }`}
                    value={form.brdApprovalDate}
                    onChange={(e) => handleDateChange("brdApprovalDate", e.target.value)}
                  />
                  {errors.brdApprovalDate && (
                    <p className="text-red-500 text-xs mt-1 font-medium">{errors.brdApprovalDate}</p>
                  )}
                </div>
              </div>
            </section>

            {/* Commercial Approval Log */}
            <section data-field="commercialApprovalLog">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                  Commercial Approval Log
                </h3>
                {!readOnly && !addingEntry && !editingEntryId && (
                  <button
                    onClick={() => {
                      setAddingEntry(true);
                      setCommercialEntryError("");
                    }}
                    className="text-xs text-violet-600 dark:text-violet-400 hover:text-violet-700 font-semibold"
                  >
                    + Add entry
                  </button>
                )}
              </div>

              {errors.commercialApprovalLog && (
                <p className="text-red-500 text-xs mb-2 font-medium bg-red-50 dark:bg-red-950/40 p-2 rounded-lg border border-red-200 dark:border-red-800/40">
                  {errors.commercialApprovalLog}
                </p>
              )}

              {form.commercialApprovalLog.length > 0 && (
                <div className="space-y-2 mb-3">
                  {form.commercialApprovalLog.map((entry, i) => {
                    const sm = COMMERCIAL_STATUS_META[entry.status];
                    const isEditingThis = editingEntryId === entry.id;

                    return (
                      <div key={entry.id} className="flex items-start gap-3 relative">
                        {i < form.commercialApprovalLog.length - 1 && (
                          <div className="absolute left-[11px] top-6 bottom-0 w-px bg-slate-200 dark:bg-white/8" />
                        )}
                        <div
                          className={`w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold mt-0.5 ${sm.bg}`}
                        >
                          <span className={sm.text}>{i + 1}</span>
                        </div>

                        {isEditingThis ? (
                          <div className="flex-1 bg-slate-50 dark:bg-zinc-800/90 border border-violet-500/40 rounded-xl p-3 space-y-2">
                            {commercialEntryError && (
                              <p className="text-xs text-red-500 bg-red-50 dark:bg-red-950/40 p-2 rounded-lg border border-red-200 dark:border-red-800/40">
                                {commercialEntryError}
                              </p>
                            )}
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                                  Date
                                </label>
                                <input
                                  type="date"
                                  min="1900-01-01"
                                  max="2099-12-31"
                                  className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                                  value={editEntryForm.date}
                                  onChange={(e) => {
                                    setEditEntryForm((prev) => ({ ...prev, date: e.target.value }));
                                    setCommercialEntryError("");
                                  }}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                                  Status
                                </label>
                                <select
                                  className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                                  value={editEntryForm.status}
                                  onChange={(e) =>
                                    setEditEntryForm((prev) => ({
                                      ...prev,
                                      status: e.target.value as CommercialStatus,
                                    }))
                                  }
                                >
                                  {COMMERCIAL_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                                Note
                              </label>
                              <input
                                className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                                value={editEntryForm.note}
                                onChange={(e) =>
                                  setEditEntryForm((prev) => ({ ...prev, note: e.target.value }))
                                }
                              />
                            </div>
                            <div className="flex gap-2 pt-1 justify-end">
                              <button
                                onClick={() => setEditingEntryId(null)}
                                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-700 text-xs font-semibold"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={saveEditedEntry}
                                className="px-3 py-1 rounded-lg bg-violet-600 text-white text-xs font-semibold"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex-1 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/8 rounded-lg px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-700 dark:text-zinc-300 font-mono font-medium">
                                  {formatDate(entry.date)}
                                </span>
                                <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${sm.bg} ${sm.text}`}>
                                  {entry.status}
                                </span>
                              </div>
                              {!readOnly && (
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => startEditingEntry(entry)}
                                    className="text-slate-400 hover:text-violet-600 text-xs font-medium"
                                  >
                                    edit
                                  </button>
                                  <span className="text-slate-300 dark:text-zinc-600">·</span>
                                  <button
                                    onClick={() => removeCommercialEntry(entry.id)}
                                    className="text-slate-400 hover:text-red-500 text-xs font-medium"
                                  >
                                    remove
                                  </button>
                                </div>
                              )}
                            </div>
                            {entry.note && (
                              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">{entry.note}</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {!readOnly && addingEntry && (
                <div className="bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/8 rounded-xl p-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Date</label>
                      <input
                        type="date"
                        min="1900-01-01"
                        max="2099-12-31"
                        className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-sm text-slate-900 dark:text-white"
                        value={newEntry.date}
                        onChange={(e) => setNewEntry((n) => ({ ...n, date: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Status</label>
                      <select
                        className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-sm text-slate-900 dark:text-white"
                        value={newEntry.status}
                        onChange={(e) => setNewEntry((n) => ({ ...n, status: e.target.value as CommercialStatus }))}
                      >
                        {COMMERCIAL_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1 justify-end">
                    <button
                      onClick={() => setAddingEntry(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={addCommercialEntry}
                      disabled={!newEntry.date}
                      className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Deployment Stages */}
            <section>
              <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
                Deployment Stages
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div data-field="kslReleaseDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Release from KSL
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white border-slate-200 dark:border-white/10 disabled:opacity-75"
                    value={form.kslReleaseDate || ""}
                    onChange={(e) => handleDateChange("kslReleaseDate", e.target.value)}
                  />
                </div>
                <div data-field="stagingDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Staging Deployment
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white border-slate-200 dark:border-white/10 disabled:opacity-75"
                    value={form.stagingDate}
                    onChange={(e) => handleDateChange("stagingDate", e.target.value)}
                  />
                </div>
                <div data-field="qaStartDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    QA Start Date
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white border-slate-200 dark:border-white/10 disabled:opacity-75"
                    value={form.qaStartDate || ""}
                    onChange={(e) => handleDateChange("qaStartDate", e.target.value)}
                  />
                </div>
                <div data-field="qaDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    QA Completion
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white border-slate-200 dark:border-white/10 disabled:opacity-75"
                    value={form.qaDate}
                    onChange={(e) => handleDateChange("qaDate", e.target.value)}
                  />
                </div>
                <div data-field="uatDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    UAT Approval
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white border-slate-200 dark:border-white/10 disabled:opacity-75"
                    value={form.uatDate}
                    onChange={(e) => handleDateChange("uatDate", e.target.value)}
                  />
                </div>
                <div data-field="goLiveDate">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Go-Live
                  </label>
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white border-slate-200 dark:border-white/10 disabled:opacity-75"
                    value={form.goLiveDate}
                    onChange={(e) => handleDateChange("goLiveDate", e.target.value)}
                  />
                </div>
              </div>
            </section>

            {/* Stage Override & Remarks */}
            <section>
              <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
                Stage & Remarks
              </h3>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Current Stage
                    </label>
                    {!readOnly && (
                      <span
                        className={`text-[10.5px] font-semibold flex items-center gap-1 ${
                          !form.stageOverride ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${!form.stageOverride ? "bg-emerald-500" : "bg-amber-500"}`} />
                        {!form.stageOverride ? "Auto from dates" : "Manual override"}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    <select
                      disabled={readOnly || !form.stageOverride}
                      className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white ${
                        !form.stageOverride
                          ? "opacity-80 cursor-not-allowed bg-slate-100/70 dark:bg-zinc-800/40 border-slate-200 dark:border-white/5"
                          : "border-amber-400/50 dark:border-amber-500/40"
                      }`}
                      value={form.currentStage}
                      onChange={(e) => set("currentStage", e.target.value as Stage)}
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    {!readOnly && (
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={form.stageOverride}
                          onChange={(e) => handleToggleOverride(e.target.checked)}
                          className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                        />
                        <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                          Override stage manually
                        </span>
                      </label>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Remarks
                </label>
                <textarea
                  disabled={readOnly}
                  rows={3}
                  className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 resize-none disabled:opacity-75"
                  placeholder="Any context worth remembering…"
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              </div>
            </section>
          </div>

          {/* Right Column: Native Jira Activity & History View */}
          <div className="w-full lg:w-[500px] xl:w-[540px] flex flex-col bg-white dark:bg-zinc-900 flex-shrink-0 select-text overflow-hidden">
            {/* Header: Activity Title & Sub-tabs */}
            <div className="px-5 pt-4 pb-0 flex-shrink-0">
              {/* Activity Section Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5 text-[#172b4d] dark:text-zinc-200 font-bold text-sm">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-slate-600 dark:text-zinc-400">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                  <span>Activity</span>
                </div>
                <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400">
                  Read Only
                </span>
              </div>

              {/* Sub-tab navigation bar with Jira-style active indicator */}
              <div className="flex items-center justify-between border-b border-[#dfe1e6] dark:border-white/10 text-xs text-[#42526e] dark:text-zinc-400 pb-0">
                <div className="flex items-center gap-5">
                  <span className="cursor-pointer hover:text-[#172b4d] dark:hover:text-white pb-2 transition-colors">
                    All
                  </span>
                  <span className="cursor-pointer hover:text-[#172b4d] dark:hover:text-white pb-2 transition-colors">
                    Comments
                  </span>
                  <span className="cursor-pointer hover:text-[#172b4d] dark:hover:text-white pb-2 transition-colors">
                    Work Log
                  </span>
                  <span className="text-[#0052cc] dark:text-blue-400 font-semibold border-b-2 border-[#0052cc] dark:border-blue-400 pb-2 cursor-pointer">
                    History
                  </span>
                  <span className="cursor-pointer hover:text-[#172b4d] dark:hover:text-white pb-2 transition-colors">
                    Activity
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsSortAsc((v) => !v)}
                  title={isSortAsc ? "Sorted ascending (oldest first)" : "Sorted descending (newest first)"}
                  className="pb-2 text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer text-sm"
                >
                  {isSortAsc ? "↑" : "↓"}
                </button>
              </div>
            </div>

            {/* Scrollable Activity Content Area */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs font-sans">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-zinc-500">
                  <svg className="animate-spin w-5 h-5 mb-2 text-[#0052cc]" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                    <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
                  </svg>
                  <span className="text-xs font-medium">Loading Jira activity…</span>
                </div>
              ) : historyError ? (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 text-xs text-red-600 dark:text-red-400 leading-relaxed">
                  <div className="font-semibold mb-1">Failed to connect to Jira:</div>
                  {historyError}
                </div>
              ) : displayedHistory.length === 0 ? (
                <div className="text-center py-20 text-slate-400 dark:text-zinc-500 text-xs">
                  {form.ticketId ? "No history records found for this issue." : "Enter a ticket ID to view history."}
                </div>
              ) : (
                displayedHistory.map((rec) => (
                  <div key={rec.id} className="space-y-2 border-b border-[#dfe1e6] dark:border-white/10 pb-4 last:border-b-0">
                    {/* Event Title Line: Author + Action + Date */}
                    <div className="flex items-center gap-1.5 text-xs text-[#172b4d] dark:text-zinc-200">
                      {rec.authorAvatar ? (
                        <img
                          src={rec.authorAvatar}
                          alt=""
                          className="w-4 h-4 rounded-full object-cover flex-shrink-0"
                        />
                      ) : (
                        <div className="w-4 h-4 rounded-full bg-slate-300 dark:bg-zinc-700 flex items-center justify-center text-[9px] font-bold text-slate-700 dark:text-zinc-200 flex-shrink-0">
                          {rec.author.slice(0, 1).toUpperCase()}
                        </div>
                      )}

                      <span className="text-[#0052cc] hover:underline cursor-pointer font-normal">
                        {rec.author}
                      </span>

                      <span className="text-slate-500 dark:text-zinc-400 font-normal">
                        {rec.isCreation
                          ? `created issue - ${formatJiraDateTime(rec.created)}`
                          : `made changes - ${formatJiraDateTime(rec.created)}`}
                      </span>
                    </div>

                    {/* Table of Changes */}
                    {rec.items && rec.items.length > 0 && (
                      <div className="pl-5 pt-1 overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse table-fixed">
                          <thead>
                            <tr className="text-[#172b4d] dark:text-zinc-200 font-bold border-b border-transparent">
                              <th className="w-24 pb-1 font-bold">Field</th>
                              <th className="w-32 pb-1 font-bold">Original Value</th>
                              <th className="pb-1 font-bold">New Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-transparent">
                            {rec.items.map((item, idx) => (
                              <tr key={idx} className="align-top">
                                <td className="py-1 text-[#172b4d] dark:text-zinc-300 pr-2 whitespace-nowrap">
                                  {item.field}
                                </td>

                                {/* Original Value with parsed issue links */}
                                <td className="py-1 text-slate-500 dark:text-zinc-400 pr-2 break-words">
                                  {renderLinkedText(item.from) || ""}
                                </td>

                                {/* New Value with parsed attachment links or issue links (e.g., SQA-1482) */}
                                <td className="py-1 text-[#172b4d] dark:text-zinc-200 break-words leading-relaxed">
                                  {item.attachmentUrl ? (
                                    /* Attachment Link */
                                    <span>
                                      <a
                                        href={item.attachmentUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#0052cc] hover:underline cursor-pointer"
                                      >
                                        {item.to}
                                      </a>
                                      {item.attachmentId && (
                                        <span className="text-[#172b4d] dark:text-zinc-300">
                                          {" "}[ {item.attachmentId} ]
                                        </span>
                                      )}
                                    </span>
                                  ) : (
                                    /* Text with clickable issue links */
                                    <div className="whitespace-pre-wrap font-sans">
                                      {renderLinkedText(item.to) || ""}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex-shrink-0 border-t border-slate-100 dark:border-white/8 px-6 py-3 bg-slate-50/50 dark:bg-zinc-900/50">
          {confirmDelete ? (
            <div className="flex items-center justify-between bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 rounded-xl px-4 py-2.5">
              <span className="text-sm font-medium text-red-700 dark:text-red-300">
                Delete <span className="font-mono font-bold">{ticket?.ticketId}</span>? This cannot be undone.
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  onClick={() => ticket && onDelete(ticket.id)}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white shadow-xs"
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <div>
                {!readOnly && !isNew && (
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    Delete ticket
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors"
                >
                  {readOnly ? "Close" : "Cancel"}
                </button>
                {!readOnly && (
                  <button
                    onClick={handleSave}
                    className="px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white transition-colors shadow-sm shadow-violet-600/30 active:scale-[0.98]"
                  >
                    {isNew ? "Create ticket" : "Save changes"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}