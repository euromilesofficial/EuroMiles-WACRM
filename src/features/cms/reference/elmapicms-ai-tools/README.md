# ElmapiCMS AI tools → EuroMilesCMS AI tools

Converted from `app/Ai/Agents/ElmapiAssistant.php` + `app/Ai/Tools/*.php` (Laravel's native `Laravel\Ai\Contracts\Tool` interface). The pattern, not the code, is what's being ported — PHP has no direct TypeScript equivalent to paste.

**`create-schema.ts` is written out in full** as the reference shape (description string + JSON-schema parameters + a typed handler stub). Build the rest of these the same way — one file each, same three parts:

| ElmapiCMS tool | Port as | What it does |
|---|---|---|
| `CreateSchema.php` | `create-schema.ts` ✅ written | Create a content type + fields |
| `ManageSchema.php` | `manage-schema.ts` | Add/remove/reorder fields on an existing content type |
| `ManageContent.php` | `manage-content.ts` | Create/update/publish/unpublish a content entry |
| `CreateProject.php` | *(skip)* | Not needed — EuroMilesCRM already has `workspace_id` as the tenant boundary; no separate "project" layer required |
| `ManageProject.php` | *(skip, same reason)* | — |
| `SearchProjects.php` | `search-content.ts` | Search entries/content types within the current workspace (adapt: ElmapiCMS searches across projects, we search within one workspace) |
| `NavigateTo.php` | `navigate-to.ts` | Returns a route the AI chat UI should navigate the user to (e.g. "open the page builder for this entry") — a small, low-risk one, good first pick to build after `create-schema.ts` |

## Wiring these into the app

1. Find how `ai.classify` / `ai.generate_reply` (existing `AI_NODE_HANDLERS` in `src/lib/workflows/ai-eval.server.ts`, and the broader `src/lib/ai/` provider gateway) already call OpenAI/Anthropic/Gemini. All three support native function/tool calling — these CMS tools register into that same mechanism, not a new one.
2. **The same tool implementations power two surfaces**, per the earlier architecture decision:
   - The in-app AI chat assistant (non-technical staff describing what they want).
   - The MCP server (external AI clients — Claude Desktop, Cursor, etc. — connecting directly). Build the tool handler once; wrap it for MCP separately. See ElmapiCMS's own MCP server (`github.com/elmapicms/elmapicms-mcp-server`) as a protocol-wiring reference when that part starts.
3. Every handler must re-derive `workspaceId` from the authenticated session, never from the AI model's own tool-call arguments — same trust boundary the rest of this app already enforces everywhere (`requireSupabaseAuth`, etc.).
