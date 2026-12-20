import { describe, it, expect } from "vitest";
import { randomUUID } from "crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createPlatenService, MemoryPlatenStore } from "@/lib/platen";
import { createPlatenMcpServer } from "./create-server";
import { TOOL_NAMES, TOOL_DEFINITIONS } from "./tool-defs";

const H =
  "manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description";

async function connectClient(store: MemoryPlatenStore) {
  const service = createPlatenService(store, {
    generatePdf: async () => Buffer.from("%PDF-test"),
  });
  const server = createPlatenMcpServer(service);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "platen-test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

function parseToolJson(result: {
  content?: Array<{ type: string; text?: string }>;
  [key: string]: unknown;
}) {
  const text = result.content?.find((c) => c.type === "text")?.text;
  expect(text).toBeTruthy();
  return JSON.parse(text!);
}

describe("Platen MCP server", () => {
  it("lists all five tools with descriptions", async () => {
    const store = new MemoryPlatenStore([randomUUID()]);
    const client = await connectClient(store);
    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name).sort();
    expect(names).toEqual(Array.from(TOOL_NAMES).sort());
    for (const def of TOOL_DEFINITIONS) {
      const tool = listed.tools.find((t) => t.name === def.name);
      expect(tool?.description).toContain(def.description.slice(0, 40));
      expect(tool?.inputSchema).toBeTruthy();
      expect(tool?.inputSchema.type).toBe("object");
    }
    await client.close();
  });

  it("validate_catalog_csv works without mutating", async () => {
    const accountId = randomUUID();
    const store = new MemoryPlatenStore([accountId]);
    const client = await connectClient(store);
    const result = await client.callTool({
      name: "validate_catalog_csv",
      arguments: {
        csvContent: `${H}
Oak,Oak,,6/12oz,6,btl,,Ale,OA-1,,400000100001,
`,
      },
    });
    const body = parseToolJson(result);
    expect(body.canImport).toBe(false);
    expect(store.didMutate()).toBe(false);
    await client.close();
  });

  it("import_catalog_csv dryRun default does not mutate", async () => {
    const accountId = randomUUID();
    const store = new MemoryPlatenStore([accountId]);
    const client = await connectClient(store);
    const result = await client.callTool({
      name: "import_catalog_csv",
      arguments: {
        accountId,
        csvContent: `${H}
Valley,Valley,,6/12oz,6,btl,,Pale Ale,VC-1,9.99,400000100001,
`,
      },
    });
    const body = parseToolJson(result);
    expect(body.dryRun).toBe(true);
    expect(body.mutated).toBe(false);
    expect(store.items).toHaveLength(0);
    await client.close();
  });

  it("returns structured tenant errors with hints", async () => {
    const accountId = randomUUID();
    const store = new MemoryPlatenStore([accountId]);
    const client = await connectClient(store);
    const result = await client.callTool({
      name: "create_tag_project",
      arguments: {
        accountId,
        name: "X",
        items: [{ itemId: randomUUID() }],
      },
    });
    expect(result.isError).toBe(true);
    const body = parseToolJson(result);
    expect(body.error.code).toBe("TENANT_MISMATCH");
    expect(body.error.hint).toMatch(/search_catalog/);
    await client.close();
  });
});
