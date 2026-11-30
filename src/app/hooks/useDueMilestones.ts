import { useMemo, useState } from "react";
import type { DuePromptState, PromptStageType } from "@/app/types";
import type { Ticket, ResponsibleParty } from "@/shared/types";
import { deriveResponsibleParty, deriveStage, getTodayString } from "@/shared/utils";

interface UseDueMilestonesOptions {
  tickets: Ticket[];
  loggedIn: boolean;
  isLoading: boolean;
  isViewer: boolean;
  handleUpdateTicket: (ticket: Ticket) => void;
}

export default function useDueMilestones({
  tickets,
  loggedIn,
  isLoading,
  isViewer,
  handleUpdateTicket,
}: UseDueMilestonesOptions) {
  const [showNotificationPopover, setShowNotificationPopover] = useState(false);
  const [promptDismissedKeys, setPromptDismissedKeys] = useState<string[]>([]);
  const [reschedulingKey, setReschedulingKey] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");

  const duePrompts = useMemo<DuePromptState[]>(() => {
    if (!loggedIn || isLoading || isViewer) return [];
    const today = getTodayString();

    const stageDefinitions: {
      type: PromptStageType;
      match: (t: Ticket) => boolean;
      titleText: string;
      confirmText: string;
      stageName: string;
      nextStageName: string;
      getDate: (t: Ticket) => string;
    }[] = [
      {
        type: "ksl",
        match: (t) =>
          t.currentStage === "Release from KSL" &&
          Boolean(t.kslReleaseDate && t.kslReleaseDate <= today),
        titleText: "Was Release provided by KSL?",
        confirmText: "Yes, Release Received",
        stageName: "Release from KSL",
        nextStageName: "Staging",
        getDate: (t) => t.kslReleaseDate || "",
      },
      {
        type: "staging",
        match: (t) =>
          t.currentStage === "Staging" &&
          Boolean(t.stagingDate && t.stagingDate <= today && !t.qaStartDate),
        titleText: "Was Staging deployment completed?",
        confirmText: "Yes, Deployed to Staging",
        stageName: "Staging Deployment",
        nextStageName: "QA Start",
        getDate: (t) => t.stagingDate || "",
      },
      {
        type: "qastart",
        match: (t) =>
          t.currentStage === "Staging" &&
          Boolean(t.qaStartDate && t.qaStartDate <= today),
        titleText: "Did QA Testing start?",
        confirmText: "Yes, QA Started",
        stageName: "QA Start",
        nextStageName: "QA Start",
        getDate: (t) => t.qaStartDate || "",
      },
      {
        type: "qa",
        match: (t) =>
          (t.currentStage === "QA Start" ||
            t.currentStage === "QA Completion") &&
          Boolean(t.qaDate && t.qaDate <= today && !t.uatDate),
        titleText: "Was QA completed?",
        confirmText: "Yes, QA Finished",
        stageName: "QA Completion",
        nextStageName: "UAT",
        getDate: (t) => t.qaDate || "",
      },
      {
        type: "uat",
        match: (t) =>
          t.currentStage === "UAT" && Boolean(t.uatDate && t.uatDate <= today),
        titleText: "Was UAT Approved?",
        confirmText: "Yes, UAT Approved",
        stageName: "UAT Approval",
        nextStageName: "Projected to Go Live",
        getDate: (t) => t.uatDate || "",
      },
      {
        type: "golive",
        match: (t) =>
          t.currentStage === "Projected to Go Live" &&
          Boolean(t.goLiveDate && t.goLiveDate <= today),
        titleText: "Did this ticket go live?",
        confirmText: "Yes, Ticket Went Live",
        stageName: "Go-Live",
        nextStageName: "Live",
        getDate: (t) => t.goLiveDate || "",
      },
    ];

    const results: DuePromptState[] = [];

    tickets.forEach((t) => {
      for (const def of stageDefinitions) {
        const key = `${t.id}_${def.type}`;
        if (def.match(t) && !promptDismissedKeys.includes(key)) {
          results.push({
            key,
            ticket: t,
            type: def.type,
            titleText: def.titleText,
            confirmText: def.confirmText,
            stageName: def.stageName,
            nextStageName: def.nextStageName,
            dueDate: def.getDate(t),
          });
          break;
        }
      }
    });

    return results;
  }, [tickets, loggedIn, isLoading, isViewer, promptDismissedKeys]);

  function handleConfirmPromptSuccess(prompt: DuePromptState) {
    if (isViewer) return;
    const today = getTodayString();

    const updated: Ticket = {
      ...prompt.ticket,
      stageOverride: false,
    };

    switch (prompt.type) {
      case "ksl":
        if (!updated.stagingDate) updated.stagingDate = today;
        break;

      case "staging":
        if (!updated.stagingDate) updated.stagingDate = today;
        break;

      case "qastart":
        if (!updated.qaStartDate) updated.qaStartDate = today;
        break;

      case "qa":
        if (!updated.qaDate) updated.qaDate = today;
        break;

      case "uat":
        if (!updated.uatDate) updated.uatDate = today;
        break;

      case "golive":
        if (!updated.goLiveDate) updated.goLiveDate = today;
        break;
    }

    updated.currentStage = deriveStage(updated);
    if (!updated.responsiblePartyOverride) {
      const derived = deriveResponsibleParty(updated.currentStage, updated);
      updated.responsibleParty = (derived as ResponsibleParty) || "Unassigned";
    }

    handleUpdateTicket(updated);
    setReschedulingKey(null);
  }

  function handleSaveReschedule(prompt: DuePromptState) {
    if (isViewer || !rescheduleDate) return;
    const updated: Ticket = {
      ...prompt.ticket,
      stageOverride: false,
    };

    switch (prompt.type) {
      case "ksl":
        updated.kslReleaseDate = rescheduleDate;
        break;
      case "staging":
        updated.stagingDate = rescheduleDate;
        break;
      case "qastart":
        updated.qaStartDate = rescheduleDate;
        break;
      case "qa":
        updated.qaDate = rescheduleDate;
        break;
      case "uat":
        updated.uatDate = rescheduleDate;
        break;
      case "golive":
        updated.goLiveDate = rescheduleDate;
        break;
    }

    updated.currentStage = deriveStage(updated);
    if (!updated.responsiblePartyOverride) {
      const derived = deriveResponsibleParty(updated.currentStage, updated);
      updated.responsibleParty = (derived as ResponsibleParty) || "Unassigned";
    }

    handleUpdateTicket(updated);
    setReschedulingKey(null);
    setRescheduleDate("");
  }

  function handleDismissPrompt(dismissKey: string) {
    setPromptDismissedKeys((prev) => [...prev, dismissKey]);
    if (reschedulingKey === dismissKey) {
      setReschedulingKey(null);
      setRescheduleDate("");
    }
  }

  return {
    duePrompts,
    showNotificationPopover,
    setShowNotificationPopover,
    reschedulingKey,
    setReschedulingKey,
    rescheduleDate,
    setRescheduleDate,
    handleConfirmPromptSuccess,
    handleSaveReschedule,
    handleDismissPrompt,
  };
}
