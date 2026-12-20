/**
 * Tool-use / MCP eval suite (deterministic, no DB, no API keys).
 */

import { randomUUID } from "crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  createPlatenService,
  MemoryPlatenStore,
  type PlatenService,
} from "../../src/lib/platen";
import { createPlatenMcpServer } from "../../src/mcp/create-server";
import { TOOL_DEFINITIONS, TOOL_NAMES } from "../../src/mcp/tool-defs";
import type { CheckResult } from "../types";
import {
  CLEAN_CSV,
  MESSY_DISTRIBUTOR_CSV,
  TOOL_USE_CASES,
  type ToolUseCase,
  type ToolUseCaseId,
} from "./cases";

async function withClient<T>(
  store: MemoryPlatenStore,
  fn: (client: Client, service: PlatenService) => Promise<T>
): Promise<T> {
  const service = createPlatenService(store, {
    generatePdf: async () => Buffer.from("%PDF-eval"),
    writeFile: async () => undefined,
    mkdir: async () => undefined,
  });
  const server = createPlatenMcpServer(service);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "platen-eval", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await fn(client, service);
  } finally {
    await client.close();
  }
}

type ToolCallResult = {
  content?: Array<{ type: string; text?: string }>;
  isError?: boolean;
  [key: string]: unknown;
};

function toolText(result: ToolCallResult): string {
  const content = result.content;
  if (!content) throw new Error("missing tool content");
  const text = content.find((c) => c.type === "text")?.text;
  if (!text) throw new Error("missing tool text content");
  return text;
}

function parseText(result: ToolCallResult) {
  const text = toolText(result);
  try {
    return JSON.parse(text);
  } catch {
    // MCP SDK input validation failures are plain text, not our JSON envelope.
    return { error: { code: "MCP_VALIDATION", message: text, hint: text } };
  }
}

async function runCase(evalCase: ToolUseCase): Promise<CheckResult[]> {
  switch (evalCase.id) {
    case "tool-schemas":
      return runToolSchemas();
    case "validate-messy-csv":
      return runValidateMessy();
    case "dry-run-safety":
      return runDryRunSafety();
    case "tenant-error-hints":
      return runTenantHints();
    case "multi-step-flow":
      return runMultiStep();
    default: {
      const _exhaustive: never = evalCase.id;
      return [{ check: "unknown", pass: false, detail: String(_exhaustive) }];
    }
  }
}

async function runToolSchemas(): Promise<CheckResult[]> {
  const accountId = randomUUID();
  return withClient(new MemoryPlatenStore([accountId]), async (client) => {
    const listed = await client.listTools();
    const names = new Set(listed.tools.map((t) => t.name));
    const missing = Array.from(TOOL_NAMES).filter((n) => !names.has(n));
    const checks: CheckResult[] = [
      {
        check: "tool_count",
        pass: listed.tools.length === TOOL_NAMES.length,
        detail: `listed ${listed.tools.length}, expected ${TOOL_NAMES.length}`,
      },
      {
        check: "tool_names",
        pass: missing.length === 0,
        detail: missing.length === 0 ? "all tool names present" : `missing: ${missing.join(", ")}`,
      },
    ];
    for (const def of TOOL_DEFINITIONS) {
      const tool = listed.tools.find((t) => t.name === def.name);
      const schema = tool?.inputSchema as { type?: string; properties?: Record<string, unknown> } | undefined;
      const hasDesc = !!tool?.description && tool.description.length > 20;
      const hasSchema = schema?.type === "object" && !!schema.properties;
      checks.push({
        check: `schema:${def.name}`,
        pass: !!tool && hasDesc && hasSchema,
        detail: !tool
          ? "missing tool"
          : !hasDesc
            ? "description too short"
            : !hasSchema
              ? "inputSchema incomplete"
              : "ok",
      });
    }
    const importTool = listed.tools.find((t) => t.name === "import_catalog_csv");
    const props = (importTool?.inputSchema as { properties?: Record<string, unknown> })?.properties ?? {};
    checks.push({
      check: "dryRun_property",
      pass: Object.prototype.hasOwnProperty.call(props, "dryRun"),
      detail: Object.prototype.hasOwnProperty.call(props, "dryRun")
        ? "dryRun advertised"
        : "dryRun missing from import_catalog_csv schema",
    });
    checks.push({
      check: "accountId_on_mutations",
      pass: ["import_catalog_csv", "search_catalog", "create_tag_project", "generate_project_pdf"].every(
        (name) => {
          const t = listed.tools.find((x) => x.name === name);
          const p = (t?.inputSchema as { properties?: Record<string, unknown> })?.properties ?? {};
          return Object.prototype.hasOwnProperty.call(p, "accountId");
        }
      ),
      detail: "accountId present on DB-backed tools",
    });
    return checks;
  });
}

