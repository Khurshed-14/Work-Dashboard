import { Stage, Ticket } from "./types";

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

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
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const todayStr = `${year}-${month}-${day}`;

  // 1. Go-Live date
  if (ticket.goLiveDate) {
    // If today is on or past goLiveDate -> Live. If future -> Projected to Go Live
    return ticket.goLiveDate <= todayStr ? "Live" : "Projected to Go Live";
  }

  // 2. UAT Approval date
  if (ticket.uatDate) {
    // Passed -> Waiting for Go-Live deployment ('Projected to Go Live')
    // Future -> Currently in UAT
    return ticket.uatDate <= todayStr ? "Projected to Go Live" : "UAT";
  }

  // 3. QA Completion date
  if (ticket.qaDate) {
    // Passed -> QA finished, ticket is now in UAT
    // Future -> Currently being tested in QA
    return ticket.qaDate <= todayStr ? "UAT" : "QA";
  }

  // 4. Staging Deployment date
  if (ticket.stagingDate) {
    // Passed -> Staging deployed, ticket is now in QA
    // Future -> Staging not deployed yet, ticket is still awaiting release delivery ('Release from KSL')
    return ticket.stagingDate <= todayStr ? "QA" : "Release from KSL";
  }

  // 5. Release from KSL target date
  if (ticket.kslReleaseDate) {
    // Passed -> Release handed over, moves to Staging
    // Future -> Development / release pending handover ('Release from KSL')
    return ticket.kslReleaseDate <= todayStr ? "Staging" : "Release from KSL";
  }

  // 6. Commercial Approval Log
  const log = ticket.commercialApprovalLog ?? [];
  const lastEntry = log[log.length - 1];
  if (lastEntry?.status === "Approved") {
    return "Release from KSL";
  }
  if (log.length > 0) {
    return "Commercial Approval";
  }

  // 7. BRD dates
  if (ticket.brdApprovalDate) {
    return "Commercial Approval";
  }
  if (ticket.brdCreationDate) {
    return "BRD Approval";
  }
  if (ticket.conceptNoteDate) {
    return "BRD Drafting";
  }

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