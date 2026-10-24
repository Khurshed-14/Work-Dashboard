import React, { createContext, useContext, useState, useEffect } from "react";
import { Ticket } from "@/types/types";
import { supabase } from "@/api/supabaseClient";
import { 
  fetchTickets, 
  subscribeToTickets, 
  upsertTicket, 
  upsertTicketsBatch, 
  deleteTicket as deleteTicketDb, 
  clearAllTickets 
} from "@/features/tickets/services/ticketService";

interface TicketContextType {
  tickets: Ticket[];
  isLoading: boolean;
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  handleUpdateTicket: (updated: Ticket) => Promise<void>;
  handleSaveTicket: (t: Ticket) => Promise<void>;
  handleDeleteTicket: (id: string) => Promise<void>;
  handleClearAllTickets: () => Promise<void>;
  handleUpsertTicketsBatch: (data: Ticket[]) => Promise<void>;
}

const TicketContext = createContext<TicketContextType | undefined>(undefined);

export const TicketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initTickets = async () => {
      try {
        const data = await fetchTickets();
        setTickets(data);
      } catch (err: any) {
        alert(`Error loading tickets: ${err.message}`);
      } finally {
        setIsLoading(false);
      }
    };

    initTickets();

    const channel = subscribeToTickets(
      (newTicket) => {
        setTickets((prev) => (prev.some((t) => t.id === newTicket.id) ? prev : [newTicket, ...prev]));
      },
      (updatedTicket) => {
        setTickets((prev) => prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t)));
      },
      (deletedId) => {
        setTickets((prev) => prev.filter((t) => t.id !== deletedId));
      }
    );

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleUpdateTicket = async (updated: Ticket) => {
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    try {
      await upsertTicket(updated);
    } catch (err: any) {
      alert(`Failed to update ticket: ${err.message}`);
    }
  };

  const handleSaveTicket = async (t: Ticket) => {
    setTickets((prev) => {
      const exists = prev.find((x) => x.id === t.id);
      return exists ? prev.map((x) => (x.id === t.id ? t : x)) : [...prev, t];
    });
    try {
      await upsertTicket(t);
    } catch (err: any) {
      alert(`Failed to save ticket: ${err.message}`);
    }
  };

  const handleDeleteTicket = async (id: string) => {
    setTickets((prev) => prev.filter((t) => t.id !== id));
    try {
      await deleteTicketDb(id);
    } catch (err: any) {
      alert(`Failed to delete ticket: ${err.message}`);
    }
  };

  const handleClearAllTickets = async () => {
    setTickets([]);
    try {
      await clearAllTickets();
    } catch (err: any) {
      alert(`Failed to clear tickets: ${err.message}`);
    }
  };

  const handleUpsertTicketsBatch = async (data: Ticket[]) => {
    try {
      await upsertTicketsBatch(data);
    } catch (err: any) {
      alert(`Failed to batch update tickets: ${err.message}`);
    }
  };

  return (
    <TicketContext.Provider value={{ 
      tickets, 
      isLoading, 
      setTickets, 
      handleUpdateTicket, 
      handleSaveTicket, 
      handleDeleteTicket, 
      handleClearAllTickets, 
      handleUpsertTicketsBatch 
    }}>
      {children}
    </TicketContext.Provider>
  );
};

export const useTickets = () => {
  const context = useContext(TicketContext);
  if (!context) throw new Error("useTickets must be used within a TicketProvider");
  return context;
};