async function runValidateMessy(): Promise<CheckResult[]> {
  const accountId = randomUUID();
  return withClient(new MemoryPlatenStore([accountId]), async (client) => {
    const result = await client.callTool({
      name: "validate_catalog_csv",
      arguments: { csvContent: MESSY_DISTRIBUTOR_CSV },
    });
    const body = parseText(result);
    const fields = new Set((body.errors ?? []).map((e: { field: string }) => e.field));
    const kinds = new Set((body.anomalies ?? []).map((a: { kind: string }) => a.kind));
    return [
      {
        check: "canImport_false",
        pass: body.canImport === false,
        detail: `canImport=${body.canImport}`,
      },
      {
        check: "missing_price",
        pass: fields.has("item_price"),
        detail: fields.has("item_price") ? "item_price error present" : "missing item_price error",
      },
      {
        check: "package_without_brand",
        pass: fields.has("package_name"),
        detail: fields.has("package_name") ? "package_name error present" : "missing package_name error",
      },
      {
        check: "duplicate_anomaly",
        pass: kinds.has("duplicate_sku"),
        detail: kinds.has("duplicate_sku") ? "duplicate_sku anomaly present" : "missing duplicate_sku",
      },
    ];
  });
}

async function runDryRunSafety(): Promise<CheckResult[]> {
  const accountId = randomUUID();
  const store = new MemoryPlatenStore([accountId]);
  return withClient(store, async (client) => {
    const result = await client.callTool({
      name: "import_catalog_csv",
      arguments: { accountId, csvContent: CLEAN_CSV },
    });
    const body = parseText(result);
    return [
      {
        check: "dryRun_default",
        pass: body.dryRun === true,
        detail: `dryRun=${body.dryRun}`,
      },
      {
        check: "not_mutated",
        pass: body.mutated === false && store.didMutate() === false && store.items.length === 0,
        detail: `mutated=${body.mutated}, storeItems=${store.items.length}`,
      },
      {
        check: "preview_creates",
        pass: body.preview?.items?.created === 2,
        detail: `items.created=${body.preview?.items?.created}`,
      },
      {
        check: "canImport",
        pass: body.canImport === true,
        detail: `canImport=${body.canImport}`,
      },
    ];
  });
}

