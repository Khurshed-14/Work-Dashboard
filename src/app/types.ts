import type { Ticket } from "@/shared/types";

export type PromptStageType = "ksl" | "staging" | "qastart" | "qa" | "uat" | "golive";

export interface DuePromptState {
  key: string;
  ticket: Ticket;
  type: PromptStageType;
  titleText: string;
  confirmText: string;
  stageName: string;
  nextStageName: string;
  dueDate: string;
}

export interface JiraSyncResult {
  added: number;
  updated: number;
  addedKeys: string[];
}
