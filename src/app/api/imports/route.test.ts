import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));

const calls: { where?: unknown; limit?: number } = {};
let rows: Record<string, unknown>[] = [];
vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: (w: unknown) => {
          calls.where = w;
          return {
            orderBy: () => ({
              limit: async (n: number) => {
                calls.limit = n;
                return rows;
              },
            }),
          };
        },
      }),
    }),
  },
}));

vi.mock("drizzle-orm", async (orig) => ({
  ...(await orig<typeof import("drizzle-orm")>()),
  eq: (_col: unknown, value: unknown) => ({ eq: value }),
}));

import { GET } from "./route";

beforeEach(() => {
  authMock.mockReset();
  rows = [];
  calls.where = undefined;
  calls.limit = undefined;
});

describe("GET /api/imports (#55 history)", () => {
  it("401 without a session, no query", async () => {
    authMock.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(calls.where).toBeUndefined();
  });

  it("401 for a session without an account", async () => {
    authMock.mockResolvedValue({ user: { id: "u1" } });
    expect((await GET()).status).toBe(401);
  });

  it("returns at most 10 rows, scoped to the caller's account, with review links only where useful", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-1" } });
    rows = [
      { id: "r2", format: "shopify", fileName: "a.csv", createdAt: new Date("2026-10-02T13:00:00Z"), itemsCreated: "0", pricesChanged: "0" },
      { id: "r1", format: "platen", fileName: null, createdAt: new Date("2026-10-01T13:00:00Z"), itemsCreated: "2", pricesChanged: "3" },
    ];
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(calls.limit).toBe(10);
    expect(calls.where).toEqual({ eq: "acc-1" });
    const body = await res.json();
    expect(body.imports.map((r: any) => [r.id, r.result, r.reviewHref, r.latest])).toEqual([
      ["r2", "No price changes", null, true],
      ["r1", "3 prices changed · 2 new", "/dashboard/print/changed/r1", false],
    ]);
  });
});
