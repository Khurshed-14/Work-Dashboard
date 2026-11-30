import type { Dispatch, SetStateAction } from "react";
import type { AppConfig } from "@/services/configService";
import { supabase } from "@/services/supabaseClient";
import {
  clearAllTickets,
  deleteTicket as deleteTicketDb,
  upsertTicket,
  upsertTicketsBatch,
} from "@/services/ticketService";
import { fetchRecentJiraTickets, normalizeJiraKey } from "@/services/jiraService";
import { updateKpiPointRate } from "@/services/configService";
import type { JiraSyncResult } from "@/app/types";
import type { ResponsibleParty, Ticket } from "@/shared/types";
import { deriveResponsibleParty, deriveStage } from "@/shared/utils";

interface UseTicketActionsOptions {
  isViewer: boolean;
  tickets: Ticket[];
  setTickets: Dispatch<SetStateAction<Ticket[]>>;
  appConfig: AppConfig;
  setAppConfig: Dispatch<SetStateAction<AppConfig>>;
  setEditingTicket: Dispatch<SetStateAction<Ticket | null | undefined>>;
  setShowClearConfirm: Dispatch<SetStateAction<boolean>>;
  setShowClearRoadmapConfirm: Dispatch<SetStateAction<boolean>>;
  isSyncingJira: boolean;
  setIsSyncingJira: Dispatch<SetStateAction<boolean>>;
  setJiraSyncResult: Dispatch<SetStateAction<JiraSyncResult | null>>;
}

