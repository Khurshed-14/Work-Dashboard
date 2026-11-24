export type KpiQuarter = "Q1" | "Q2" | "Q3" | "Q4";

export type Stage =
  | "Concept"
  | "BRD Drafting"
  | "BRD Approval"
  | "Commercial Approval"
  | "Release from KSL"
  | "Staging"
  | "QA Start"
  | "QA Completion"
  | "UAT"
  | "Projected to Go Live"
  | "Live";

export const STAGES: Stage[] = [
  "Concept",
  "BRD Drafting",
  "BRD Approval",
  "Commercial Approval",
  "Release from KSL",
  "Staging",
  "QA Start",
  "QA Completion",
  "UAT",
  "Projected to Go Live",
  "Live",
];

export type CommercialStatus = "Sent" | "Approved" | "Returned for Revision" | "Rejected";

export const COMMERCIAL_STATUSES: CommercialStatus[] = [
  "Sent",
  "Approved",
  "Returned for Revision",
  "Rejected",
];

export interface CommercialEntry {
  id: string;
  date: string;
  status: CommercialStatus;
  note?: string;
}

// ---------------- Remarks Entry ---------------- //
export interface RemarkEntry {
  id: string;
  date: string;
  text: string;
}

// ---------------- Responsible Party & Functional Owner ---------------- //
export type ResponsibleParty = "Nagad" | "KonaSL" | "Unassigned";

export const RESPONSIBLE_PARTIES: ResponsibleParty[] = ["Nagad", "KonaSL", "Unassigned"];

export const DEFAULT_FUNCTIONAL_OWNERS = [
  "Nagad Technology Team",
  "Nagad Marketing Team",
  "Nagad Product Team",
  "Nagad Commercial Team",
  "Nagad Management",
  "Regulatory",
  "Nagad Service Planning and Delivery",
  "Nagad TechOps Team",
  "Nagad DevOps Team",
  "Nagad Design and Solutions Team",
  "Nagad QA Team",
  "Nagad Network Team",
  "Nagad InfoSec/Security Team",
];

export interface Ticket {
  id: string;
  ticketId: string;
  title: string;
  createdAt: string;
  createdTimestamp: number;
  conceptNoteDate: string;
  conceptNoteSameAsCreated: boolean;
  brdCreationDate: string;
  brdApprovalDate: string;
  commercialApprovalLog: CommercialEntry[];
  kslReleaseDate?: string;
  stagingDate: string;
  qaStartDate?: string;
  qaDate: string;
  uatDate: string;
  goLiveDate: string;
  currentStage: Stage;
  stageOverride: boolean;
  notes?: string;
  isRoadmapActivity?: boolean;
kpiYear?: number | null;
  kpiQuarter?: KpiQuarter | null;
  kpiPoints?: number;

  // Responsible Party & Ownership
  responsibleParty?: ResponsibleParty;
  responsiblePartyOverride?: boolean;
  functionalOwner?: string;
}

export const STAGE_META: Record<
  Stage,
  {
    dotColor: string;
    badgeBg: string;
    badgeText: string;
    cardAccent: string;
    headerText: string;
  }
