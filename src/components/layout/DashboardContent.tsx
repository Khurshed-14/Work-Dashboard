import type { Dispatch, SetStateAction } from "react";
import type { AppConfig } from "@/services/configService";
import type { Ticket } from "@/shared/types";
import type { Tab } from "@/app/navigation";
import BoardView from "@/views/BoardView";
import CardView from "@/views/CardView";
import CalendarView from "@/views/CalendarView";
import ListView from "@/views/ListView";
import RoadmapView from "@/views/RoadmapView";
import ReleaseDatesView from "@/views/ReleaseDatesView";
import ChatbotView from "@/views/ChatbotView";
import MultiGanttView from "@/views/MultiGanttView";
import KpiView from "@/views/KpiView";
import MasterDashboardView from "@/views/MasterDashboardView";

interface DashboardContentProps {
  isLoading: boolean;
  displayedTickets: Ticket[];
  tickets: Ticket[];
  tab: Tab;
  isViewer: boolean;
  appConfig: AppConfig;
  setEditingTicket: Dispatch<SetStateAction<Ticket | null | undefined>>;
  setGanttTicket: Dispatch<SetStateAction<Ticket | null>>;
  setShowClearConfirm: Dispatch<SetStateAction<boolean>>;
  setShowClearRoadmapConfirm: Dispatch<SetStateAction<boolean>>;
  handleUpdateTicket: (ticket: Ticket) => void;
  handleBatchDelete: (ids: string[]) => void;
  handleExportMonth: (tickets: Ticket[]) => void;
  handleUpdateKpiRate: (rate: number) => void;
}

export default function DashboardContent({
  isLoading,
  displayedTickets,
  tickets,
  tab,
  isViewer,
  appConfig,
  setEditingTicket,
  setGanttTicket,
  setShowClearConfirm,
  setShowClearRoadmapConfirm,
  handleUpdateTicket,
  handleBatchDelete,
  handleExportMonth,
  handleUpdateKpiRate,
}: DashboardContentProps) {
  return (
    <>
      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-500 dark:text-zinc-400">
          <svg
            className="animate-spin w-6 h-6 mb-3 text-orange-600"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
              className="opacity-25"
            />
            <path
              d="M4 12a8 8 0 018-8"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              className="opacity-75"
            />
          </svg>
          <span className="text-xs font-medium tracking-wide">
            Syncing with Supabase…
          </span>
        </div>
      ) : displayedTickets.length === 0 &&
        tickets.length === 0 &&
        tab !== "calendar" &&
        tab !== "records" &&
        tab !== "roadmap" &&
        tab !== "kpi" &&
        tab !== "releases" &&
        tab !== "multigantt" &&
        tab !== "chat" ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4 sm:px-6">
          <div className="w-14 h-14 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/8 shadow-xs flex items-center justify-center mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect
                x="3"
                y="3"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <rect
                x="13"
                y="3"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <rect
                x="3"
                y="13"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              <rect
                x="13"
                y="13"
                width="8"
                height="8"
                rx="1.5"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-slate-800 dark:text-zinc-300 mb-1">
            No NGN tickets yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-600 mb-5 max-w-xs">
            {isViewer
              ? "There are currently no tickets available to display."
              : "Add your first ticket to start tracking its lifecycle from concept note through go-live."}
          </p>
          {!isViewer && (
            <button
              onClick={() => setEditingTicket(null)}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-sm font-semibold text-white transition-colors shadow-lg shadow-orange-600/30 cursor-pointer"
            >
              + New Ticket
            </button>
          )}
        </div>
      ) : tab === "chat" ? (
        <ChatbotView
          tickets={tickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
        />
      ) : tab === "multigantt" ? (
        <MultiGanttView
          tickets={tickets}
          onOpenTicket={(t) => setEditingTicket(t)}
          onOpenSoloGantt={(t) => setGanttTicket(t)}
        />
      ) : tab === "master" ? (
        <MasterDashboardView
          tickets={tickets}
          pointRate={appConfig.kpi_point_rate}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "home" ? (
        <CardView
          tickets={displayedTickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onDeleteAll={() => setShowClearConfirm(true)}
          onDeleteSelected={handleBatchDelete}
          onExportMonth={handleExportMonth}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "board" ? (
        <BoardView
          tickets={displayedTickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
        />
      ) : tab === "records" ? (
        <ListView
          tickets={displayedTickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onDeleteAll={() => setShowClearConfirm(true)}
          onDeleteSelected={handleBatchDelete}
          onExportMonth={handleExportMonth}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "roadmap" ? (
        <RoadmapView
          tickets={tickets}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onClearRoadmapAll={() => setShowClearRoadmapConfirm(true)}
          onDeleteSelected={handleBatchDelete}
          onExportSelected={handleExportMonth}
        />
      ) : tab === "kpi" ? (
        <KpiView
          tickets={tickets}
          pointRate={appConfig.kpi_point_rate}
          readOnly={isViewer}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
          onUpdateTicket={handleUpdateTicket}
          onUpdatePointRate={handleUpdateKpiRate}
        />
      ) : tab === "releases" ? (
        <ReleaseDatesView
          tickets={tickets}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
        />
      ) : (
        <CalendarView
          tickets={displayedTickets}
          onOpen={(t) => setEditingTicket(t)}
          onOpenGantt={(t) => setGanttTicket(t)}
        />
      )}
    </>
  );
}