export default function useTicketActions({
  isViewer,
  tickets,
  setTickets,
  appConfig,
  setAppConfig,
  setEditingTicket,
  setShowClearConfirm,
  setShowClearRoadmapConfirm,
  isSyncingJira,
  setIsSyncingJira,
  setJiraSyncResult,
}: UseTicketActionsOptions) {
  async function handleUpdateKpiRate(newRate: number) {
    if (isViewer) return;
    const prevRate = appConfig.kpi_point_rate;
    setAppConfig((prev) => ({ ...prev, kpi_point_rate: newRate }));
    try {
      await updateKpiPointRate(newRate);
    } catch (err: any) {
      setAppConfig((prev) => ({ ...prev, kpi_point_rate: prevRate }));
      alert(`Failed to update KPI rate in Supabase: ${err.message}`);
    }
  }

  async function handleSave(t: Ticket) {
    if (isViewer) return;
    setTickets((prev) => {
      const exists = prev.find((x) => x.id === t.id);
      if (exists) return prev.map((x) => (x.id === t.id ? t : x));
      return [...prev, t];
    });
    setEditingTicket(undefined);
    try {
      await upsertTicket(t);
    } catch (err: any) {
      alert(`Failed to save ticket to Supabase: ${err.message}`);
    }
  }

  async function handleUpdateTicket(updated: Ticket) {
    if (isViewer) return;
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    try {
      await upsertTicket(updated);
    } catch (err: any) {
      alert(`Failed to update ticket in Supabase: ${err.message}`);
    }
  }

  async function handleDelete(id: string) {
    if (isViewer) return;
    setTickets((prev) => prev.filter((t) => t.id !== id));
    setEditingTicket(undefined);
    try {
      await deleteTicketDb(id);
    } catch (err: any) {
      alert(`Failed to delete ticket from Supabase: ${err.message}`);
    }
  }

  async function handleBatchDelete(ids: string[]) {
    if (isViewer || ids.length === 0) return;
    const idSet = new Set(ids);
    setTickets((prev) => prev.filter((t) => !idSet.has(t.id)));

    try {
      await Promise.all(ids.map((id) => deleteTicketDb(id)));
    } catch (err: any) {
      alert(`Failed to delete tickets from database: ${err.message}`);
    }
  }

  async function handleClearAll() {
    if (isViewer) return;
    setTickets([]);
    setShowClearConfirm(false);
    try {
      await clearAllTickets();
    } catch (err: any) {
      alert(`Failed to clear tickets in Supabase: ${err.message}`);
    }
  }

  async function handleConfirmClearRoadmap() {
    if (isViewer) return;
    const roadmapTickets = tickets.filter((t) => Boolean(t.isRoadmapActivity));
    setShowClearRoadmapConfirm(false);
    if (roadmapTickets.length === 0) return;

    const updatedTickets = tickets.map((t) =>
      t.isRoadmapActivity ? { ...t, isRoadmapActivity: false } : t,
    );

    setTickets(updatedTickets);

    try {
      const toUpdate = roadmapTickets.map((t) => ({
        ...t,
        isRoadmapActivity: false,
      }));
      await upsertTicketsBatch(toUpdate);
    } catch (err: any) {
      alert(`Failed to clear roadmap tickets in Supabase: ${err.message}`);
    }
  }

  async function handleSyncRecentJira() {
    if (isViewer || isSyncingJira) return;
    setIsSyncingJira(true);

    try {
      const jiraIssues = await fetchRecentJiraTickets(20);
      if (!jiraIssues.length) {
        alert("No Jira issues returned.");
        setIsSyncingJira(false);
        return;
      }

      const existingNormalizedMap = new Map<string, Ticket>();
      tickets.forEach((t) => {
        existingNormalizedMap.set(normalizeJiraKey(t.ticketId), t);
      });

      let addedCount = 0;
      let updatedCount = 0;
      const addedKeys: string[] = [];
      const toUpsert: Ticket[] = [];

      jiraIssues.forEach((issue) => {
        const canonicalKey = normalizeJiraKey(issue.ticketId);
        const existing = existingNormalizedMap.get(canonicalKey);

        if (existing) {
          let changed = false;
          const updated: Ticket = { ...existing };

          if (
            (!existing.conceptNoteDate || existing.conceptNoteDate === "N/A") &&
            issue.createdDate
          ) {
            updated.conceptNoteDate = issue.createdDate;
            changed = true;
          }

          if (changed) {
            if (!updated.stageOverride) {
              updated.currentStage = deriveStage(updated);
            }
            if (!updated.responsiblePartyOverride) {
              updated.responsibleParty =
                (deriveResponsibleParty(
                  updated.currentStage,
                  updated,
                ) as ResponsibleParty) || "Unassigned";
            }
            toUpsert.push(updated);
            existingNormalizedMap.set(canonicalKey, updated);
            updatedCount++;
          }
        } else {
          const initStage = deriveStage({
            conceptNoteDate: issue.createdDate,
            brdCreationDate: "",
            brdApprovalDate: "",
            commercialApprovalLog: [],
            kslReleaseDate: "",
            stagingDate: "",
            qaStartDate: "",
            qaDate: "",
            uatDate: "",
            goLiveDate: "",
          } as any);

          const initParty =
            (deriveResponsibleParty(initStage, {
              conceptNoteDate: issue.createdDate,
            }) as ResponsibleParty) || "Unassigned";

          const newTicket: Ticket = {
            id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            ticketId: canonicalKey,
            title: issue.title,
            createdAt: "",
            conceptNoteDate: issue.createdDate,
            conceptNoteSameAsCreated: false,
            brdCreationDate: "",
            brdApprovalDate: "",
            commercialApprovalLog: [],
            kslReleaseDate: "",
            stagingDate: "",
            qaStartDate: "",
            qaDate: "",
            uatDate: "",
            goLiveDate: "",
            createdTimestamp: Date.now(),
            currentStage: initStage,
            stageOverride: false,
            responsibleParty: initParty,
            responsiblePartyOverride: false,
            isRoadmapActivity: false,
            notes: "",
          };

          toUpsert.push(newTicket);
          existingNormalizedMap.set(canonicalKey, newTicket);
          addedKeys.push(canonicalKey);
          addedCount++;
        }
      });

      if (toUpsert.length > 0) {
        await upsertTicketsBatch(toUpsert);

        setJiraSyncResult({
          added: addedCount,
          updated: updatedCount,
          addedKeys,
        });
      } else {
        setJiraSyncResult({
          added: 0,
          updated: 0,
          addedKeys: [],
        });
      }
    } catch (err: any) {
      alert(`Jira Sync Failed: ${err.message}`);
    } finally {
      setIsSyncingJira(false);
    }
  }

  return {
    handleUpdateKpiRate,
    handleSave,
    handleUpdateTicket,
    handleDelete,
    handleBatchDelete,
    handleClearAll,
    handleConfirmClearRoadmap,
    handleSyncRecentJira,
  };
}