> = {
  Concept: {
    dotColor: "bg-amber-800 dark:bg-amber-600",
    badgeBg: "bg-amber-900/15 dark:bg-amber-950/70 border border-amber-800/30 dark:border-amber-700/40",
    badgeText: "text-amber-900 dark:text-amber-300 font-semibold",
    cardAccent: "border-l-amber-800 dark:border-l-amber-600",
    headerText: "text-amber-900 dark:text-amber-400",
  },
  "BRD Drafting": {
    dotColor: "bg-blue-500",
    badgeBg: "bg-blue-100/80 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/40",
    badgeText: "text-blue-800 dark:text-blue-300 font-semibold",
    cardAccent: "border-l-blue-500 dark:border-l-blue-400",
    headerText: "text-blue-700 dark:text-blue-400",
  },
  "BRD Approval": {
    dotColor: "bg-indigo-500",
    badgeBg: "bg-indigo-100/80 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/40",
    badgeText: "text-indigo-800 dark:text-indigo-300 font-semibold",
    cardAccent: "border-l-indigo-500 dark:border-l-indigo-400",
    headerText: "text-indigo-700 dark:text-indigo-400",
  },
  "Commercial Approval": {
    dotColor: "bg-amber-500",
    badgeBg: "bg-amber-100/80 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/40",
    badgeText: "text-amber-800 dark:text-amber-300 font-semibold",
    cardAccent: "border-l-amber-500 dark:border-l-amber-400",
    headerText: "text-amber-700 dark:text-amber-400",
  },
  "Release from KSL": {
    dotColor: "bg-fuchsia-600 dark:bg-fuchsia-400",
    badgeBg: "bg-fuchsia-100 dark:bg-fuchsia-950/60 border border-fuchsia-300 dark:border-fuchsia-800/40",
    badgeText: "text-fuchsia-900 dark:text-fuchsia-300 font-semibold",
    cardAccent: "border-l-fuchsia-600 dark:border-l-fuchsia-400",
    headerText: "text-fuchsia-900 dark:text-fuchsia-400",
  },
  Staging: {
    dotColor: "bg-violet-500",
    badgeBg: "bg-violet-100/80 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800/40",
    badgeText: "text-violet-800 dark:text-violet-300 font-semibold",
    cardAccent: "border-l-violet-500 dark:border-l-violet-400",
    headerText: "text-violet-700 dark:text-violet-400",
  },
  "QA Start": {
    dotColor: "bg-cyan-500",
    badgeBg: "bg-cyan-100/80 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800/40",
    badgeText: "text-cyan-800 dark:text-cyan-300 font-semibold",
    cardAccent: "border-l-cyan-500 dark:border-l-cyan-400",
    headerText: "text-cyan-700 dark:text-cyan-400",
  },
  "QA Completion": {
    dotColor: "bg-sky-500",
    badgeBg: "bg-sky-100/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/40",
    badgeText: "text-sky-800 dark:text-sky-300 font-semibold",
    cardAccent: "border-l-sky-500 dark:border-l-sky-400",
    headerText: "text-sky-700 dark:text-sky-400",
  },
  UAT: {
    dotColor: "bg-teal-500",
    badgeBg: "bg-teal-100/80 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/40",
    badgeText: "text-teal-800 dark:text-teal-300 font-semibold",
    cardAccent: "border-l-teal-500 dark:border-l-teal-400",
    headerText: "text-teal-700 dark:text-teal-400",
  },
  "Projected to Go Live": {
    dotColor: "bg-cyan-600 dark:bg-cyan-400",
    badgeBg: "bg-cyan-100 dark:bg-cyan-950/60 border border-cyan-300 dark:border-cyan-800/40",
    badgeText: "text-cyan-900 dark:text-cyan-200 font-bold",
    cardAccent: "border-l-cyan-600 dark:border-l-cyan-400",
    headerText: "text-cyan-900 dark:text-cyan-400",
  },
  Live: {
    dotColor: "bg-emerald-600 dark:bg-emerald-500",
    badgeBg: "bg-emerald-100/80 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/40",
    badgeText: "text-emerald-800 dark:text-emerald-300 font-semibold",
    cardAccent: "border-l-emerald-600 dark:border-l-emerald-500",
    headerText: "text-emerald-700 dark:text-emerald-400",
  },
};

export const COMMERCIAL_STATUS_META: Record<
  CommercialStatus,
  {
    bg: string;
    text: string;
    dotColor: string;
  }
> = {
  Sent: {
    bg: "bg-blue-100 dark:bg-blue-900/60 border border-blue-200 dark:border-blue-800/50",
    text: "text-blue-800 dark:text-blue-200 font-semibold",
    dotColor: "bg-blue-500",
  },
  Approved: {
    bg: "bg-emerald-100 dark:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/50",
    text: "text-emerald-800 dark:text-emerald-200 font-semibold",
    dotColor: "bg-emerald-500",
  },
  "Returned for Revision": {
    bg: "bg-amber-100 dark:bg-amber-900/60 border border-amber-200 dark:border-amber-800/50",
    text: "text-amber-800 dark:text-amber-200 font-semibold",
    dotColor: "bg-amber-500",
  },
  Rejected: {
    bg: "bg-rose-100 dark:bg-rose-900/60 border border-rose-200 dark:border-rose-800/50",
    text: "text-rose-800 dark:text-rose-200 font-semibold",
    dotColor: "bg-rose-500",
  },
};