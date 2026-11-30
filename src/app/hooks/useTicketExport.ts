import { useMemo, useState } from "react";
import type { Ticket } from "@/shared/types";
import {
  downloadTicketExport,
  EXPORT_AVAILABLE_COLUMNS,
} from "@/services/ticketSpreadsheetService";

type ExportScope = "all" | "roadmap" | "selected";

export default function useTicketExport(tickets: Ticket[]) {
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportScope, setExportScope] = useState<ExportScope>("all");
  const [exportSelectedTicketIds, setExportSelectedTicketIds] = useState<
    string[]
  >([]);
  const [exportSelectedFieldKeys, setExportSelectedFieldKeys] = useState<
    string[]
  >(() => EXPORT_AVAILABLE_COLUMNS.map((column) => column.key));
  const [exportTicketSearch, setExportTicketSearch] = useState("");

  const exportFilteredTickets = useMemo(() => {
    const query = exportTicketSearch.toLowerCase().trim();
    if (!query) return tickets;
    return tickets.filter(
      (ticket) =>
        ticket.ticketId.toLowerCase().includes(query) ||
        ticket.title.toLowerCase().includes(query) ||
        (ticket.functionalOwner &&
          ticket.functionalOwner.toLowerCase().includes(query)),
    );
  }, [tickets, exportTicketSearch]);

  function openExportModal() {
    if (tickets.length === 0) {
      alert("No tickets available to export.");
      return;
    }
    setExportScope("all");
    setExportSelectedTicketIds(tickets.map((ticket) => ticket.id));
    setExportSelectedFieldKeys(EXPORT_AVAILABLE_COLUMNS.map((column) => column.key));
    setExportTicketSearch("");
    setShowExportModal(true);
  }

  function handleExportMonth(monthTickets: Ticket[]) {
    if (!monthTickets.length) return;
    setExportScope("selected");
    setExportSelectedTicketIds(monthTickets.map((ticket) => ticket.id));
    setExportSelectedFieldKeys(EXPORT_AVAILABLE_COLUMNS.map((column) => column.key));
    setExportTicketSearch("");
    setShowExportModal(true);
  }

  function handlePerformExport() {
    if (exportSelectedFieldKeys.length === 0) {
      alert("Please select at least one field to export.");
      return;
    }

    const sourceTickets =
      exportScope === "all"
        ? tickets
        : exportScope === "roadmap"
          ? tickets.filter((ticket) => Boolean(ticket.isRoadmapActivity))
          : tickets.filter((ticket) =>
              exportSelectedTicketIds.includes(ticket.id),
            );

    if (sourceTickets.length === 0) {
      alert("No tickets match your export selection.");
      return;
    }

    downloadTicketExport(sourceTickets, exportSelectedFieldKeys, exportScope);
    setShowExportModal(false);
  }

  return {
    showExportModal,
    setShowExportModal,
    exportScope,
    setExportScope,
    exportSelectedTicketIds,
    setExportSelectedTicketIds,
    exportSelectedFieldKeys,
    setExportSelectedFieldKeys,
    exportTicketSearch,
    setExportTicketSearch,
    exportFilteredTickets,
    openExportModal,
    handleExportMonth,
    handlePerformExport,
  };
}
