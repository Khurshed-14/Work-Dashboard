export interface JiraAuthor {
  name?: string;
  key?: string;
  displayName: string;
  avatarUrl?: string;
}

export interface JiraHistoryItem {
  id: string;
  type: "history";
  author: JiraAuthor;
  created: string;
  items: {
    field: string;
    fieldId?: string;
    fromString: string | null;
    toString: string | null;
    from?: string | null;
    to?: string | null;
  }[];
}

export interface JiraCommentItem {
  id: string;
  type: "comment";
  author: JiraAuthor;
  created: string;
  updated?: string;
  body: string;
}

export interface JiraWorklogItem {
  id: string;
  type: "worklog";
  author: JiraAuthor;
  created: string;
  started: string;
  timeSpent: string;
  comment?: string;
}

export type JiraActivityItem = JiraHistoryItem | JiraCommentItem | JiraWorklogItem;

export interface JiraAttachment {
  id: string;
  filename: string;
  author: JiraAuthor;
  created: string;
  size: number;
  mimeType: string;
  content: string;
}

export interface JiraIssueDetails {
  id: string;
  key: string;
  summary: string;
  status: string;
  statusColor?: string;
  assignee?: string;
  reporter?: string;
  created: string;
  updated: string;
  attachments: JiraAttachment[];
  history: JiraHistoryItem[];
  comments: JiraCommentItem[];
  worklogs: JiraWorklogItem[];
}

export const JIRA_DIRECT_BASE_URL = "https://jira.mynagad.com:4169";

// In development, route through Vite proxy to avoid CORS blocks
const JIRA_API_URL = import.meta.env.DEV
  ? "/jira-proxy"
  : (import.meta.env.VITE_JIRA_BASE_URL || JIRA_DIRECT_BASE_URL);

const JIRA_PAT = import.meta.env.VITE_JIRA_PAT || "";

export function normalizeJiraKey(rawId: string): string {
  if (!rawId) return "";
  const cleaned = rawId.trim().toUpperCase();
  const match = cleaned.match(/^([A-Z]+)\s*[-_]?\s*(\d+)$/);
  if (match) {
    return `${match[1]}-${match[2]}`;
  }
  return cleaned.replace(/\s+/g, "");
}

/**
 * Strictly sends a GET request to Jira REST API v2 using Bearer PAT.
 */
export async function fetchJiraTicketDetails(rawTicketId: string): Promise<JiraIssueDetails> {
  const issueKey = normalizeJiraKey(rawTicketId);
  if (!issueKey) {
    throw new Error("Invalid ticket ID.");
  }

  if (!JIRA_PAT) {
    throw new Error("VITE_JIRA_PAT is missing in your .env file.");
  }

  // Strictly GET requests with changelog expanded
  const url = `${JIRA_API_URL}/rest/api/2/issue/${issueKey}?expand=changelog`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${JIRA_PAT}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`Ticket ${issueKey} was not found on Jira.`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error("Unauthorized: Jira PAT is invalid or lacks read access.");
    }
    throw new Error(`Jira request failed (${response.status}: ${response.statusText})`);
  }

  const data = await response.json();

  // Attachments
  const attachments: JiraAttachment[] = (data.fields?.attachment || []).map((att: any) => ({
    id: att.id,
    filename: att.filename,
    author: {
      name: att.author?.name || att.author?.key,
      displayName: att.author?.displayName || "Unknown",
      avatarUrl: att.author?.avatarUrls?.["24x24"],
    },
    created: att.created,
    size: att.size,
    mimeType: att.mimeType,
    content: att.content,
  }));

  // Changelog / Field History
  const history: JiraHistoryItem[] = (data.changelog?.histories || []).map((h: any) => ({
    id: h.id,
    type: "history",
    author: {
      name: h.author?.name || h.author?.key,
      displayName: h.author?.displayName || "Unknown",
      avatarUrl: h.author?.avatarUrls?.["24x24"],
    },
    created: h.created,
    items: (h.items || []).map((item: any) => ({
      field: item.field || "Field",
      fieldId: item.fieldId,
      fromString: item.fromString,
      toString: item.toString,
      from: item.from,
      to: item.to,
    })),
  }));

  // Comments
  const comments: JiraCommentItem[] = (data.fields?.comment?.comments || []).map((c: any) => ({
    id: c.id,
    type: "comment",
    author: {
      name: c.author?.name || c.author?.key,
      displayName: c.author?.displayName || "Unknown",
      avatarUrl: c.author?.avatarUrls?.["24x24"],
    },
    created: c.created,
    updated: c.updated,
    body: c.body || "",
  }));

  // Worklogs
  const worklogs: JiraWorklogItem[] = (data.fields?.worklog?.worklogs || []).map((w: any) => ({
    id: w.id,
    type: "worklog",
    author: {
      name: w.author?.name || w.author?.key,
      displayName: w.author?.displayName || "Unknown",
      avatarUrl: w.author?.avatarUrls?.["24x24"],
    },
    created: w.created,
    started: w.started,
    timeSpent: w.timeSpent || "0m",
    comment: w.comment,
  }));

  return {
    id: data.id,
    key: data.key,
    summary: data.fields?.summary || "No summary",
    status: data.fields?.status?.name || "Unknown",
    assignee: data.fields?.assignee?.displayName || "Unassigned",
    reporter: data.fields?.reporter?.displayName || "Unknown",
    created: data.fields?.created,
    updated: data.fields?.updated,
    attachments,
    history,
    comments,
    worklogs,
  };
}

/**
 * Strictly sends a GET request to Jira REST API v2 search endpoint to fetch
 * the recent 20 tickets from project NGN, ordered by creation date descending.
 */
export async function fetchRecentJiraTickets(maxResults = 20): Promise<
  {
    ticketId: string;
    title: string;
    createdDate: string; // YYYY-MM-DD
    rawCreated: string;
    summary: string;
  }[]
> {
  if (!JIRA_PAT) {
    throw new Error("VITE_JIRA_PAT is missing in your .env file.");
  }

  // JQL strictly uses project = NGN ORDER BY created DESC
  const jql = encodeURIComponent("project = NGN ORDER BY created DESC");
  const fields = encodeURIComponent("summary,created,status");
  const url = `${JIRA_API_URL}/rest/api/2/search?jql=${jql}&maxResults=${maxResults}&fields=${fields}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${JIRA_PAT}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Unauthorized: Jira PAT is invalid or lacks read access.");
    }
    throw new Error(`Jira request failed (${response.status}: ${response.statusText})`);
  }

  const data = await response.json();
  const issues = data.issues || [];

  return issues.map((issue: any) => {
    // Format ISO string (e.g., 2026-10-17T17:36:00.000+0600) -> YYYY-MM-DD
    let createdDate = "";
    if (issue.fields?.created) {
      const d = new Date(issue.fields.created);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        createdDate = `${y}-${m}-${day}`;
      }
    }

    return {
      ticketId: normalizeJiraKey(issue.key),
      title: issue.fields?.summary || "Untitled",
      createdDate,
      rawCreated: issue.fields?.created,
      summary: issue.fields?.summary || "",
    };
  });
}