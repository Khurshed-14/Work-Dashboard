import * as XLSX from "xlsx";
import type { CommercialEntry, CommercialStatus, ResponsibleParty, Stage, Ticket } from "@/shared/types";
import { deriveResponsibleParty, deriveStage } from "@/shared/utils";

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

export interface ExportColumnOption {
  key: string;
  label: string;
  getValue: (t: Ticket) => string;
}

export const EXPORT_AVAILABLE_COLUMNS: ExportColumnOption[] = [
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

export function parseTicketRows(rows: Record<string, any>[]): Ticket[] {
  return rows.map((r, i) => {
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
          });;
}

export function downloadTicketExport(
  tickets: Ticket[],
  selectedFieldKeys: string[],
  scope: "all" | "roadmap" | "selected",
): void {
  const activeColumns = EXPORT_AVAILABLE_COLUMNS.filter((column) =>
    selectedFieldKeys.includes(column.key),
  );
  const rows = tickets.map((ticket, index) => {
    const rowData: Record<string, any> = { SL: index + 1 };
    activeColumns.forEach((column) => {
      rowData[column.label] = column.getValue(ticket);
    });
    return rowData;
  });
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = Object.keys(rows[0] || {}).map((key) => {
    const maxLength = Math.max(
      key.length,
      ...rows.map((row) => String(row[key] || "").length),
    );
    return { wch: Math.min(Math.max(maxLength + 3, key === "SL" ? 6 : 12), 45) };
  });

  const workbook = XLSX.utils.book_new();
  const sheetName = scope === "roadmap" ? "Roadmap Tickets" : "NGN Tickets";
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  const suffix = scope === "roadmap" ? "roadmap" : scope === "selected" ? "custom" : "all";
  const fileName = "ngn-tickets-" + suffix + "-" + new Date().toISOString().slice(0, 10) + ".xlsx";
  XLSX.writeFile(workbook, fileName);
}
