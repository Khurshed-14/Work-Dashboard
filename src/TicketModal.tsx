import { useState, useEffect, useRef } from "react";
import {
  Ticket,
  Stage,
  CommercialEntry,
  CommercialStatus,
  ResponsibleParty,
  RemarkEntry,
  STAGES,
  COMMERCIAL_STATUSES,
  STAGE_META,
  COMMERCIAL_STATUS_META,
  DEFAULT_FUNCTIONAL_OWNERS,
  RESPONSIBLE_PARTIES,
} from "./types";
import {
  deriveStage,
  deriveResponsibleParty,
  formatDate,
  newId,
  parseRemarks,
  serializeRemarks,
} from "./utils";

interface Props {
  ticket: Ticket | null;
  existingTickets?: Ticket[];
  readOnly?: boolean;
  onSave: (t: Ticket) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const CUSTOM_OWNERS_KEY = "ngn_custom_functional_owners";

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
  responsibleParty: "Unassigned",
  responsiblePartyOverride: false,
  functionalOwner: "",
};

export default function TicketModal({
  ticket,
  existingTickets = [],
  readOnly = false,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const isNew = !ticket;

  // Mount animation controller
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    // Trigger open animation right after mount
    const frame = requestAnimationFrame(() => setIsOpen(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  function handleAnimatedClose() {
    setIsOpen(false);
    setTimeout(() => {
      onClose();
    }, 200);
  }

  const [form, setForm] = useState<Omit<Ticket, "id" | "createdTimestamp" | "isRoadmapActivity">>(() => {
    if (ticket) {
      return {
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
        responsibleParty:
          ticket.responsibleParty || deriveResponsibleParty(ticket.currentStage, ticket),
        responsiblePartyOverride: Boolean(ticket.responsiblePartyOverride),
        functionalOwner: ticket.functionalOwner || "",
      };
    }
    const initStage: Stage = "Concept";
    return {
      ...EMPTY,
      responsibleParty: deriveResponsibleParty(initStage),
    };
  });

  // Remarks Multi-field State
  const [remarkEntries, setRemarkEntries] = useState<RemarkEntry[]>(() =>
    parseRemarks(ticket?.notes || "")
  );
  const [showRemarksPopout, setShowRemarksPopout] = useState(false);
  const [addingRemark, setAddingRemark] = useState(false);
  const [newRemarkDate, setNewRemarkDate] = useState<string>(getTodayString);
  const [newRemarkText, setNewRemarkText] = useState("");
  const [editingRemarkId, setEditingRemarkId] = useState<string | null>(null);
  const [editRemarkDraft, setEditRemarkDraft] = useState<{ date: string; text: string }>({
    date: "",
    text: "",
  });

  const [allOwners, setAllOwners] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(CUSTOM_OWNERS_KEY);
      const custom: string[] = stored ? JSON.parse(stored) : [];
      return Array.from(new Set([...DEFAULT_FUNCTIONAL_OWNERS, ...custom]));
    } catch {
      return DEFAULT_FUNCTIONAL_OWNERS;
    }
  });

  const [showAddOwnerModal, setShowAddOwnerModal] = useState(false);
  const [newOwnerInput, setNewOwnerInput] = useState("");

  const [idType, setIdType] = useState<"ngn" | "project">(() => {
    if (!ticket?.ticketId) return "ngn";
    return /^NGN-\d{4}$/.test(ticket.ticketId) ? "ngn" : "project";
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [duplicateModalInfo, setDuplicateModalInfo] = useState<{
    ticketId: string;
    existingTitle?: string;
  } | null>(null);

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

  const bodyContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (showRemarksPopout) {
          setShowRemarksPopout(false);
        } else if (duplicateModalInfo) {
          setDuplicateModalInfo(null);
        } else if (showAddOwnerModal) {
          setShowAddOwnerModal(false);
        } else {
          handleAnimatedClose();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showRemarksPopout, duplicateModalInfo, showAddOwnerModal]);

  useEffect(() => {
    set("notes", serializeRemarks(remarkEntries));
  }, [remarkEntries]);

  useEffect(() => {
    let nextStage = form.currentStage;
    if (!form.stageOverride) {
      nextStage = deriveStage(form);
      setForm((f) => ({ ...f, currentStage: nextStage }));
    }

    if (!form.responsiblePartyOverride) {
      const derivedParty = deriveResponsibleParty(nextStage, form);
      setForm((f) => ({ ...f, responsibleParty: derivedParty }));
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
    form.responsiblePartyOverride,
  ]);

  useEffect(() => {
    if (form.conceptNoteSameAsCreated && form.createdAt && form.createdAt !== "N/A") {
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
    if (val && val !== "N/A") {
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
      const party = !form.responsiblePartyOverride ? deriveResponsibleParty(derived, form) : form.responsibleParty;
      setForm((f) => ({ ...f, stageOverride: false, currentStage: derived, responsibleParty: party }));
    }
  }

  function handleToggleResponsibleOverride(override: boolean) {
    if (readOnly) return;
    if (override) {
      setForm((f) => ({ ...f, responsiblePartyOverride: true }));
    } else {
      const derived = deriveResponsibleParty(form.currentStage, form);
      setForm((f) => ({ ...f, responsiblePartyOverride: false, responsibleParty: derived }));
    }
  }

  function handleSaveNewOwner() {
    const trimmed = newOwnerInput.trim();
    if (!trimmed) return;
    if (!allOwners.includes(trimmed)) {
      const updated = [...allOwners, trimmed];
      setAllOwners(updated);
      try {
        const stored = localStorage.getItem(CUSTOM_OWNERS_KEY);
        const existingCustom: string[] = stored ? JSON.parse(stored) : [];
        if (!existingCustom.includes(trimmed)) {
          localStorage.setItem(CUSTOM_OWNERS_KEY, JSON.stringify([...existingCustom, trimmed]));
        }
      } catch (err) {
        console.error(err);
      }
    }
    set("functionalOwner", trimmed);
    setNewOwnerInput("");
    setShowAddOwnerModal(false);
  }

  function handleAddRemark() {
    if (readOnly || !newRemarkText.trim()) return;
    const entry: RemarkEntry = {
      id: newId(),
      date: newRemarkDate || getTodayString(),
      text: newRemarkText.trim(),
    };
    setRemarkEntries((prev) => [...prev, entry]);
    setNewRemarkText("");
    setAddingRemark(false);
  }

  function handleStartEditRemark(entry: RemarkEntry) {
    if (readOnly) return;
    setEditingRemarkId(entry.id);
    setEditRemarkDraft({
      date: entry.date,
      text: entry.text,
    });
    setAddingRemark(false);
  }

  function handleSaveEditRemark() {
    if (readOnly || !editingRemarkId || !editRemarkDraft.text.trim()) return;
    setRemarkEntries((prev) =>
      prev.map((r) =>
        r.id === editingRemarkId
          ? { ...r, date: editRemarkDraft.date, text: editRemarkDraft.text.trim() }
          : r
      )
    );
    setEditingRemarkId(null);
  }

  function handleRemoveRemark(id: string) {
    if (readOnly) return;
    if (editingRemarkId === id) setEditingRemarkId(null);
    setRemarkEntries((prev) => prev.filter((r) => r.id !== id));
  }

  function validateChronology(currentForm: typeof form): Record<string, string> {
    const errs: Record<string, string> = {};

    const definedChain: { key: string; label: string; date?: string }[] = [
      { key: "createdAt", label: "Concept Note Creation Date", date: currentForm.createdAt },
      { key: "conceptNoteDate", label: "Concept Note to KonaSL / Jira Creation Date", date: currentForm.conceptNoteDate },
      { key: "brdCreationDate", label: "BRD Creation Date", date: currentForm.brdCreationDate },
      { key: "brdApprovalDate", label: "BRD Approval Date", date: currentForm.brdApprovalDate },
      {
        key: "commercialApprovalLog",
        label: "Commercial Approval",
        date: currentForm.commercialApprovalLog.length
          ? currentForm.commercialApprovalLog[0].date
          : undefined,
      },
      { key: "kslReleaseDate", label: "Release from KSL", date: currentForm.kslReleaseDate },
      { key: "stagingDate", label: "Staging Date", date: currentForm.stagingDate },
      { key: "qaStartDate", label: "QA Start Date", date: currentForm.qaStartDate },
      { key: "qaDate", label: "QA Completion Date", date: currentForm.qaDate },
      { key: "uatDate", label: "UAT Date", date: currentForm.uatDate },
      { key: "goLiveDate", label: "Go-Live Date", date: currentForm.goLiveDate },
    ];

    const populated = definedChain.filter(
      (item) => Boolean(item.date && item.date.trim() && item.date !== "N/A")
    );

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
    const normalizedTicketId = form.ticketId.trim().toUpperCase();

    if (!normalizedTicketId) {
      e.ticketId = "Ticket ID is required";
    } else if (idType === "ngn" && !/^NGN-\d{4}$/.test(normalizedTicketId)) {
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

    const normalizedTicketId = form.ticketId.trim().toUpperCase();
    const duplicate = existingTickets.find(
      (t) => t.ticketId.toUpperCase() === normalizedTicketId && t.id !== ticket?.id
    );

    if (duplicate) {
      setDuplicateModalInfo({
        ticketId: normalizedTicketId,
        existingTitle: duplicate.title,
      });
      setErrors((prev) => ({
        ...prev,
        ticketId: `A ticket with ID "${normalizedTicketId}" already exists.`,
      }));
      return;
    }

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

    const priorDates = [
      form.brdApprovalDate,
      form.brdCreationDate,
      form.conceptNoteDate && form.conceptNoteDate !== "N/A" ? form.conceptNoteDate : "",
    ].filter(Boolean);
    const latestPriorDate = priorDates.length > 0 ? [...priorDates].sort().reverse()[0] : "";

    if (latestPriorDate && newEntry.date < latestPriorDate) {
      setCommercialEntryError(
        `Commercial date (${newEntry.date}) cannot be earlier than preceding milestones (${latestPriorDate})`
      );
      return;
    }

    if (form.commercialApprovalLog.length > 0) {
      const lastEntry = form.commercialApprovalLog[form.commercialApprovalLog.length - 1];
      if (lastEntry?.date && newEntry.date < lastEntry.date) {
        setCommercialEntryError(
          `Cannot be earlier than the previous commercial round (${lastEntry.date})`
        );
        return;
      }
    }

    const laterDates = [
      form.kslReleaseDate,
      form.stagingDate,
      form.qaStartDate,
      form.qaDate,
      form.uatDate,
      form.goLiveDate,
    ].filter(Boolean);
    const earliestLaterDate = laterDates.length > 0 ? [...laterDates].sort()[0] : "";

    if (earliestLaterDate && newEntry.date > earliestLaterDate) {
      setCommercialEntryError(
        `Commercial date (${newEntry.date}) cannot be later than subsequent milestones (${earliestLaterDate})`
      );
      return;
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
    } else {
      const priorDates = [
        form.brdApprovalDate,
        form.brdCreationDate,
        form.conceptNoteDate && form.conceptNoteDate !== "N/A" ? form.conceptNoteDate : "",
      ].filter(Boolean);
      const latestPriorDate = priorDates.length > 0 ? [...priorDates].sort().reverse()[0] : "";

      if (latestPriorDate && editEntryForm.date < latestPriorDate) {
        setCommercialEntryError(`Cannot be earlier than preceding milestones (${latestPriorDate})`);
        return;
      }
    }

    if (index < form.commercialApprovalLog.length - 1) {
      const nextEntry = form.commercialApprovalLog[index + 1];
      if (editEntryForm.date > nextEntry.date) {
        setCommercialEntryError(`Cannot be later than subsequent round (${nextEntry.date})`);
        return;
      }
    } else {
      const laterDates = [
        form.kslReleaseDate,
        form.stagingDate,
        form.qaStartDate,
        form.qaDate,
        form.uatDate,
        form.goLiveDate,
      ].filter(Boolean);
      const earliestLaterDate = laterDates.length > 0 ? [...laterDates].sort()[0] : "";

      if (earliestLaterDate && editEntryForm.date > earliestLaterDate) {
        setCommercialEntryError(`Cannot be later than subsequent milestones (${earliestLaterDate})`);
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

  const isCreatedNA = form.createdAt === "N/A";
  const isSyncDisabled = isCreatedNA;
  const isConceptNoteDateDisabled = readOnly || (form.conceptNoteSameAsCreated && !isCreatedNA);
  const meta = STAGE_META[form.currentStage];

  return (
    <div 
      onClick={handleAnimatedClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs cursor-pointer transition-opacity duration-200 ease-out ${
        isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden cursor-default relative transition-all duration-200 ease-out ${
          isOpen ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 translate-y-2"
        }`}
      >
        {/* Modal header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-white/8 flex-shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="text-xs font-mono font-medium text-slate-500 dark:text-zinc-400 truncate">
              {isNew ? "New ticket" : form.ticketId || "Edit ticket"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
              <span className="truncate">{form.currentStage}</span>
            </span>
            <span
              className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border flex-shrink-0 ${
                form.responsibleParty === "KonaSL"
                  ? "bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800/40"
                  : form.responsibleParty === "Nagad"
                  ? "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/40"
                  : "bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border-slate-200 dark:border-white/10"
              }`}
            >
              {form.responsibleParty || "Unassigned"}
            </span>
            {readOnly && (
              <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 rounded-md">
                Read Only
              </span>
            )}
          </div>
          <button
            onClick={handleAnimatedClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/8 text-slate-400 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-white transition-colors text-lg flex-shrink-0 cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* Scrollable body */}
        <div ref={bodyContainerRef} className="overflow-y-auto flex-1 px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6">
          {/* Identity & Ownership */}
          <section>
            <div className="flex items-center justify-between mb-2.5 sm:mb-3">
              <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                Identity & Ownership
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
                    className={`text-[10px] sm:text-[11px] font-semibold px-2 sm:px-2.5 py-0.5 rounded-md transition-colors ${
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
                    className={`text-[10px] sm:text-[11px] font-semibold px-2 sm:px-2.5 py-0.5 rounded-md transition-colors ${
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div data-field="ticketId">
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  {idType === "ngn" ? "Ticket ID" : "Project Identifier"}{" "}
                  {!readOnly && <span className="text-red-500">*</span>}
                </label>
                <input
                  disabled={readOnly}
                  maxLength={idType === "ngn" ? 8 : 24}
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-hidden focus:border-violet-500 transition-colors font-mono font-medium uppercase disabled:opacity-75 ${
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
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

            {/* Requirement Functional Owner & Responsible Party */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/70 dark:bg-zinc-800/40 p-3 rounded-xl border border-slate-200/80 dark:border-white/5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Requirement Functional Owner
                  </label>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setShowAddOwnerModal(true)}
                      className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                    >
                      + Add New
                    </button>
                  )}
                </div>
                <select
                  disabled={readOnly}
                  value={form.functionalOwner || ""}
                  onChange={(e) => set("functionalOwner", e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500"
                >
                  <option value="">-- Unassigned / None --</option>
                  {allOwners.map((owner) => (
                    <option key={owner} value={owner}>
                      {owner}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Current Responsible Party
                  </label>
                  {!readOnly && (
                    <span
                      className={`text-[10px] font-semibold flex items-center gap-1 ${
                        !form.responsiblePartyOverride
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          !form.responsiblePartyOverride ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                      {!form.responsiblePartyOverride ? "Auto derived" : "Manual override"}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <select
                    disabled={readOnly || !form.responsiblePartyOverride}
                    value={form.responsibleParty || "Unassigned"}
                    onChange={(e) => set("responsibleParty", e.target.value as ResponsibleParty)}
                    className={`w-full bg-white dark:bg-zinc-900 border rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 ${
                      !form.responsiblePartyOverride
                        ? "opacity-80 bg-slate-100/80 dark:bg-zinc-800/50 cursor-not-allowed border-slate-200 dark:border-white/5"
                        : "border-amber-400/50 dark:border-amber-500/40"
                    }`}
                  >
                    {RESPONSIBLE_PARTIES.map((rp) => (
                      <option key={rp} value={rp}>
                        {rp}
                      </option>
                    ))}
                  </select>

                  {!readOnly && (
                    <label className="flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.responsiblePartyOverride}
                        onChange={(e) => handleToggleResponsibleOverride(e.target.checked)}
                        className="w-3 h-3 accent-amber-600 rounded cursor-pointer"
                      />
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Override responsible party manually
                      </span>
                    </label>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Concept & BRD dates */}
          <section>
            <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 sm:mb-3">
              Concept & BRD
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div data-field="createdAt">
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Concept Note Creation Date
                </label>
                {isCreatedNA ? (
                  <input
                    type="text"
                    disabled
                    value="N/A"
                    className="w-full bg-slate-100 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 font-mono font-bold cursor-not-allowed"
                  />
                ) : (
                  <input
                    type="date"
                    disabled={readOnly}
                    min="1900-01-01"
                    max="2099-12-31"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75"
                    value={form.createdAt}
                    onChange={(e) => handleDateChange("createdAt", e.target.value)}
                  />
                )}
                {!readOnly && (
                  <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      className="accent-violet-600 rounded"
                      checked={isCreatedNA}
                      onChange={(e) => {
                        if (e.target.checked) {
                          set("createdAt", "N/A");
                          set("conceptNoteSameAsCreated", false);
                          if (form.conceptNoteDate === "N/A") {
                            set("conceptNoteDate", "");
                          }
                        } else {
                          set("createdAt", "");
                        }
                      }}
                    />
                    <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium">Not Applicable</span>
                  </label>
                )}
              </div>
              <div data-field="conceptNoteDate">
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Concept Note to KonaSL / Jira Creation Date
                </label>
                <input
                  type="date"
                  disabled={isConceptNoteDateDisabled}
                  min="1900-01-01"
                  max="2099-12-31"
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.conceptNoteDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.conceptNoteDate === "N/A" ? "" : form.conceptNoteDate}
                  onChange={(e) => handleDateChange("conceptNoteDate", e.target.value)}
                />
                {errors.conceptNoteDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.conceptNoteDate}</p>
                )}
                {!readOnly && (
                  <label className={`flex items-center gap-1.5 mt-1.5 select-none ${isSyncDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      disabled={isSyncDisabled}
                      className="accent-violet-600 rounded"
                      checked={form.conceptNoteSameAsCreated && !isCreatedNA}
                      onChange={(e) =>
                        set("conceptNoteSameAsCreated", e.target.checked)
                      }
                    />
                    <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium">Same as Concept Note Creation Date</span>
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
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
            <div className="flex items-center justify-between mb-2.5 sm:mb-3">
              <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                Commercial Approval Log
              </h3>
              {!readOnly && !addingEntry && !editingEntryId && (
                <button
                  onClick={() => {
                    setAddingEntry(true);
                    setCommercialEntryError("");
                  }}
                  className="text-xs text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 font-semibold transition-colors cursor-pointer"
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
                    <div key={entry.id} className="flex items-start gap-2.5 sm:gap-3 relative">
                      {i < form.commercialApprovalLog.length - 1 && (
                        <div className="absolute left-[10px] top-6 bottom-0 w-px bg-slate-200 dark:bg-white/8" />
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
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                                Date
                              </label>
                              <input
                                type="date"
                                min="1900-01-01"
                                max="2099-12-31"
                                className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500"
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
                                className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500"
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
                              Note (optional)
                            </label>
                            <input
                              className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500"
                              placeholder="Any context for this round…"
                              value={editEntryForm.note}
                              onChange={(e) =>
                                setEditEntryForm((prev) => ({ ...prev, note: e.target.value }))
                              }
                            />
                          </div>
                          <div className="flex gap-2 pt-1 justify-end">
                            <button
                              onClick={() => setEditingEntryId(null)}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={saveEditedEntry}
                              disabled={!editEntryForm.date}
                              className="px-3 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/8 rounded-lg px-2.5 sm:px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-700 dark:text-zinc-300 font-mono font-medium">
                                {formatDate(entry.date)}
                              </span>
                              <span
                                className={`text-[10px] sm:text-[11px] font-semibold px-1.5 py-0.5 rounded ${sm.bg} ${sm.text}`}
                              >
                                {entry.status}
                              </span>
                            </div>
                            {!readOnly && (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => startEditingEntry(entry)}
                                  className="text-slate-400 hover:text-violet-600 dark:text-zinc-400 dark:hover:text-violet-300 text-xs font-medium transition-colors cursor-pointer"
                                >
                                  edit
                                </button>
                                <span className="text-slate-300 dark:text-zinc-600">·</span>
                                <button
                                  onClick={() => removeCommercialEntry(entry.id)}
                                  className="text-slate-400 hover:text-red-500 dark:text-zinc-400 dark:hover:text-red-400 text-xs font-medium transition-colors cursor-pointer"
                                >
                                  remove
                                </button>
                              </div>
                            )}
                          </div>
                          {entry.note && (
                            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                              {entry.note}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {form.commercialApprovalLog.length === 0 && !addingEntry && (
              <p className="text-xs text-slate-400 dark:text-zinc-500 italic">
                No commercial approval entries yet.
              </p>
            )}

            {!readOnly && addingEntry && (
              <div className="bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/8 rounded-xl p-3 space-y-2">
                {commercialEntryError && (
                  <p className="text-xs text-red-500 bg-red-50 dark:bg-red-950/40 p-2 rounded-lg border border-red-200 dark:border-red-800/40">
                    {commercialEntryError}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Date</label>
                    <input
                      type="date"
                      min="1900-01-01"
                      max="2099-12-31"
                      className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500"
                      value={newEntry.date}
                      onChange={(e) => {
                        const val = e.target.value;
                        const parts = val.split("-");
                        if (parts.length === 3 && parts[0].length > 4) {
                          setNewEntry((n) => ({ ...n, date: `${parts[0].slice(0, 4)}-${parts[1]}-${parts[2]}` }));
                        } else {
                          setNewEntry((n) => ({ ...n, date: val }));
                        }
                        setCommercialEntryError("");
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Status</label>
                    <select
                      className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500"
                      value={newEntry.status}
                      onChange={(e) =>
                        setNewEntry((n) => ({
                          ...n,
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
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                    Note (optional)
                  </label>
                  <input
                    className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-hidden focus:border-violet-500"
                    placeholder="Any context for this round…"
                    value={newEntry.note}
                    onChange={(e) =>
                      setNewEntry((n) => ({ ...n, note: e.target.value }))
                    }
                  />
                </div>
                <div className="flex gap-2 pt-1 justify-end">
                  <button
                    onClick={() => {
                      setAddingEntry(false);
                      setCommercialEntryError("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={addCommercialEntry}
                    disabled={!newEntry.date}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Deployment stages */}
          <section>
            <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 sm:mb-3">
              Deployment Stages
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div data-field="kslReleaseDate">
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Release from KSL
                </label>
                <input
                  type="date"
                  disabled={readOnly}
                  min="1900-01-01"
                  max="2099-12-31"
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.kslReleaseDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.kslReleaseDate || ""}
                  onChange={(e) => handleDateChange("kslReleaseDate", e.target.value)}
                />
                {errors.kslReleaseDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.kslReleaseDate}</p>
                )}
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.stagingDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.stagingDate}
                  onChange={(e) => handleDateChange("stagingDate", e.target.value)}
                />
                {errors.stagingDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.stagingDate}</p>
                )}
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.qaStartDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.qaStartDate || ""}
                  onChange={(e) => handleDateChange("qaStartDate", e.target.value)}
                />
                {errors.qaStartDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.qaStartDate}</p>
                )}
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.qaDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.qaDate}
                  onChange={(e) => handleDateChange("qaDate", e.target.value)}
                />
                {errors.qaDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.qaDate}</p>
                )}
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.uatDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.uatDate}
                  onChange={(e) => handleDateChange("uatDate", e.target.value)}
                />
                {errors.uatDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.uatDate}</p>
                )}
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
                  className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors disabled:opacity-75 ${
                    errors.goLiveDate ? "border-red-500" : "border-slate-200 dark:border-white/10"
                  }`}
                  value={form.goLiveDate}
                  onChange={(e) => handleDateChange("goLiveDate", e.target.value)}
                />
                {errors.goLiveDate && (
                  <p className="text-red-500 text-xs mt-1 font-medium">{errors.goLiveDate}</p>
                )}
              </div>
            </div>
          </section>

          {/* Stage Controls */}
          <section>
            <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 sm:mb-3">
              Stage Controls
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Current Stage
                  </label>
                  {!readOnly && (
                    <span
                      className={`text-[10px] sm:text-[10.5px] font-semibold flex items-center gap-1 ${
                        !form.stageOverride
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          !form.stageOverride ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                      {!form.stageOverride ? "Auto from dates" : "Manual override"}
                    </span>
                  )}
                </div>
                
                <div className="space-y-2">
                  <select
                    disabled={readOnly || !form.stageOverride}
                    className={`w-full bg-slate-50 dark:bg-zinc-800 border rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 transition-colors ${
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
          </section>

          {/* Remarks Section Card Trigger */}
          {/* Remarks Section Card Trigger */}
          <section>
            <div className="flex items-center justify-between mb-2 sm:mb-2.5">
              <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                Remarks
              </h3>
              <button
                type="button"
                onClick={() => setShowRemarksPopout(true)}
                className="flex items-center gap-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 transition-colors cursor-pointer"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="12" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
                <span>View & Manage Remarks ({remarkEntries.length})</span>
              </button>
            </div>

            <div
              onClick={() => setShowRemarksPopout(true)}
              className="w-full bg-slate-50/80 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/10 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white cursor-pointer hover:border-orange-500/60 transition-all group select-none relative"
              title="Click to open Remarks popup"
            >
              {remarkEntries.length > 0 ? (
                <div className="space-y-1.5 pr-24">
                  {remarkEntries.slice(0, 2).map((r) => (
                    <div key={r.id} className="flex items-start gap-2 min-w-0">
                      <span className="font-mono text-[10.5px] font-bold text-orange-600 dark:text-orange-400 whitespace-nowrap flex-shrink-0">
                        {r.date ? `[${formatDate(r.date)}]` : "•"}
                      </span>
                      <p className="text-xs text-slate-700 dark:text-zinc-300 truncate flex-1 min-w-0">
                        {r.text}
                      </p>
                    </div>
                  ))}
                  {remarkEntries.length > 2 && (
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-semibold block pt-0.5 truncate">
                      +{remarkEntries.length - 2} more remarks (click to open all)
                    </span>
                  )}
                </div>
              ) : (
                <span className="italic text-slate-400 dark:text-zinc-500 text-xs pr-24 block">
                  No remarks yet. Click to open popup and add date-stamped notes…
                </span>
              )}
              <div className="absolute right-3 bottom-2.5 text-[10px] text-slate-400 dark:text-zinc-500 group-hover:text-orange-600 dark:group-hover:text-orange-400 font-medium flex items-center gap-1 transition-colors pointer-events-none bg-slate-50/80 dark:bg-zinc-800/80 pl-1.5 py-0.5 rounded">
                <span>Open popup</span>
                <span>↗</span>
              </div>
            </div>
          </section>
        </div>

        {/* Modal Footer */}
        <div className="flex-shrink-0 border-t border-slate-200 dark:border-white/10 px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50 dark:bg-zinc-900">
          {confirmDelete ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 rounded-xl px-4 py-3">
              <span className="text-xs sm:text-sm font-medium text-red-700 dark:text-red-300">
                Delete <span className="font-mono font-bold">{ticket?.ticketId}</span>? This cannot be undone.
              </span>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => ticket && onDelete(ticket.id)}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors shadow-xs cursor-pointer"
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
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    Delete ticket
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleAnimatedClose}
                  className="px-3.5 sm:px-4 py-2 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                >
                  {readOnly ? "Close" : "Cancel"}
                </button>
                {!readOnly && (
                  <button
                    onClick={handleSave}
                    className="px-4 sm:px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-xs sm:text-sm font-semibold text-white transition-colors shadow-sm shadow-orange-600/30 active:scale-[0.98] cursor-pointer"
                  >
                    {isNew ? "Create ticket" : "Save changes"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Remarks Popout Modal */}
        {showRemarksPopout && (
          <div
            onClick={() => setShowRemarksPopout(false)}
            className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 sm:p-6 cursor-default flex flex-col max-h-[85dvh]"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/8 mb-3 sm:mb-4 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold text-sm">
                    ✎
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Remarks History
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      {form.ticketId || "New Ticket"} · {remarkEntries.length} recorded
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRemarksPopout(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors text-lg cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {!readOnly && !addingRemark && !editingRemarkId && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingRemark(true);
                      setNewRemarkDate(getTodayString());
                      setNewRemarkText("");
                    }}
                    className="w-full py-2 px-3 border border-dashed border-orange-400/60 hover:border-orange-500 bg-orange-50/40 hover:bg-orange-50 dark:bg-orange-950/20 dark:hover:bg-orange-950/30 text-orange-700 dark:text-orange-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <span>+ Add New Remark</span>
                  </button>
                )}

                {!readOnly && addingRemark && (
                  <div className="bg-slate-50 dark:bg-zinc-800/80 border border-orange-500/40 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                        New Remark
                      </label>
                      <input
                        type="date"
                        min="1900-01-01"
                        max="2099-12-31"
                        className="bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/10 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500"
                        value={newRemarkDate}
                        onChange={(e) => setNewRemarkDate(e.target.value)}
                      />
                    </div>
                    <textarea
                      rows={3}
                      autoFocus
                      placeholder="Add meeting notes, blocker context, or operational updates…"
                      className="w-full bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/10 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-orange-500 resize-none leading-relaxed"
                      value={newRemarkText}
                      onChange={(e) => setNewRemarkText(e.target.value)}
                    />
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingRemark(false);
                          setNewRemarkText("");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!newRemarkText.trim()}
                        onClick={handleAddRemark}
                        className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer shadow-xs"
                      >
                        Add Remark
                      </button>
                    </div>
                  </div>
                )}

                {remarkEntries.length > 0 ? (
                  <div className="space-y-2.5">
                    {remarkEntries.map((entry, idx) => {
                      const isEditing = editingRemarkId === entry.id;

                      return (
                        <div key={entry.id} className="flex items-start gap-2.5 sm:gap-3 relative group">
                          {idx < remarkEntries.length - 1 && (
                            <div className="absolute left-2.5 top-6 bottom-0 w-px bg-slate-200 dark:bg-white/8" />
                          )}
                          <div className="w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold mt-0.5 bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800/40">
                            <span>{idx + 1}</span>
                          </div>

                          {isEditing ? (
                            <div className="flex-1 bg-slate-50 dark:bg-zinc-800/90 border border-orange-500/40 rounded-xl p-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                                  Remark Date
                                </label>
                                <input
                                  type="date"
                                  min="1900-01-01"
                                  max="2099-12-31"
                                  className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500"
                                  value={editRemarkDraft.date}
                                  onChange={(e) =>
                                    setEditRemarkDraft((prev) => ({ ...prev, date: e.target.value }))
                                  }
                                />
                              </div>
                              <textarea
                                rows={3}
                                className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500 resize-none leading-relaxed"
                                value={editRemarkDraft.text}
                                onChange={(e) =>
                                  setEditRemarkDraft((prev) => ({ ...prev, text: e.target.value }))
                                }
                              />
                              <div className="flex gap-2 pt-1 justify-end">
                                <button
                                  type="button"
                                  onClick={() => setEditingRemarkId(null)}
                                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSaveEditRemark}
                                  disabled={!editRemarkDraft.text.trim()}
                                  className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex-1 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/8 rounded-xl p-3">
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="text-xs font-mono font-bold text-orange-600 dark:text-orange-400">
                                  {entry.date ? formatDate(entry.date) : "No date"}
                                </span>
                                {!readOnly && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditRemark(entry)}
                                      className="text-slate-400 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400 text-xs font-medium transition-colors cursor-pointer"
                                    >
                                      edit
                                    </button>
                                    <span className="text-slate-300 dark:text-zinc-600">·</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveRemark(entry.id)}
                                      className="text-slate-400 hover:text-red-500 dark:text-zinc-400 dark:hover:text-red-400 text-xs font-medium transition-colors cursor-pointer"
                                    >
                                      remove
                                    </button>
                                  </div>
                                )}
                              </div>
                              <p className="text-xs text-slate-700 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                                {entry.text}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  !addingRemark && (
                    <div className="text-center py-10 text-slate-400 dark:text-zinc-500 text-xs">
                      No remarks recorded yet. Click above to add your first remark.
                    </div>
                  )
                )}
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-white/8 mt-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRemarksPopout(false)}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-semibold text-white transition-all shadow-sm shadow-orange-600/30 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Custom Functional Owner Modal Popup */}
        {showAddOwnerModal && (
          <div
            onClick={() => setShowAddOwnerModal(false)}
            className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 cursor-default"
            >
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                Add Functional Owner Option
              </h4>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mb-3 sm:mb-4">
                This option will be saved in your system for this and future tickets.
              </p>
              <input
                type="text"
                autoFocus
                placeholder="e.g. Nagad Specific Team"
                value={newOwnerInput}
                onChange={(e) => setNewOwnerInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSaveNewOwner()}
                className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-violet-500 mb-3 sm:mb-4"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddOwnerModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 text-xs font-semibold text-slate-600 dark:text-zinc-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newOwnerInput.trim()}
                  onClick={handleSaveNewOwner}
                  className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                >
                  Save & Select
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Duplicate Ticket Alert Modal Popup */}
        {duplicateModalInfo && (
          <div
            onClick={() => setDuplicateModalInfo(null)}
            className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 text-center cursor-default"
            >
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-3 text-xl sm:text-2xl">
                ⚠️
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                Ticket Already Exists
              </h4>
              <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed mb-4">
                A ticket with ID{" "}
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  {duplicateModalInfo.ticketId}
                </span>{" "}
                already exists in the database
                {duplicateModalInfo.existingTitle ? ` ("${duplicateModalInfo.existingTitle}")` : ""}.
                Please choose a distinct ID before saving.
              </p>
              <button
                type="button"
                onClick={() => setDuplicateModalInfo(null)}
                className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white transition-all shadow-sm shadow-amber-600/25 active:scale-[0.98] cursor-pointer"
              >
                Go Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}