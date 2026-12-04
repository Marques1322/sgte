<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application rules
- Keep account identity in one root auth subscriber and signed-in pages under the client-only authenticated layout; server functions independently validate authentication.
- Keep document rules in the workspace domain module and all durable reads/writes behind authenticated server functions and unit-scoped RLS; never use local storage as authoritative data.
- New units are created atomically by an authenticated setup RPC and grant administrator only in that new isolated unit; existing membership changes require a unit administrator.
- Database triggers validate document ownership and atomically record audit, movements, and derived deadlines; local cache/synchronization is deferred and must preserve this official source.
- Category modules share the central document registry; specialized workflows remain explicitly deferred.
- Store FATD stages as child rows of the central registry and enforce parent integrity and audit/movements with database triggers so every write path preserves the same official record.
- Database integration tests use temporary tables and temporary copies of installed trigger bodies; never write official application rows or managed auth data, to keep verification isolated.
- New tables reach the database only when Lovable applies their migration, and Lovable regenerates `src/integrations/supabase/types.ts` from the live database on its next sync; never hand-edit that file. Until the migration is applied, access a new table through `semTipos()` with a locally defined row type and treat a missing table (`tabelaAusente()` in `src/features/workspace/banco-pendente.ts`) as a pending state with a clear notice instead of an error, so a push never breaks the Lovable preview.
- Every change that needs a new migration ships with the exact Lovable request to apply it (for example: Apply the migration drizzle/migrations/0008_pernoites.sql to the database).
