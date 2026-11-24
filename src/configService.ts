import { supabase } from "./supabaseClient";

export interface AppConfig {
  enable_jira_fetch: boolean;
  show_jira_history: boolean;
  kpi_point_rate: number;
}

const DEFAULT_CONFIG: AppConfig = {
  enable_jira_fetch: false,
  show_jira_history: false,
  kpi_point_rate: 10000,
};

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

  // 2. Fetch KPI point rate from kpi_settings (id = 1)
  const { data: kpiRow } = await supabase
    .from("kpi_settings")
    .select("point_rate")
    .eq("id", 1)
    .maybeSingle();

  return {
    enable_jira_fetch: enableJiraFetch,
    show_jira_history: showJiraHistory,
    kpi_point_rate:
      kpiRow?.point_rate !== null && kpiRow?.point_rate !== undefined
        ? Number(kpiRow.point_rate)
        : DEFAULT_CONFIG.kpi_point_rate,
  };
}

export async function updateKpiPointRate(newRate: number): Promise<void> {
  const { error } = await supabase
    .from("kpi_settings")
    .upsert({ id: 1, point_rate: newRate }, { onConflict: "id" });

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
        if (row && row.point_rate !== undefined && row.point_rate !== null) {
          onUpdate({ kpi_point_rate: Number(row.point_rate) });
        }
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