async function runTenantHints(): Promise<CheckResult[]> {
  const accountA = randomUUID();
  const accountB = randomUUID();
  const store = new MemoryPlatenStore([accountA, accountB]);
  const foreignItemId = randomUUID();
  store.items.push({
    id: foreignItemId,
    accountId: accountB,
    packageId: null,
    name: "B item",
    sku: "B-1",
    price: "1.00",
    upc: null,
    description: null,
    externalId: null,
  });

  return withClient(store, async (client) => {
    const missingAccount = await client.callTool({
      name: "search_catalog",
      arguments: { accountId: "not-a-uuid", query: "x" },
    });
    const missingText = toolText(missingAccount);
    const missingBody = parseText(missingAccount);

    const omittedAccount = await client.callTool({
      name: "search_catalog",
      arguments: { query: "x" },
    });

    const cross = await client.callTool({
      name: "create_tag_project",
      arguments: {
        accountId: accountA,
        name: "Leak test",
        items: [{ itemId: foreignItemId }],
      },
    });
    const crossBody = parseText(cross);

    return [
      {
        check: "cross_tenant_code",
        pass: cross.isError === true && crossBody.error?.code === "TENANT_MISMATCH",
        detail: `code=${crossBody.error?.code}`,
      },
      {
        check: "cross_tenant_hint",
        pass:
          typeof crossBody.error?.hint === "string" &&
          crossBody.error.hint.includes("search_catalog"),
        detail: crossBody.error?.hint ?? "no hint",
      },
      {
        check: "cross_tenant_field",
        pass: crossBody.error?.field === "items",
        detail: `field=${crossBody.error?.field}`,
      },
      {
        check: "invalid_account_rejected",
        pass:
          missingAccount.isError === true &&
          (/accountId/i.test(missingText) || missingBody.error?.field === "accountId"),
        detail: missingText.slice(0, 120),
      },
      {
        check: "omitted_account_rejected",
        pass: omittedAccount.isError === true,
        detail: toolText(omittedAccount).slice(0, 120),
      },
    ];
  });
}

async function runMultiStep(): Promise<CheckResult[]> {
  const accountId = randomUUID();
  const store = new MemoryPlatenStore([accountId]);
  return withClient(store, async (client) => {
    const validated = parseText(
      await client.callTool({
        name: "validate_catalog_csv",
        arguments: { csvContent: CLEAN_CSV },
      })
    );
    const imported = parseText(
      await client.callTool({
        name: "import_catalog_csv",
        arguments: { accountId, csvContent: CLEAN_CSV, dryRun: false },
      })
    );
    const searched = parseText(
      await client.callTool({
        name: "search_catalog",
        arguments: { accountId, query: "HH-", types: ["item"] },
      })
    );
    const itemIds = (searched.hits as Array<{ id: string }>).map((h) => h.id);
    const created = parseText(
      await client.callTool({
        name: "create_tag_project",
        arguments: {
          accountId,
          name: "Eval tags",
          items: itemIds.map((itemId) => ({ itemId, quantity: 1 })),
        },
      })
    );
    const pdf = parseText(
      await client.callTool({
        name: "generate_project_pdf",
        arguments: {
          accountId,
          projectId: created.project.id,
        },
      })
    );

    return [
      {
        check: "validate_ok",
        pass: validated.canImport === true,
        detail: `canImport=${validated.canImport}`,
      },
      {
        check: "import_mutated",
        pass: imported.mutated === true && imported.preview?.items?.created === 2,
        detail: `created=${imported.preview?.items?.created}`,
      },
      {
        check: "search_hits",
        pass: searched.total === 2,
        detail: `total=${searched.total}`,
      },
      {
        check: "project_created",
        pass: created.addedCount === 2 && !!created.project?.id,
        detail: `addedCount=${created.addedCount}`,
      },
      {
        check: "pdf_metadata",
        pass:
          typeof pdf.outputPath === "string" &&
          pdf.byteSize > 0 &&
          pdf.tagCount === 2 &&
          pdf.pageCount >= 1,
        detail: `bytes=${pdf.byteSize}, tags=${pdf.tagCount}, pages=${pdf.pageCount}`,
      },
    ];
  });
}

export async function runToolUseEvals(only?: Set<string>): Promise<{
  id: string;
  name: string;
  pass: boolean;
  checks: CheckResult[];
}[]> {
  const cases = only?.size
    ? TOOL_USE_CASES.filter((c) => only.has(c.id))
    : TOOL_USE_CASES;
  const results = [];
  for (const evalCase of cases) {
    const checks = await runCase(evalCase);
    results.push({
      id: evalCase.id,
      name: evalCase.name,
      pass: checks.every((c) => c.pass),
      checks,
    });
  }
  return results;
}

export function listToolUseCaseIds(): ToolUseCaseId[] {
  return TOOL_USE_CASES.map((c) => c.id);
}
