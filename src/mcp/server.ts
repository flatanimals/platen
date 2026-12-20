#!/usr/bin/env tsx
/**
 * Platen local stdio MCP server.
 *
 *   npm run mcp
 *
 * Configure an MCP client with command `npm` and args `["run", "mcp"]`
 * (cwd = this repo), or `npx tsx src/mcp/server.ts`.
 *
 * Requires DATABASE_URL for DB-backed tools (import/search/project/pdf).
 * validate_catalog_csv works without a database.
 *
 * Log only to stderr — stdout is the MCP JSON-RPC channel.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { db } from "@/db";
import { createDrizzleStore, createPlatenService } from "@/lib/platen";
import { createPlatenMcpServer } from "./create-server";

async function main() {
  const service = createPlatenService(createDrizzleStore(db));
  const server = createPlatenMcpServer(service);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Platen MCP server running on stdio");
}

main().catch((err) => {
  console.error("Platen MCP server failed:", err);
  process.exit(1);
});
