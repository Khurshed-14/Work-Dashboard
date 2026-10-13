// src/jiraService.ts

export interface JiraHistoryItem {
  field: string;
  from?: string;
  to?: string;
  attachmentId?: string;
  attachmentUrl?: string;
}

export interface JiraHistoryRecord {
  id: string;
  author: string;
  authorAvatar?: string;
  created: string;
  isCreation?: boolean;
  items: JiraHistoryItem[];
}

export interface JiraCreatedTicket {
  ticketId: string;
  title: string;
  createdAt: string; // YYYY-MM-DD
  createdTimestamp: number;
}

// Always route through /jira-proxy:
// - In local development: routed by Vite proxy in vite.config.ts
// - On Vercel: routed by Vercel server rewrite in vercel.json
const JIRA_API_URL = "/jira-proxy";

// Direct URL used exclusively for clickable download links opening in new browser tabs
const JIRA_DIRECT_URL = (import.meta.env.VITE_JIRA_BASE_URL || "https://jira.mynagad.com:4169").replace(/\/+$/, "");
const JIRA_PAT = import.meta.env.VITE_JIRA_PAT || "";

/**
 * Normalizes any ticket key by stripping whitespace around hyphens.
 * Example: "NGN - 1704", "ngn  -  1704", or "NGN-1704" -> "NGN-1704"
 */
export function normalizeJiraKey(key: string): string {
  if (!key) return "";
  return key
    .trim()
    .toUpperCase()
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, "");
}

/**
 * Formats Jira ISO timestamp into: "05/Oct/26 5:55 PM"
 */
export function formatJiraDateTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;

  const day = String(d.getDate()).padStart(2, "0");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mon = months[d.getMonth()];
  const yr = String(d.getFullYear()).slice(-2);

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day}/${mon}/${yr} ${hours}:${minutes} ${ampm}`;
}

/**
 * Retrieves the full activity history and attachment links for a specific Jira issue.
 * STRICTLY READ-ONLY (HTTP GET request only). Never modifies anything in Jira.
 */
export async function fetchJiraIssueHistory(issueKey: string): Promise<JiraHistoryRecord[]> {
  const cleanKey = normalizeJiraKey(issueKey);
  if (!cleanKey) return [];

  const endpoint = `${JIRA_API_URL}/rest/api/2/issue/${encodeURIComponent(cleanKey)}?expand=changelog&fields=summary,creator,reporter,created`;

  const headers: Record<string, string> = {
    "Accept": "application/json",
  };

  if (JIRA_PAT) {
    headers["Authorization"] = `Bearer ${JIRA_PAT}`;
  }

  const res = await fetch(endpoint, {
    method: "GET",
    headers,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Jira HTTP ${res.status}: ${errorText}`);
  }

  const data = await res.json();
  const records: JiraHistoryRecord[] = [];

  // 1. Initial "created issue" event
  if (data.fields?.created) {
    const creator = data.fields.creator || data.fields.reporter;
    records.push({
      id: "issue-created",
      author: creator?.displayName || creator?.name || "Unknown",
      authorAvatar: creator?.avatarUrls?.["24x24"] || creator?.avatarUrls?.["48x48"],
      created: data.fields.created,
      isCreation: true,
      items: [],
    });
  }

  // 2. Subsequent changelog items
  const histories = data.changelog?.histories || [];
  for (const hist of histories) {
    const items: JiraHistoryItem[] = (hist.items || []).map((item: any) => {
      const isAttachment = String(item.field || "").toLowerCase() === "attachment";
      let attachmentUrl: string | undefined = undefined;
      let attachmentId: string | undefined = undefined;

      if (isAttachment && item.to) {
        attachmentId = String(item.to);
        attachmentUrl = `${JIRA_DIRECT_URL}/secure/attachment/${item.to}/${encodeURIComponent(item.toString || "")}`;
      }

      return {
        field: item.field || "",
        from: item.fromString ?? undefined,
        to: item.toString ?? undefined,
        attachmentId,
        attachmentUrl,
      };
    });

    records.push({
      id: String(hist.id),
      author: hist.author?.displayName || hist.author?.name || "Unknown Author",
      authorAvatar: hist.author?.avatarUrls?.["24x24"] || hist.author?.avatarUrls?.["48x48"],
      created: hist.created,
      isCreation: false,
      items,
    });
  }

  return records.sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime());
}

/**
 * Searches for newly created Jira tickets from project NGN.
 * STRICTLY READ-ONLY (HTTP GET request only). Never edits or alters anything in Jira.
 * Defaults to fetching the latest 20 tickets.
 */
export async function fetchRecentJiraTickets(limit = 20): Promise<JiraCreatedTicket[]> {
  const jql = encodeURIComponent("project = NGN ORDER BY created DESC");
  const endpoint = `${JIRA_API_URL}/rest/api/2/search?jql=${jql}&maxResults=${limit}&fields=summary,created`;

  const headers: Record<string, string> = {
    "Accept": "application/json",
  };

  if (JIRA_PAT) {
    headers["Authorization"] = `Bearer ${JIRA_PAT}`;
  }

  const res = await fetch(endpoint, {
    method: "GET",
    headers,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Jira HTTP ${res.status}: ${errorText}`);
  }

  const data = await res.json();
  const issues = data.issues || [];

  return issues.map((issue: any) => {
    const rawDate = issue.fields?.created ? new Date(issue.fields.created) : new Date();

    const y = rawDate.getFullYear();
    const m = String(rawDate.getMonth() + 1).padStart(2, "0");
    const d = String(rawDate.getDate()).padStart(2, "0");
    const createdAt = `${y}-${m}-${d}`;

    return {
      ticketId: normalizeJiraKey(String(issue.key)),
      title: String(issue.fields?.summary || "Untitled Ticket").trim(),
      createdAt,
      createdTimestamp: rawDate.getTime(),
    };
  });
}