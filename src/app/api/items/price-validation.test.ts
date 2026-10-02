/**
 * Item POST/PATCH validate price with the importer's parser (src/lib/price.ts):
 * "$8.00" / "1,234.50" are normalized; negative or non-numeric prices are a
 * 400 and nothing is written (they used to reach Postgres and 500, or save a
 * negative price).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ITEM = "11111111-1111-4111-8111-111111111111";
const authMock = vi.fn();
const findFirst = vi.fn();
const inserted: Record<string, unknown>[] = [];
const updated: Record<string, unknown>[] = [];
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));
vi.mock("@/db", () => ({
  db: {
    query: {
      items: { findFirst: (...a: unknown[]) => findFirst(...a) },
      packages: { findFirst: async () => ({ id: "pkg" }) },
    },
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        inserted.push(v);
        return { returning: async () => [{ id: "i1", ...v }] };
      },
    }),
    update: () => ({
      set: (v: Record<string, unknown>) => {
        updated.push(v);
        return { where: () => ({ returning: async () => [{ id: "11111111-1111-4111-8111-111111111111", ...v }] }) };
      },
    }),
  },
}));

import { POST } from "./route";
import { PATCH } from "./[id]/route";

const post = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/items", { method: "POST", body: JSON.stringify(body) }));
const patch = (body: unknown, id = ITEM) =>
  PATCH(new NextRequest(`http://localhost/api/items/${id}`, { method: "PATCH", body: JSON.stringify(body) }), {
    params: { id },
  });

beforeEach(() => {
  vi.clearAllMocks();
  inserted.length = 0;
  updated.length = 0;
  authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-1" } });
  findFirst.mockResolvedValue(undefined);
});

describe("POST /api/items price", () => {
  it.each([
    ["$8.00", "8.00"],
    ["1,234.5", "1234.50"],
    [2.5, "2.50"],
    ["0", "0.00"],
  ])("normalizes %j to %s", async (price, stored) => {
    const res = await post({ name: "Item", sku: "SKU-1", price });
    expect(res.status).toBe(200);
    expect(inserted[0].price).toBe(stored);
  });

  it.each(["abc", "-5", "$-5", "8.999", "", "123456789.00"])("400 for %j, nothing written", async (price) => {
    const res = await post({ name: "Item", sku: "SKU-1", price });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.details.fieldErrors.price).toHaveLength(1);
    expect(body.error).toMatch(/Price/);
    expect(inserted).toHaveLength(0);
  });
});

describe("PATCH /api/items/[id] price", () => {
  it("normalizes a valid price", async () => {
    const res = await patch({ price: "$1,000" });
    expect(res.status).toBe(200);
    expect(updated[0].price).toBe("1000.00");
  });

  it.each(["abc", "-5", "$8.00.00"])("400 for %j, nothing written", async (price) => {
    const res = await patch({ price });
    expect(res.status).toBe(400);
    expect(updated).toHaveLength(0);
  });

  it("leaves price alone when it isn't in the body", async () => {
    const res = await patch({ name: "Renamed" });
    expect(res.status).toBe(200);
    expect(updated[0]).not.toHaveProperty("price");
  });

  it("404 for a malformed id, nothing read or written", async () => {
    const res = await patch({ price: "1.00" }, "junk");
    expect(res.status).toBe(404);
    expect(findFirst).not.toHaveBeenCalled();
    expect(updated).toHaveLength(0);
  });
});
