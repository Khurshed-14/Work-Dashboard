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

  // 1. Live Check: Has production go-live arrived or passed?
  if (ticket.goLiveDate && ticket.goLiveDate <= todayStr) {
    return "Live";
  }

  // 2. Projected to Go Live: UAT is confirmed complete (passed today), awaiting Go-Live
  if (ticket.uatDate && ticket.uatDate <= todayStr) {
    return "Projected to Go Live";
  }

  // 3. UAT: Has UAT started / QA finished, or target UAT date is ongoing in future?
  if (ticket.qaDate && ticket.qaDate <= todayStr) {
    return "UAT";
  }

  // If UAT date is scheduled in future and staging has already deployed
  if (ticket.uatDate && ticket.stagingDate && ticket.stagingDate <= todayStr) {
    if (ticket.qaDate && ticket.qaDate <= todayStr) {
      return "UAT";
    }
  }

  // 4. QA Completion: QA is actively underway or Staging has completed
  if (ticket.qaDate) {
    // If QA completion date is reached, it moves to UAT (handled above)
    // If staging has already been deployed, we are actively in QA
    if (ticket.stagingDate && ticket.stagingDate <= todayStr) {
      return "QA Completion";
    }
  }

  if (ticket.qaStartDate && ticket.qaStartDate <= todayStr) {
    return "QA Completion";
  }

  // 5. Staging: Staging deployed (on/before today) -> moves to QA Completion
  if (ticket.stagingDate && ticket.stagingDate <= todayStr) {
    return "QA Completion";
  }

  // 6. Release from KSL: KSL release has been delivered (on/before today) -> moves to Staging
  if (ticket.kslReleaseDate && ticket.kslReleaseDate <= todayStr) {
    return "Staging";
  }

  // 7. Awaiting KSL release handover (either future target release date or approved commercial)
  if (ticket.kslReleaseDate) {
    return "Release from KSL";
  }

  const log = ticket.commercialApprovalLog ?? [];
  const lastEntry = log[log.length - 1];
  if (lastEntry?.status === "Approved") {
    return "Release from KSL";
  }

  // 8. Commercial Approval
  if (log.length > 0 || ticket.brdApprovalDate) {
    return "Commercial Approval";
  }

  // 9. BRD Drafting / Approval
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
  if (ticket.qaStartDate || ticket.qaDate) count++;
  if (ticket.uatDate) count++;
  if (ticket.goLiveDate) count++;
  return count;
}

export const TOTAL_MILESTONES = 9;