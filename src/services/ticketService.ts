import { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/services/supabaseClient";
import { Ticket, ResponsibleParty, KpiQuarter } from "@/shared/types";

export interface TicketRow {
  id: string;
  ticket_id: string;
  title: string;
  concept_note_from_business_date: string; // <-- Renamed from concept_note_creation_date
  created_timestamp: number;
  concept_note_to_ksl_date: string;
  concept_note_same_as_created: boolean;
  brd_creation_date: string;
  brd_approval_date: string;
  commercial_approval_log: any;
  ksl_release_date: string;
  staging_date: string;
  qa_start_date: string;
  qa_date: string;
  uat_date: string;
  go_live_date: string;
  current_stage: string;
  stage_override: boolean;
  notes: string;
  is_roadmap_activity: boolean;
  responsible_party?: string;
  responsible_party_override?: boolean;
  functional_owner?: string;
  kpi_year?: number | null;
  kpi_quarter?: string | null;
  kpi_points?: number;
}

export function toRow(t: Ticket): TicketRow {
  return {
    id: t.id,
    ticket_id: t.ticketId,
    title: t.title,
    concept_note_from_business_date: t.createdAt || "", // <-- Renamed
    created_timestamp: t.createdTimestamp,
    concept_note_to_ksl_date: t.conceptNoteDate || "",
    concept_note_same_as_created: Boolean(t.conceptNoteSameAsCreated),
    brd_creation_date: t.brdCreationDate || "",
    brd_approval_date: t.brdApprovalDate || "",
    commercial_approval_log: t.commercialApprovalLog || [],
    ksl_release_date: t.kslReleaseDate || "",
    staging_date: t.stagingDate || "",
    qa_start_date: t.qaStartDate || "",
    qa_date: t.qaDate || "",
    uat_date: t.uatDate || "",
    go_live_date: t.goLiveDate || "",
    current_stage: t.currentStage,
    stage_override: Boolean(t.stageOverride),
    notes: t.notes || "",
    is_roadmap_activity: Boolean(t.isRoadmapActivity),
    responsible_party: t.responsibleParty || "Unassigned",
    responsible_party_override: Boolean(t.responsiblePartyOverride),
    functional_owner: t.functionalOwner || "",
    kpi_year: t.kpiYear ?? null,
    kpi_quarter: t.kpiQuarter ?? null,
    kpi_points: t.kpiPoints ?? 0,
  };
}

export function fromRow(row: TicketRow): Ticket {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    title: row.title,
    createdAt: row.concept_note_from_business_date || "", // <-- Renamed
    createdTimestamp: Number(row.created_timestamp),
    conceptNoteDate: row.concept_note_to_ksl_date || "",
    conceptNoteSameAsCreated: Boolean(row.concept_note_same_as_created),
    brdCreationDate: row.brd_creation_date || "",
    brdApprovalDate: row.brd_approval_date || "",
    commercialApprovalLog: Array.isArray(row.commercial_approval_log)
      ? row.commercial_approval_log
      : [],
    kslReleaseDate: row.ksl_release_date || "",
    stagingDate: row.staging_date || "",
    qaStartDate: row.qa_start_date || "",
    qaDate: row.qa_date || "",
    uatDate: row.uat_date || "",
    goLiveDate: row.go_live_date || "",
    currentStage: row.current_stage as Ticket["currentStage"],
    stageOverride: Boolean(row.stage_override),
    notes: row.notes || "",
    isRoadmapActivity: Boolean(row.is_roadmap_activity),
    responsibleParty: (row.responsible_party as ResponsibleParty) || "Unassigned",
    responsiblePartyOverride: Boolean(row.responsible_party_override),
    functionalOwner: row.functional_owner || "",
    kpiYear:
      row.kpi_year !== null && row.kpi_year !== undefined
        ? Number(row.kpi_year)
        : null,
    kpiQuarter: (row.kpi_quarter as KpiQuarter) ?? null,
    kpiPoints:
      row.kpi_points !== null && row.kpi_points !== undefined
        ? Number(row.kpi_points)
        : 0,
  };
}

export async function fetchTickets(): Promise<Ticket[]> {
  const { data, error } = await supabase
    .from("tickets")
    .select("*")
    .order("created_timestamp", { ascending: false });

  if (error) {
    console.error("Failed to fetch tickets from Supabase:", error.message);
    throw error;
  }
  return (data as TicketRow[]).map(fromRow);
}

export async function upsertTicket(ticket: Ticket): Promise<void> {
  const { error } = await supabase.from("tickets").upsert(toRow(ticket));
  if (error) {
    console.error("Failed to upsert ticket into Supabase:", error.message);
    throw error;
  }
}

export async function upsertTicketsBatch(tickets: Ticket[]): Promise<void> {
  const rows = tickets.map(toRow);
  const { error } = await supabase.from("tickets").upsert(rows);
  if (error) {
    console.error("Failed to batch upsert tickets into Supabase:", error.message);
    throw error;
  }
}

export async function deleteTicket(id: string): Promise<void> {
  const { error } = await supabase.from("tickets").delete().eq("id", id);
  if (error) {
    console.error("Failed to delete ticket from Supabase:", error.message);
    throw error;
  }
}

export async function clearAllTickets(): Promise<void> {
  const { error } = await supabase.from("tickets").delete().neq("id", "");
  if (error) {
    console.error("Failed to clear tickets from Supabase:", error.message);
    throw error;
  }
}

export function subscribeToTickets(
  onInsert: (ticket: Ticket) => void,
  onUpdate: (ticket: Ticket) => void,
  onDelete: (id: string) => void
): RealtimeChannel {
  const channel = supabase
    .channel("tickets-realtime-channel")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "tickets" },
      (payload) => {
        onInsert(fromRow(payload.new as TicketRow));
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "tickets" },
      (payload) => {
        onUpdate(fromRow(payload.new as TicketRow));
      }
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "tickets" },
      (payload) => {
        const deletedId = (payload.old as { id: string }).id;
        if (deletedId) onDelete(deletedId);
      }
    )
    .subscribe();

  return channel;
}