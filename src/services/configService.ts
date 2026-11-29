import { supabase } from "@/services/supabaseClient";

export interface AppConfig {
  enable_jira_fetch: boolean;
  show_jira_history: boolean;
  kpi_point_rate: number;
  year_points_overrides: Record<string, any>;
  separate_ticket_ids_by_year: Record<string, any>;
  show_nav_master: boolean;
  show_nav_home: boolean;
  show_nav_board: boolean;
  show_nav_records: boolean;
  show_nav_roadmap: boolean;
  show_nav_kpi: boolean;
  show_nav_multigantt: boolean;
  show_nav_releases: boolean;
  show_nav_calendar: boolean;
  show_nav_chat: boolean;
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  enable_jira_fetch: false,
  show_jira_history: false,
  kpi_point_rate: 10000,
  year_points_overrides: {},
  separate_ticket_ids_by_year: {},
  show_nav_master: false,
  show_nav_home: true,
  show_nav_board: true,
  show_nav_records: true,
  show_nav_roadmap: true,
  show_nav_kpi: false,
  show_nav_multigantt: true,
  show_nav_releases: true,
  show_nav_calendar: true,
  show_nav_chat: true,
};

function parseBooleanValue(val: unknown, fallback: boolean): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return fallback;
}

function parseJsonValue(
  val: unknown,
  fallback: Record<string, any>,
): Record<string, any> {
  if (val && typeof val === "object") return val as Record<string, any>;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function applyConfigRow(
  target: Partial<AppConfig>,
  key: string,
  value: unknown,
) {
  switch (key) {
    case "enable_jira_fetch":
      target.enable_jira_fetch = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.enable_jira_fetch,
      );
      break;
    case "show_jira_history":
      target.show_jira_history = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_jira_history,
      );
      break;
    case "kpi_point_rate": {
      const num = Number(value);
      if (!isNaN(num)) target.kpi_point_rate = num;
      break;
    }
    case "year_points_overrides":
      target.year_points_overrides = parseJsonValue(
        value,
        DEFAULT_APP_CONFIG.year_points_overrides,
      );
      break;
    case "separate_ticket_ids_by_year":
      target.separate_ticket_ids_by_year = parseJsonValue(
        value,
        DEFAULT_APP_CONFIG.separate_ticket_ids_by_year,
      );
      break;
    case "show_nav_master":
      target.show_nav_master = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_master,
      );
      break;
    case "show_nav_home":
      target.show_nav_home = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_home,
      );
      break;
    case "show_nav_board":
      target.show_nav_board = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_board,
      );
      break;
    case "show_nav_records":
      target.show_nav_records = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_records,
      );
      break;
    case "show_nav_roadmap":
      target.show_nav_roadmap = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_roadmap,
      );
      break;
    case "show_nav_kpi":
      target.show_nav_kpi = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_kpi,
      );
      break;
    case "show_nav_multigantt":
      target.show_nav_multigantt = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_multigantt,
      );
      break;
    case "show_nav_releases":
      target.show_nav_releases = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_releases,
      );
      break;
    case "show_nav_calendar":
      target.show_nav_calendar = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_calendar,
      );
      break;
    case "show_nav_chat":
      target.show_nav_chat = parseBooleanValue(
        value,
        DEFAULT_APP_CONFIG.show_nav_chat,
      );
      break;
  }
}

export async function fetchAppConfig(): Promise<AppConfig> {
  const { data, error } = await supabase
    .from("app_config")
    .select("key, value");

  if (error || !data) {
    console.error("Error fetching app_config:", error?.message);
    return { ...DEFAULT_APP_CONFIG };
  }

  const config: AppConfig = { ...DEFAULT_APP_CONFIG };
  for (const row of data) {
    if (row.key) {
      applyConfigRow(config, row.key, row.value);
    }
  }
  return config;
}

export function subscribeToAppConfig(
  onUpdate: (updated: Partial<AppConfig>) => void,
) {
  return supabase
    .channel("app-config-changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "app_config" },
      (payload) => {
        const record = (payload.new || payload.old) as {
          key?: string;
          value?: unknown;
        };
        if (!record?.key) return;

        const patch: Partial<AppConfig> = {};
        if (payload.eventType === "DELETE") {
          applyConfigRow(
            patch,
            record.key,
            DEFAULT_APP_CONFIG[record.key as keyof AppConfig],
          );
        } else {
          applyConfigRow(patch, record.key, record.value);
        }

        if (Object.keys(patch).length > 0) {
          onUpdate(patch);
        }
      },
    )
    .subscribe();
}

export async function updateKpiPointRate(newRate: number): Promise<void> {
  const { error } = await supabase
    .from("app_config")
    .upsert({ key: "kpi_point_rate", value: String(newRate) }, { onConflict: "key" });

  if (error) {
    throw error;
  }
}