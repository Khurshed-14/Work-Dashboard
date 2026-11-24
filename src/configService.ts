import { supabase } from "./supabaseClient";

export interface AppConfig {
  enable_jira_fetch: boolean;
  show_jira_history: boolean;
  kpi_point_rate: number;
  year_points_overrides: Record<number, number>;
  separate_ticket_ids_by_year: Record<number, string[]>;
}

const DEFAULT_CONFIG: AppConfig = {
  enable_jira_fetch: false,
  show_jira_history: false,
  kpi_point_rate: 10000,
  year_points_overrides: {},
  separate_ticket_ids_by_year: {},
};

function parseYearOverrides(raw: unknown): Record<number, number> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const yr = Number(k);
    const pts = Number(v);
    if (!isNaN(yr) && !isNaN(pts)) {
      result[yr] = pts;
    }
  }
  return result;
}

function parseSeparateIds(raw: unknown): Record<number, string[]> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<number, string[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const yr = Number(k);
    if (!isNaN(yr) && Array.isArray(v)) {
      result[yr] = v.map(String);
    }
  }
  return result;
}

export async function fetchAppConfig(): Promise<AppConfig> {
  // 1. Fetch existing app_config rows (supports both key/value and column schemas)
  const { data: configRows } = await supabase.from("app_config").select("*");

  let enableJiraFetch = false;
  let showJiraHistory = false;

  if (Array.isArray(configRows) && configRows.length > 0) {
    const first = configRows[0] as Record<string, any>;
    if ("key" in first && "value" in first) {
      for (const row of configRows) {
        if (row.key === "enable_jira_fetch") {
          enableJiraFetch = row.value === true || row.value === "true";
        }
        if (row.key === "show_jira_history") {
          showJiraHistory = row.value === true || row.value === "true";
        }
      }
    } else {
      enableJiraFetch = Boolean(first.enable_jira_fetch);
      showJiraHistory = Boolean(first.show_jira_history);
    }
  }

  // 2. Fetch KPI settings from kpi_settings (id = 1)
  const { data: kpiRow, error: kpiError } = await supabase
    .from("kpi_settings")
    .select("point_rate, year_points_overrides, separate_ticket_ids_by_year")
    .eq("id", 1)
    .maybeSingle();

  if (kpiError) {
    console.error("Failed to fetch kpi_settings from Supabase:", kpiError.message);
  }

  return {
    enable_jira_fetch: enableJiraFetch,
    show_jira_history: showJiraHistory,
    kpi_point_rate:
      kpiRow?.point_rate !== null && kpiRow?.point_rate !== undefined
        ? Number(kpiRow.point_rate)
        : DEFAULT_CONFIG.kpi_point_rate,
    year_points_overrides: parseYearOverrides(kpiRow?.year_points_overrides),
    separate_ticket_ids_by_year: parseSeparateIds(
      kpiRow?.separate_ticket_ids_by_year,
    ),
  };
}

export async function updateKpiPointRate(newRate: number): Promise<void> {
  const { error } = await supabase
    .from("kpi_settings")
    .update({ point_rate: newRate })
    .eq("id", 1);

  if (error) throw error;
}

export async function updateYearPointsOverrides(
  overrides: Record<number, number>,
): Promise<void> {
  const { error } = await supabase
    .from("kpi_settings")
    .update({ year_points_overrides: overrides })
    .eq("id", 1);

  if (error) throw error;
}

export async function updateSeparateTicketIdsByYear(
  mapping: Record<number, string[]>,
): Promise<void> {
  const { error } = await supabase
    .from("kpi_settings")
    .update({ separate_ticket_ids_by_year: mapping })
    .eq("id", 1);

  if (error) throw error;
}

export function subscribeToAppConfig(
  onUpdate: (updated: Partial<AppConfig>) => void,
) {
  return supabase
    .channel("kpi_and_app_config_changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "kpi_settings" },
      (payload) => {
        const row = payload.new as Record<string, any>;
        if (!row) return;
        const partial: Partial<AppConfig> = {};
        if (row.point_rate !== undefined && row.point_rate !== null) {
          partial.kpi_point_rate = Number(row.point_rate);
        }
        if (row.year_points_overrides !== undefined) {
          partial.year_points_overrides = parseYearOverrides(
            row.year_points_overrides,
          );
        }
        if (row.separate_ticket_ids_by_year !== undefined) {
          partial.separate_ticket_ids_by_year = parseSeparateIds(
            row.separate_ticket_ids_by_year,
          );
        }
        onUpdate(partial);
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "app_config" },
      (payload) => {
        const row = payload.new as Record<string, any>;
        if (!row) return;
        if ("key" in row && "value" in row) {
          if (row.key === "enable_jira_fetch") {
            onUpdate({
              enable_jira_fetch: row.value === true || row.value === "true",
            });
          } else if (row.key === "show_jira_history") {
            onUpdate({
              show_jira_history: row.value === true || row.value === "true",
            });
          }
        }
      },
    )
    .subscribe();
}