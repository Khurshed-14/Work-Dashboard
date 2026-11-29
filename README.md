# Work-Dashboard

## Source layout

- `src/app` contains the application shell and top-level orchestration.
- `src/views` contains the dashboard screens.
- `src/components` contains reusable UI, grouped by responsibility.
- `src/services` contains Supabase, Jira, and Gemini integrations.
- `src/shared` contains domain types and shared utilities.
- `src/styles` contains global styles.

The `@/` import alias points to `src/`.