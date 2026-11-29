import { GoogleGenAI } from "@google/genai";
import { supabase } from "@/services/supabaseClient";
import { fromRow, TicketRow } from "@/services/ticketService";
import { Ticket } from "@/shared/types";

const apiKey = import.meta.env.VITE_GEMINI_API_KEY || "";
const ai = new GoogleGenAI({ apiKey });

export interface AgentQueryResult {
  summary: string;
  tickets: Ticket[];
  generatedQueryExplanation: string;
}

interface FilterCondition {
  column: string;
  operator:
    | "eq"
    | "neq"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "like"
    | "ilike"
    | "is"
    | "not_is";
  value: any;
}

interface GeneratedQueryPlan {
  explanation: string;
  filters: FilterCondition[];
  orFilter?: string; // e.g. "title.ilike.%BRD%,notes.ilike.%BRD%"
  order?: { column: string; ascending: boolean };
  limit?: number;
}

const MODELS = ["gemini-3.5-flash"];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runAgenticTicketQuery(userQuery: string): Promise<AgentQueryResult> {
  if (!apiKey) {
    throw new Error("VITE_GEMINI_API_KEY is missing from environment variables.");
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getFullYear();
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, "0");

  const systemInstruction = `
You are an expert Supabase PostgREST Query Generator Agent for the 'tickets' table.
Today's date is ${todayStr}. Current year: ${currentYear}. Current month: ${currentMonth}.

DATABASE SCHEMA (table 'tickets'):
- id: string (UUID/text primary key)
- ticket_id: string (e.g. 'NGN-1687')
- title: string
- concept_note_from_business_date: string (YYYY-MM-DD or empty) -> Concept Note from Business Date
- concept_note_to_ksl_date: string (YYYY-MM-DD or empty) -> Concept Note to KSL Date
- brd_creation_date: string (YYYY-MM-DD or empty)
- brd_approval_date: string (YYYY-MM-DD or empty)
- ksl_release_date: string (YYYY-MM-DD or empty)
- staging_date: string (YYYY-MM-DD or empty)
- qa_start_date: string (YYYY-MM-DD or empty)
- qa_date: string (YYYY-MM-DD or empty)
- uat_date: string (YYYY-MM-DD or empty)
- go_live_date: string (YYYY-MM-DD or empty)
- current_stage: string ('Concept', 'BRD Drafting', 'BRD Approval', 'Commercial Approval', 'Release from KSL', 'Staging', 'QA Start', 'QA Completion', 'UAT', 'Projected to Go Live', 'Live')
- stage_override: boolean
- is_roadmap_activity: boolean
- responsible_party: string ('Nagad' | 'KonaSL')
- responsible_party_override: boolean
- functional_owner: string (e.g. 'Nagad Technology Team', 'Nagad Product Team', etc.)
- notes: string

CRITICAL BUSINESS & QUERY RULES:
1. CONCEPT NOTE DATES:
   - "Concept Note from Business Date" or "Concept from Business" maps STRICTLY to 'concept_note_from_business_date'.
   - "Concept Note to KSL Date" or "Concept Note Date" or "Concept Note shared with KSL" maps STRICTLY to 'concept_note_to_ksl_date'.
   
2. RESPONSIBLE PARTY:
   - "Nagad responsible" or "items with Nagad" -> filter { column: "responsible_party", operator: "eq", value: "Nagad" }.
   - "KonaSL responsible" or "items with KonaSL / KSL" -> filter { column: "responsible_party", operator: "eq", value: "KonaSL" }.

3. FUNCTIONAL OWNER:
   - Filter by team using 'ilike' (e.g. { column: "functional_owner", operator: "ilike", value: "%Technology%" }).

4. BRD APPROVAL:
   - "BRD approved" means brd_approval_date is not null, not empty, and has a date string.
     Query: filter { column: "brd_approval_date", operator: "gt", value: "" } or date range.
   - "BRD pending" means brd_approval_date is empty/null, OR current_stage is 'BRD Drafting' or 'BRD Approval'.
     Query: filter { column: "brd_approval_date", operator: "eq", value: "" }.

5. RELEASE VS GO-LIVE:
   - "Release" or "Release from KonaSL/KSL" refers STRICTLY to 'ksl_release_date'.
   - "Live" or "Go-Live" refers STRICTLY to 'go_live_date'. Never mix these up!

6. DATE FILTERING (Date format is YYYY-MM-DD):
   - For a specific month (e.g., September ${currentYear}):
     gte: "${currentYear}-09-01", lte: "${currentYear}-09-30".
   - For "this month":
     gte: "${currentYear}-${currentMonth}-01", lte: "${currentYear}-${currentMonth}-31".
   - For "this year":
     gte: "${currentYear}-01-01", lte: "${currentYear}-12-31".

7. TEXT MATCHING:
   - Use 'ilike' with wildcard '%value%' for partial text search on title, ticket_id, functional_owner, or notes.

OUTPUT JSON FORMAT (STRICT):
{
  "explanation": "Brief explanation of how the query filters the database",
  "filters": [
    { "column": "column_name", "operator": "gte", "value": "YYYY-MM-DD" },
    { "column": "column_name", "operator": "lte", "value": "YYYY-MM-DD" }
  ],
  "orFilter": "optional postgrest or string",
  "order": { "column": "created_timestamp", "ascending": false },
  "limit": 100
}
`;

  // Step 1: Agent generates the Supabase query plan
  let queryPlan: GeneratedQueryPlan | null = null;
  let lastError: any = null;

  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: userQuery }] }],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
        },
      });

      const raw = response.text || "{}";
      queryPlan = JSON.parse(raw) as GeneratedQueryPlan;
      if (queryPlan && queryPlan.filters) break;
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || "");
      if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429")) {
        await delay(1000);
        continue;
      }
      throw err;
    }
  }

  if (!queryPlan) {
    throw new Error(lastError?.message || "Agent failed to construct a query plan.");
  }

  // Step 2: Execute the generated query against Supabase
  let dbQuery = supabase.from("tickets").select("*");

  if (Array.isArray(queryPlan.filters)) {
    for (const f of queryPlan.filters) {
      if (!f.column || !f.operator) continue;

      switch (f.operator) {
        case "eq":
          dbQuery = dbQuery.eq(f.column, f.value);
          break;
        case "neq":
          dbQuery = dbQuery.neq(f.column, f.value);
          break;
        case "gt":
          dbQuery = dbQuery.gt(f.column, f.value);
          break;
        case "gte":
          dbQuery = dbQuery.gte(f.column, f.value);
          break;
        case "lt":
          dbQuery = dbQuery.lt(f.column, f.value);
          break;
        case "lte":
          dbQuery = dbQuery.lte(f.column, f.value);
          break;
        case "like":
          dbQuery = dbQuery.like(f.column, f.value);
          break;
        case "ilike":
          dbQuery = dbQuery.ilike(f.column, f.value);
          break;
        case "is":
          dbQuery = dbQuery.is(f.column, f.value);
          break;
        case "not_is":
          dbQuery = dbQuery.not(f.column, "is", f.value);
          break;
      }
    }
  }

  if (queryPlan.orFilter) {
    dbQuery = dbQuery.or(queryPlan.orFilter);
  }

  if (queryPlan.order?.column) {
    dbQuery = dbQuery.order(queryPlan.order.column, {
      ascending: queryPlan.order.ascending ?? false,
    });
  } else {
    dbQuery = dbQuery.order("created_timestamp", { ascending: false });
  }

  dbQuery = dbQuery.limit(queryPlan.limit || 50);

  const { data: rows, error: supabaseError } = await dbQuery;

  if (supabaseError) {
    throw new Error(`Supabase query failed: ${supabaseError.message}`);
  }

  const tickets = (rows as TicketRow[]).map(fromRow);

  // Step 3: Produce a natural summary of the results
  const summary =
    tickets.length === 0
      ? `No tickets found matching: ${queryPlan.explanation}`
      : `Found ${tickets.length} ticket${tickets.length > 1 ? "s" : ""} (${queryPlan.explanation})`;

  return {
    summary,
    tickets,
    generatedQueryExplanation: queryPlan.explanation,
  };
}