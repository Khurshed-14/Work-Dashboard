import type { AppConfig } from "@/services/configService";

export type Tab =
  | "master"
  | "home"
  | "board"
  | "records"
  | "roadmap"
  | "kpi"
  | "multigantt"
  | "releases"
  | "calendar"
  | "chat";

export interface NavItem {
  key: Tab;
  label: string;
  icon: string;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: "master",
    label: "Master Dashboard",
    icon: "❖",
    description: "Complete portfolio, lifecycle & KPI rollups by year/quarter",
  },
  {
    key: "home",
    label: "Home",
    icon: "⊞",
    description: "Overview and sorted ticket cards",
  },
  {
    key: "board",
    label: "Board",
    icon: "⋮⋮",
    description: "Kanban workflow stages and transitions",
  },
  {
    key: "records",
    label: "Records",
    icon: "≡",
    description: "Spreadsheet grid and advanced filtering",
  },
  {
    key: "roadmap",
    label: "Roadmap",
    icon: "⚑",
    description: "Selected roadmap activities and milestones",
  },
  {
    key: "kpi",
    label: "KPI",
    icon: "◈",
    description: "Quarterly KPI points and BDT valuation",
  },
  {
    key: "multigantt",
    label: "Multi Gantt",
    icon: "▤",
    description: "Compare multiple ticket timelines on one canvas",
  },
  {
    key: "releases",
    label: "Release Dates",
    icon: "◷",
    description: "Upcoming delivery pipeline from KonaSL",
  },
  {
    key: "calendar",
    label: "Calendar",
    icon: "▦",
    description: "Monthly schedule and go-live timelines",
  },
  {
    key: "chat",
    label: "AI Assistant",
    icon: "✦",
    description: "Query tickets with Gemini natural language",
  },
];

export const NAV_CONFIG_MAP: Record<Tab, keyof AppConfig> = {
  master: "show_nav_master",
  home: "show_nav_home",
  board: "show_nav_board",
  records: "show_nav_records",
  roadmap: "show_nav_roadmap",
  kpi: "show_nav_kpi",
  multigantt: "show_nav_multigantt",
  releases: "show_nav_releases",
  calendar: "show_nav_calendar",
  chat: "show_nav_chat",
};
