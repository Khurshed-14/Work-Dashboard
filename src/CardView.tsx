import { useState } from "react";
import { Ticket, STAGE_META } from "./types";
import { formatDateShort, milestonesComplete, TOTAL_MILESTONES, daysSince } from "./utils";

interface Props {
  tickets: Ticket[];
  readOnly?: boolean;
  onOpen: (ticket: Ticket) => void;
  onOpenGantt: (ticket: Ticket) => void;
  onDeleteAll?: () => void;
}

type SortMode = "ngn" | "newest" | "oldest" | "stage" | "alpha";

const MILESTONE_LABELS = [
  "Concept", "BRD Draft", "BRD Appr.", "Commercial",
  "Release KSL", "Staging", "QA", "UAT", "Go-Live",
];

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMilestoneFill(t: Ticket): boolean[] {
  const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];
  return [
    !!t.conceptNoteDate,
    !!t.brdCreationDate,
    !!t.brdApprovalDate,
    lastComm?.status === "Approved",
    !!t.kslReleaseDate,
    !!t.stagingDate,
    !!(t.qaStartDate || t.qaDate),
    !!t.uatDate,
    !!t.goLiveDate,
  ];
}

function lastActivity(t: Ticket): string {
  const today = getTodayString();

  if (t.goLiveDate) {
    return t.goLiveDate > today
      ? `Target Go-Live ${formatDateShort(t.goLiveDate)}`
      : `Went live ${formatDateShort(t.goLiveDate)}`;
  }
  if (t.uatDate) {
    return t.uatDate > today
      ? `UAT target ${formatDateShort(t.uatDate)}`
      : `UAT approved ${formatDateShort(t.uatDate)}`;
  }
  if (t.qaDate) {
    return t.qaDate > today
      ? `QA target ${formatDateShort(t.qaDate)}`
      : `QA done ${formatDateShort(t.qaDate)}`;
  }
  if (t.qaStartDate) {
    return t.qaStartDate > today
      ? `QA starts ${formatDateShort(t.qaStartDate)}`
      : `QA started ${formatDateShort(t.qaStartDate)}`;
  }
  if (t.stagingDate) {
    return t.stagingDate > today
      ? `Staging target ${formatDateShort(t.stagingDate)}`
      : `Staged ${formatDateShort(t.stagingDate)}`;
  }
  if (t.kslReleaseDate) {
    return t.kslReleaseDate > today
      ? `KSL release target ${formatDateShort(t.kslReleaseDate)}`
      : `Released from KSL ${formatDateShort(t.kslReleaseDate)}`;
  }

  const last = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];
  if (last) {
    return `Commercial: ${last.status} ${formatDateShort(last.date)}`;
  }
  if (t.brdApprovalDate) {
    return t.brdApprovalDate > today
      ? `BRD approval target ${formatDateShort(t.brdApprovalDate)}`
      : `BRD approved ${formatDateShort(t.brdApprovalDate)}`;
  }
  if (t.brdCreationDate) {
    return t.brdCreationDate > today
      ? `BRD target ${formatDateShort(t.brdCreationDate)}`
      : `BRD created ${formatDateShort(t.brdCreationDate)}`;
  }
  if (t.conceptNoteDate) {
    return `Concept ${formatDateShort(t.conceptNoteDate)}`;
  }
  if (t.createdAt) {
    return `Created ${formatDateShort(t.createdAt)}`;
  }

  return "No activity yet";
}

const STAGE_ORDER = [
  "Concept", "BRD Drafting", "BRD Approval",
  "Commercial Approval", "Release from KSL", "Staging", "QA Completion", "UAT", "Projected to Go Live", "Live",
];

function extractTicketNumber(idStr: string): number {
  const match = idStr.match(/\d+/);
  return match ? parseInt(match[0], 10) : Number.MAX_SAFE_INTEGER;
}

