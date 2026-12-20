/**
 * Factory for the Platen MCP server. Transport-agnostic so tests/evals can
 * connect via InMemoryTransport while `npm run mcp` uses stdio.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  toPlatenErrorBody,
  type PlatenService,
} from "@/lib/platen";
import { TOOL_DEFINITIONS, toolInputSchemas } from "./tool-defs";

function jsonResult(data: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data as Record<string, unknown>,
    isError,
  };
}

function errorResult(err: unknown) {
  return jsonResult({ error: toPlatenErrorBody(err) }, true);
}

/** Build the MCP server around an injected Platen service (memory or Drizzle). */
export function createPlatenMcpServer(service: PlatenService): McpServer {
  const server = new McpServer({
    name: "platen",
    version: "0.1.0",
  });

  const meta = Object.fromEntries(TOOL_DEFINITIONS.map((t) => [t.name, t]));

  server.registerTool(
    "validate_catalog_csv",
    {
      title: "Validate catalog CSV",
      description: meta.validate_catalog_csv.description,
      inputSchema: toolInputSchemas.validate_catalog_csv,
      annotations: meta.validate_catalog_csv.annotations,
    },
    async (args) => {
      try {
        return jsonResult(service.validateCatalogCsv(args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "import_catalog_csv",
    {
      title: "Import catalog CSV",
      description: meta.import_catalog_csv.description,
      inputSchema: toolInputSchemas.import_catalog_csv,
      annotations: meta.import_catalog_csv.annotations,
    },
    async (args) => {
      try {
        return jsonResult(await service.importCatalogCsv(args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "search_catalog",
    {
      title: "Search catalog",
      description: meta.search_catalog.description,
      inputSchema: toolInputSchemas.search_catalog,
      annotations: meta.search_catalog.annotations,
    },
    async (args) => {
      try {
        return jsonResult(await service.searchCatalog(args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "create_tag_project",
    {
      title: "Create tag project",
      description: meta.create_tag_project.description,
      inputSchema: toolInputSchemas.create_tag_project,
      annotations: meta.create_tag_project.annotations,
    },
    async (args) => {
      try {
        return jsonResult(await service.createTagProject(args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "generate_project_pdf",
    {
      title: "Generate project PDF",
      description: meta.generate_project_pdf.description,
      inputSchema: toolInputSchemas.generate_project_pdf,
      annotations: meta.generate_project_pdf.annotations,
    },
    async (args) => {
      try {
        return jsonResult(await service.generateProjectPdf(args));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}
