# Platen MCP server

**Status:** active  
**Owner:** engineering

Local stdio MCP server that exposes Platen catalog/project/PDF operations to coding agents.

## Commands

```bash
npm run mcp    # stdio MCP server
npm run eval   # includes tool-use suite (no DB / no API keys)
```

## Architecture

```
MCP tools (src/mcp/)  →  Platen service (src/lib/platen/)  →  store adapter
                                                              ├─ Drizzle (prod)
                                                              └─ Memory (evals/tests)
```

- **Service layer** owns schemas, tenant checks, dry-run planning, and structured errors.
- **MCP** is a thin adapter (`createPlatenMcpServer`) over that service.
- CSV parsing reuses `src/lib/platen-csv.ts`; PDF reuses `src/lib/pdf.ts`.
- Platen CSV writes share `performPlatenImportTx` with `/api/import`.

## Safety defaults

- `import_catalog_csv` defaults to `dryRun: true`.
- Every DB-backed tool requires `accountId`.
- Errors return `{ code, message, field?, hint? }` instead of stack traces.
- PDF output paths are restricted to the process temp dir or `./tmp/platen-pdfs`.

See the root [README](../../README.md#agent-interface-mcp) for the tool table and example client config.
