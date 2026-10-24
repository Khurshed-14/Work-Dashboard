import React from "react";
import { TicketProvider } from "@/features/tickets/hooks/useTickets";

export default function RootProvider({ children }: { children: React.ReactNode }) {
  return (
    <TicketProvider>
      {children}
    </TicketProvider>
  );
}
