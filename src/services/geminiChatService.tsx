import { GoogleGenAI } from "@google/genai";
import { Ticket } from "@/shared/types";

const apiKey = import.meta.env.VITE_GEMINI_API_KEY || "";
const ai = new GoogleGenAI({ apiKey });

export interface ChatbotResponse {
  summary: string;
  matchedTicketIds: string[];
}

const MODELS = ["gemini-3.5-flash"];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function askGeminiAboutTickets(
  userQuery: string,
  tickets: Ticket[]
): Promise<ChatbotResponse> {
  if (!apiKey) {
    throw new Error("VITE_GEMINI_API_KEY is not configured in your environment.");
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  const ticketDataset = tickets.map((t) => {
    const lastComm = t.commercialApprovalLog[t.commercialApprovalLog.length - 1];
    return {
      id: t.id,
      ticketId: t.ticketId,
      title: t.title,
      currentStage: t.currentStage,
      responsibleParty: t.responsibleParty || "Nagad",
      responsiblePartyOverride: Boolean(t.responsiblePartyOverride),
      functionalOwner: t.functionalOwner || "Not Assigned",
conceptNoteFromBusinessDate: t.createdAt, // <-- Updated key
    conceptNoteToKslDate: t.conceptNoteDate,
      brdCreationDate: t.brdCreationDate,
      brdApprovalDate: t.brdApprovalDate,
      hasBrdApproved: Boolean(t.brdApprovalDate && t.brdApprovalDate.trim()),
      commercialStatus: lastComm?.status || "None",
      commercialDate: lastComm?.date || "",
      kslReleaseDate: t.kslReleaseDate || "",
      stagingDate: t.stagingDate,
      qaStartDate: t.qaStartDate || "",
      qaDate: t.qaDate,
      uatDate: t.uatDate,
      goLiveDate: t.goLiveDate,
      isRoadmapActivity: Boolean(t.isRoadmapActivity),
      notes: t.notes || "",
    };
  });

  const systemInstruction = `
You are an intelligent query engine for the NGN Board (SPD Tracker).
Today's date is ${todayStr}.

CRITICAL BUSINESS RULES FOR THE DATASET:
1. CONCEPT NOTE DATES:
   - "conceptNoteCreationDate" (Concept Note Creation Date): when the requirement/concept was initially created.
   - "conceptNoteToKslDate" (Concept Note to KSL Date): when the concept note was dispatched/shared with KonaSL.

2. RESPONSIBLE PARTY:
   - "responsibleParty" indicates who is currently on the hook: "Nagad" or "KonaSL".
   - KonaSL is responsible during BRD drafting and release delivery handovers.
   - Nagad is responsible during BRD approvals, commercials, QA, UAT, and Go-Live.

3. FUNCTIONAL OWNER:
   - "functionalOwner" specifies the department/team that raised or owns the requirement (e.g., 'Nagad Technology Team', 'Nagad Product Team', etc.).

4. BRD RULES:
   - A ticket's BRD is APPROVED if and only if "brdApprovalDate" has a valid date.
   - A ticket's BRD is PENDING if "brdApprovalDate" is null, empty (""), or absent.
   - Any ticket with a populated "brdApprovalDate" is NEVER considered pending.

5. RELEASE VS GO-LIVE RULES:
   - "Release" or "Delivered by KonaSL/KSL" refers STRICTLY to "kslReleaseDate" (KonaSL handover).
   - "Live", "Production", or "Go-Live" refers STRICTLY to "goLiveDate".
   - Do NOT confuse "Release from KSL" with going live.

OUTPUT SPECIFICATION:
Return valid JSON only with this structure:
{
  "summary": "Short 1-2 sentence overview of what matched (e.g. 'Found 4 tickets owned by Nagad Product Team with KonaSL currently responsible.')",
  "matchedTicketIds": ["ticketId_or_id_1", "ticketId_or_id_2"]
}

- "matchedTicketIds" must contain the ticketId or id for all matching tickets.
- If no tickets match the query, return an empty array [] for "matchedTicketIds".
- Do not output text outside this JSON.
`;

  const prompt = `
DATASET:
${JSON.stringify(ticketDataset)}

USER QUERY:
${userQuery}
`;

  let lastError: any = null;

  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            systemInstruction,
            responseMimeType: "application/json",
          },
        });

        const rawText = response.text || "{}";
        const parsed = JSON.parse(rawText);

        return {
          summary: parsed.summary || "",
          matchedTicketIds: Array.isArray(parsed.matchedTicketIds)
            ? parsed.matchedTicketIds
            : [],
        };
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || "");
        if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429")) {
          await delay(1200 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
  }

  throw new Error(
    lastError?.message || "Service temporarily unavailable. Please try again."
  );
}