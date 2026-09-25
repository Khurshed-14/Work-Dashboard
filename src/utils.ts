import { Stage, Ticket } from "./types";

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Non-breaking hyphen (\u2011) prevents line breaks between day, month, and year
const NB_HYPHEN = "\u2011";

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

export function deriveStage(
  ticket: Pick<
    Ticket,
    | "conceptNoteDate"
    | "brdCreationDate"
    | "brdApprovalDate"
    | "commercialApprovalLog"
    | "kslReleaseDate"
    | "stagingDate"
    | "qaDate"
    | "uatDate"
    | "goLiveDate"
  >
): Stage {
  if (ticket.goLiveDate) {
    const goLiveDate = new Date(ticket.goLiveDate + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (goLiveDate <= today) {
      return "Live";
    } else {
      return "Projected to Go Live";
    }
  }

  if (ticket.uatDate) return "UAT";
  if (ticket.qaDate) return "UAT";
  if (ticket.stagingDate) return "QA";
  if (ticket.kslReleaseDate) return "Staging";

  const log = ticket.commercialApprovalLog ?? [];
  const lastEntry = log[log.length - 1];
  if (lastEntry?.status === "Approved") return "Release from KSL";
  if (log.length > 0) return "Commercial Approval";

  if (ticket.brdApprovalDate) return "Commercial Approval";
  if (ticket.brdCreationDate) return "BRD Approval";
  if (ticket.conceptNoteDate) return "BRD Drafting";
  return "Concept";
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
  if (ticket.qaDate) count++;
  if (ticket.uatDate) count++;
  if (ticket.goLiveDate) count++;
  return count;
}

export const TOTAL_MILESTONES = 9;