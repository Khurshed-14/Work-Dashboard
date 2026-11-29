import { Stage, Ticket, ResponsibleParty, RemarkEntry } from "@/shared/types";

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const NB_HYPHEN = "\u2011";

export function getTodayString(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function newId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const month = MONTHS_SHORT[m - 1] || "";
  const year2 = String(y).slice(-2);
  return `${d}${NB_HYPHEN}${month}${NB_HYPHEN}${year2}`;
}

export function formatDateShort(dateStr?: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const month = MONTHS_SHORT[m - 1] || "";
  const year2 = String(y).slice(-2);
  return `${d}${NB_HYPHEN}${month}${NB_HYPHEN}${year2}`;
}

export function daysSince(dateStr: string): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr + "T00:00:00");
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

// ---------------- Remarks Serialization & Parsing ---------------- //
export function parseRemarks(notesStr?: string): RemarkEntry[] {
  if (!notesStr || !notesStr.trim()) return [];

  const segments = notesStr.split("|");
  const entries: RemarkEntry[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i].trim();
    if (!seg) continue;
    
    // Check for [YYYY-MM-DD] format (or any [date]) prefix
    const match = seg.match(/^\[(.*?)\]\s*(.*)$/s);
    if (match) {
      entries.push({
        id: `rem_${Date.now()}_${i}`,
        date: match[1].trim(),
        text: match[2].trim(),
      });
    } else {
      // Backward compatibility for existing plain text remarks
      entries.push({
        id: `rem_${Date.now()}_${i}`,
        date: "",
        text: seg,
      });
    }
  }

  return entries;
}

export function serializeRemarks(entries: RemarkEntry[]): string {
  return entries
    .filter((e) => e.text.trim())
    .map((e) => (e.date ? `[${e.date}] ${e.text.trim()}` : e.text.trim()))
    .join(" | ");
}

export function deriveStage(
  ticket: Pick<
    Ticket,
    | "conceptNoteDate"
    | "brdCreationDate"
    | "brdApprovalDate"
    | "commercialApprovalLog"
    | "kslReleaseDate"
    | "stagingDate"
    | "qaStartDate"
    | "qaDate"
    | "uatDate"
    | "goLiveDate"
  >
): Stage {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const todayStr = `${year}-${month}-${day}`;

  // 1. Live Check: If Go-Live date is passed or today
  if (ticket.goLiveDate && ticket.goLiveDate <= todayStr) {
    return "Live";
  }

  // 2. Logic (iii): QA Completion Date entered, no UAT Approval date, Go-Live date in the future
  if (
    ticket.qaDate &&
    !ticket.uatDate &&
    ticket.goLiveDate &&
    ticket.goLiveDate > todayStr
  ) {
    return "Projected to Go Live";
  }

  // 3. Fallback: KSL Release passed with no QA Start / UAT, but has future Go-Live date
  if (
    ticket.kslReleaseDate &&
    ticket.kslReleaseDate <= todayStr &&
    !ticket.qaStartDate &&
    !ticket.uatDate &&
    ticket.goLiveDate &&
    ticket.goLiveDate > todayStr
  ) {
    return "Projected to Go Live";
  }

  // 4. Projected to Go Live: UAT has finished/passed
  if (ticket.uatDate && ticket.uatDate <= todayStr) {
    return "Projected to Go Live";
  }

  // 5. UAT: QA Completion has finished/passed
  if (ticket.qaDate && ticket.qaDate <= todayStr) {
    return "UAT";
  }

  // 6. QA Completion
  if (ticket.qaDate) {
    return "QA Completion";
  }

  // 7. QA Start: Only transitions to QA Start if QA Start Date has an actual entry
  if (ticket.qaStartDate) {
    return "QA Start";
  }

  // 8. Staging: Staging date has been entered or KSL release has already been delivered
  if (ticket.stagingDate || (ticket.kslReleaseDate && ticket.kslReleaseDate <= todayStr)) {
    return "Staging";
  }

  // 9. Awaiting KSL release handover
  if (ticket.kslReleaseDate) {
    return "Release from KSL";
  }

  // 10. Logic (ii): Commercial vs Release from KSL after BRD Approval
  const log = ticket.commercialApprovalLog ?? [];
  const lastEntry = log[log.length - 1];

  // If commercial has a record that is still pending or returned (not approved), stay in Commercial Approval
  if (lastEntry && lastEntry.status !== "Approved") {
    return "Commercial Approval";
  }

  // If commercial is approved, proceed to Release from KSL
  if (lastEntry && lastEntry.status === "Approved") {
    return "Release from KSL";
  }

  // If BRD is approved and no commercial entries exist (or approved), advance to Release from KSL
  if (ticket.brdApprovalDate) {
    return "Release from KSL";
  }

  // 11. BRD Creation & Concept fallbacks
  if (ticket.brdCreationDate) {
    return "BRD Approval";
  }
  if (ticket.conceptNoteDate) {
    return "BRD Drafting";
  }

  return "Concept";
}

/**
 * Derives current responsible party:
 * 1. Concept note shared -> KonaSL is responsible for preparing BRD.
 * 2. BRD prepared -> Nagad is responsible for approving it.
 * 3. BRD approved -> KonaSL is responsible for delivering the release.
 * 4. Release delivered -> Nagad is responsible for QA, UAT and Go-Live.
 * 5. Commercial -> Nagad is responsible.
 * Otherwise -> "Unassigned".
 */
export function deriveResponsibleParty(
  stage: Stage,
  ticket?: Partial<Ticket>
): ResponsibleParty {
  switch (stage) {
    case "Concept":
      return ticket?.conceptNoteDate ? "KonaSL" : "Unassigned";
    case "BRD Drafting":
      return "KonaSL";
    case "BRD Approval":
      return "Nagad";
    case "Commercial Approval":
      return "Nagad";
    case "Release from KSL":
      return "KonaSL";
    case "Staging":
    case "QA Start":
    case "QA Completion":
    case "UAT":
    case "Projected to Go Live":
    case "Live":
      return "Nagad";
    default:
      return "Unassigned";
  }
}

export function milestonesComplete(ticket: Ticket): number {
  let count = 0;
  if (ticket.conceptNoteDate) count++;
  if (ticket.brdCreationDate) count++;
  if (ticket.brdApprovalDate) count++;
  const lastCommercial = ticket.commercialApprovalLog[ticket.commercialApprovalLog.length - 1];
  if (lastCommercial?.status === "Approved") count++;
  if (ticket.kslReleaseDate) count++;
  if (ticket.stagingDate) count++;
  if (ticket.qaStartDate) count++;
  if (ticket.qaDate) count++;
  if (ticket.uatDate) count++;
  if (ticket.goLiveDate) count++;
  return count;
}

export const TOTAL_MILESTONES = 10;