function TicketCard({ t, onOpen, onOpenGantt }: { t: Ticket; onOpen: () => void; onOpenGantt: (t: Ticket) => void }) {
  const meta = STAGE_META[t.currentStage];
  const done = milestonesComplete(t);
  const pct = Math.round((done / TOTAL_MILESTONES) * 100);
  const milestones = getMilestoneFill(t);
  const age = t.createdAt ? daysSince(t.createdAt) : null;
  const activity = lastActivity(t);

  return (
    <div
      onClick={onOpen}
      className="w-full text-left bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-2xl overflow-hidden shadow-xs hover:shadow-md dark:shadow-none hover:border-slate-300 dark:hover:border-white/20 transition-all duration-200 cursor-pointer group"
    >
      <div className={`h-1.5 ${meta.dotColor}`} />

      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
            {t.currentStage}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-500 flex-shrink-0 font-medium">
            {t.ticketId}
          </span>
        </div>

        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
            {t.title || <span className="italic text-slate-400 dark:text-zinc-600">Untitled ticket</span>}
          </h3>
        </div>

        <div className="mb-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">Progress</span>
            <span className="text-[10px] font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">{pct}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-500 ${meta.dotColor}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-1 mb-3">
          {milestones.map((filled, i) => (
            <div key={i} title={MILESTONE_LABELS[i]} className="flex-1">
              <div className={`h-1.5 rounded-full transition-colors ${filled ? meta.dotColor : "bg-slate-100 dark:bg-zinc-800"}`} />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/5">
          <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">{activity}</span>
          <div className="flex items-center gap-2 flex-shrink-0">
            {age !== null && (
              <span className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums font-medium">
                {age === 0 ? "today" : `${age}d ago`}
              </span>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenGantt(t);
              }}
              title="View Gantt Chart"
              className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <rect x="0" y="2" width="4" height="2" rx="0.5" fill="currentColor" opacity="0.6" />
                <rect x="2" y="5" width="6" height="2" rx="0.5" fill="currentColor" />
                <rect x="1" y="8" width="5" height="1.5" rx="0.5" fill="currentColor" opacity="0.7" />
              </svg>
              Gantt
            </button>
          </div>
        </div>

        {t.notes && (
          <p className="mt-2 text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 border-t border-slate-100 dark:border-white/5 pt-2">{t.notes}</p>
        )}
      </div>
    </div>
  );
}

export default function CardView({ tickets, readOnly = false, onOpen, onOpenGantt, onDeleteAll }: Props) {
  const [sortMode, setSortMode] = useState<SortMode>("ngn");

  const sorted = [...tickets].sort((a, b) => {
    switch (sortMode) {
      case "ngn": {
        const numA = extractTicketNumber(a.ticketId);
        const numB = extractTicketNumber(b.ticketId);
        if (numA !== numB) return numA - numB;
        return a.ticketId.localeCompare(b.ticketId);
      }
      case "newest":
        return b.createdTimestamp - a.createdTimestamp;
      case "oldest":
        return a.createdTimestamp - b.createdTimestamp;
      case "stage":
        return STAGE_ORDER.indexOf(a.currentStage) - STAGE_ORDER.indexOf(b.currentStage);
      case "alpha":
        return a.title.localeCompare(b.title);
    }
  });

  const byStage = sortMode === "stage";

  const stageGroups: { stage: string; tickets: Ticket[] }[] = byStage
    ? STAGE_ORDER.filter((s) => sorted.some((t) => t.currentStage === s)).map(
        (s) => ({ stage: s, tickets: sorted.filter((t) => t.currentStage === s) })
      )
    : [];

  const SORT_OPTS: { key: SortMode; label: string }[] = [
    { key: "ngn", label: "NGN ID" },
    { key: "newest", label: "Newest first" },
    { key: "oldest", label: "Oldest first" },
    { key: "stage", label: "By stage" },
    { key: "alpha", label: "A → Z" },
  ];

  if (tickets.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-zinc-600 text-sm">
        No tickets match your search.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-6 py-5">
      <div className="flex items-center gap-1 mb-5 flex-wrap">
        <span className="text-xs text-slate-500 dark:text-zinc-500 mr-1 font-medium">Sort:</span>
        {SORT_OPTS.map((o) => (
          <button
            key={o.key}
            onClick={() => setSortMode(o.key)}
            className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${
              sortMode === o.key
                ? "bg-slate-900 text-white dark:bg-zinc-700 dark:text-white"
                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
            }`}
          >
            {o.label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-slate-500 dark:text-zinc-500 tabular-nums font-medium">
            {tickets.length} ticket{tickets.length !== 1 ? "s" : ""}
          </span>
          {!readOnly && onDeleteAll && tickets.length > 0 && (
            <button
              onClick={onDeleteAll}
              title="Delete all records"
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors border border-rose-200 dark:border-rose-900/50 flex items-center gap-1.5"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
              <span>Delete All</span>
            </button>
          )}
        </div>
      </div>

      {byStage ? (
        <div className="space-y-8">
          {stageGroups.map(({ stage, tickets: group }) => {
            const meta = STAGE_META[stage as keyof typeof STAGE_META];
            return (
              <div key={stage}>
                <div className="flex items-center gap-2 mb-3">
                  <span className={`w-2 h-2 rounded-full ${meta.dotColor}`} />
                  <span className={`text-xs font-semibold uppercase tracking-wider ${meta.headerText}`}>
                    {stage}
                  </span>
                  <span className="text-xs text-slate-400 dark:text-zinc-500 font-medium">{group.length}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {group.map((t) => (
                    <TicketCard key={t.id} t={t} onOpen={() => onOpen(t)} onOpenGantt={() => onOpenGantt(t)} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {sorted.map((t) => (
            <TicketCard key={t.id} t={t} onOpen={() => onOpen(t)} onOpenGantt={() => onOpenGantt(t)} />
          ))}
        </div>
      )}
    </div>
  );
}