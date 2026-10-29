import { supabase } from "./supabaseClient";

export interface AppConfig {
  enable_jira_fetch: boolean;
  show_jira_history: boolean;
}

export async function fetchAppConfig(): Promise<AppConfig> {
  const { data, error } = await supabase
    .from("app_config")
    .select("key, value");

  if (error) {
    console.error("Failed to load app_config:", error.message);
    return { enable_jira_fetch: false, show_jira_history: false };
  }

  const config: AppConfig = {
    enable_jira_fetch: false,
    show_jira_history: false,
  };

  data?.forEach((row: { key: string; value: boolean }) => {
    if (row.key === "enable_jira_fetch") config.enable_jira_fetch = Boolean(row.value);
    if (row.key === "show_jira_history") config.show_jira_history = Boolean(row.value);
  });

  return config;
}

export function subscribeToAppConfig(onChange: (updatedConfig: Partial<AppConfig>) => void) {
  return supabase
    .channel("app_config_changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "app_config" },
      (payload: any) => {
        if (payload.new && payload.new.key) {
          onChange({ [payload.new.key]: Boolean(payload.new.value) });
        }
      }
    )
    .subscribe();
}