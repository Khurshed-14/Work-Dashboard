import { useState, useMemo } from "react";
import { Ticket, Stage, STAGES, STAGE_META, COMMERCIAL_STATUS_META } from "./types";
import { formatDateShort } from "./utils";

interface Props {
  tickets: Ticket[];
  onOpen: (ticket: Ticket) => void;
}

type SortKey =
  | "ticketId"
  | "title"
  | "currentStage"
  | "createdAt"
  | "conceptNoteDate"
  | "brdCreationDate"
  | "brdApprovalDate"
  | "kslReleaseDate"
  | "stagingDate"
  | "qaDate"
  | "uatDate"
  | "projectedGoLive"
  | "goLiveDate";

function DateCell({
  value,
  colorScheme,
}: {
  value?: string;
  colorScheme?: "emerald" | "cyan";
}) {
  if (!value) return <span className="text-slate-400 dark:text-zinc-600 tabular-nums text-xs">—</span>;

  let textClass = "text-slate-600 dark:text-zinc-400";
  if (colorScheme === "emerald") {
    textClass = "text-emerald-600 dark:text-emerald-400 font-semibold";
  } else if (colorScheme === "cyan") {
    textClass = "text-cyan-600 dark:text-cyan-400 font-semibold";
  }

  return (
    <span className={`tabular-nums text-xs ${textClass}`}>
      {formatDateShort(value)}
    </span>
  );
}

export default function ListView({ tickets, onOpen }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [stageFilter, setStageFilter] = useState<Stage | "All">("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((a) => !a);
    else { setSortKey(key); setSortAsc(true); }
  }

  const filtered = useMemo(() => {
    let list = [...tickets];
    if (stageFilter !== "All") list = list.filter((t) => t.currentStage === stageFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) => t.ticketId.toLowerCase().includes(q) || t.title.toLowerCase().includes(q)
      );
    }
    if (dateFrom) list = list.filter((t) => t.goLiveDate && t.goLiveDate >= dateFrom);
    if (dateTo) list = list.filter((t) => t.goLiveDate && t.goLiveDate <= dateTo);

    return list.sort((a, b) => {
      let av = "";
      let bv = "";

      if (sortKey === "projectedGoLive") {
        av = a.currentStage === "Projected to Go Live" ? a.goLiveDate || "" : "";
        bv = b.currentStage === "Projected to Go Live" ? b.goLiveDate || "" : "";
      } else if (sortKey === "goLiveDate") {
        av = a.currentStage === "Live" ? a.goLiveDate || "" : "";
        bv = b.currentStage === "Live" ? b.goLiveDate || "" : "";
      } else {
        av = (a[sortKey as keyof Ticket] ?? "") as string;
        bv = (b[sortKey as keyof Ticket] ?? "") as string;
      }

      const cmp = String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });
  }, [tickets, sortKey, sortAsc, stageFilter, search, dateFrom, dateTo]);

  const stageCounts = useMemo(
    () =>
      STAGES.reduce<Record<string, number>>((acc, s) => {
        acc[s] = tickets.filter((t) => t.currentStage === s).length;
        return acc;
      }, {}),
    [tickets]
  );

  function SortTh({ col, label, width }: { col: SortKey; label: string; width?: string }) {
    const active = sortKey === col;
    return (
      <th className={`text-left pb-3 pr-4 whitespace-nowrap ${width ?? ""}`}>
        <button
          onClick={() => toggleSort(col)}
          className={`flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider transition-colors group ${
            active ? "text-violet-600 dark:text-violet-400" : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
          }`}
        >
          {label}
          <span className={`text-[10px] transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-50"}`}>
            {active ? (sortAsc ? "↑" : "↓") : "↕"}
          </span>
        </button>
      </th>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 dark:bg-zinc-950">
      {/* Filter bar */}
      <div className="flex-shrink-0 border-b border-slate-200 dark:border-white/6 bg-white dark:bg-zinc-950 px-6 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative">
            <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-400" width="12" height="12" viewBox="0 0 13 13" fill="none">
              <circle cx="5.5" cy="5.5" r="4" stroke="currentColor" strokeWidth="1.5" />
              <path d="M9 9l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID or title…"
              className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg pl-7 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors w-48"
            />
          </div>

          {/* Stage pills */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => setStageFilter("All")}
              className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${
                stageFilter === "All"
                  ? "bg-slate-900 text-white dark:bg-zinc-700 dark:text-white"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-slate-100 dark:bg-transparent"
              }`}
            >
              All <span className="opacity-60 ml-0.5">{tickets.length}</span>
            </button>
            {STAGES.map((s) => {
              const meta = STAGE_META[s];
              const active = stageFilter === s;
              return (
                <button
                  key={s}
                  onClick={() => setStageFilter(s)}
                  className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${
                    active ? `${meta.badgeBg}${meta.badgeText}` : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 bg-slate-100 dark:bg-transparent"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${active ? meta.dotColor : "bg-slate-400 dark:bg-zinc-700"}`} />
                  {s}
                  {stageCounts[s] > 0 && (
                    <span className={active ? "opacity-75" : "text-slate-500 dark:text-zinc-400"}>{stageCounts[s]}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Go-live date range */}
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">Date Range:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-zinc-400 focus:outline-none focus:border-violet-500 transition-colors"
              title="From"
            />
            <span className="text-slate-400 text-xs">→</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/8 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-zinc-400 focus:outline-none focus:border-violet-500 transition-colors"
              title="To"
            />
            {(dateFrom || dateTo) && (
              <button
                onClick={() => { setDateFrom(""); setDateTo(""); }}
                className="text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-300 px-1.5 py-1 rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Count */}
      <div className="flex-shrink-0 px-6 pt-3 pb-1">
        <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
          {filtered.length} record{filtered.length !== 1 ? "s" : ""}
          {stageFilter !== "All" || search || dateFrom || dateTo ? " — filtered" : ""}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-zinc-500 text-sm">
          No records match the current filters.
        </div>
      ) : (
        <div className="flex-1 overflow-auto px-6 pb-6">
          <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 bg-slate-50 dark:bg-zinc-950 z-10">
              <tr className="border-b border-slate-200 dark:border-white/8">
                <SortTh col="ticketId" label="ID" width="w-28" />
                <SortTh col="title" label="Title" width="min-w-[220px]" />
                <SortTh col="currentStage" label="Stage" width="w-40" />
                <SortTh col="createdAt" label="Created" width="w-28" />
                <SortTh col="conceptNoteDate" label="Concept Note" width="w-28" />
                <SortTh col="brdCreationDate" label="BRD Draft" width="w-28" />
                <SortTh col="brdApprovalDate" label="BRD Appr." width="w-28" />
                <th className="text-left pb-3 pr-4 w-36 whitespace-nowrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Commercial</span>
                </th>
                <SortTh col="kslReleaseDate" label="Release KSL" width="w-28" />
                <SortTh col="stagingDate" label="Staging" width="w-28" />
                <SortTh col="qaDate" label="QA" width="w-24" />
                <SortTh col="uatDate" label="UAT" width="w-24" />
                <SortTh col="projectedGoLive" label="Projected Go-Live" width="w-32" />
                <SortTh col="goLiveDate" label="Live" width="w-28" />
                <th className="text-left pb-3 whitespace-nowrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Remarks</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const meta = STAGE_META[t.currentStage];
                const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];

                const isProjected = t.currentStage === "Projected to Go Live";
                const isLive = t.currentStage === "Live";

                const projectedDate = isProjected ? t.goLiveDate : "";
                const liveDate = isLive ? t.goLiveDate : "";

                return (
                  <tr
                    key={t.id}
                    onClick={() => onOpen(t)}
                    className="border-b border-slate-200/70 dark:border-white/5 hover:bg-slate-100/70 dark:hover:bg-white/[0.025] cursor-pointer transition-colors group"
                  >
                    <td className="py-3 pr-4 align-top">
                      <span className="font-mono text-xs text-slate-600 dark:text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 font-medium transition-colors">
                        {t.ticketId || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 leading-normal min-w-[200px] block whitespace-normal break-words">
                        {t.title || <span className="italic text-slate-400 dark:text-zinc-600 font-normal">Untitled</span>}
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
                        {t.currentStage}
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.createdAt} /></td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.conceptNoteDate} /></td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.brdCreationDate} /></td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.brdApprovalDate} /></td>
                    <td className="py-3 pr-4 align-top">
                      {lastComm ? (
                        <div className="flex flex-col gap-0.5">
                          <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${COMMERCIAL_STATUS_META[lastComm.status].bg} ${COMMERCIAL_STATUS_META[lastComm.status].text}`}>
                            {lastComm.status === "Returned for Revision" ? "Returned" : lastComm.status}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums font-medium">{formatDateShort(lastComm.date)}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-zinc-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.kslReleaseDate} /></td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.stagingDate} /></td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.qaDate} /></td>
                    <td className="py-3 pr-4 align-top"><DateCell value={t.uatDate} /></td>
                    <td className="py-3 pr-4 align-top">
                      <DateCell value={projectedDate} colorScheme="cyan" />
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <DateCell value={liveDate} colorScheme="emerald" />
                    </td>
                    <td className="py-3 align-top">
                      {t.notes
                        ? <span className="text-[11px] text-slate-500 dark:text-zinc-400 max-w-[180px] block truncate">{t.notes}</span>
                        : <span className="text-slate-400 dark:text-zinc-600 text-xs">—</span>
                      }
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}