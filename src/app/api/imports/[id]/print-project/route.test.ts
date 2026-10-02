import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const IMPORT = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const STORE = "33333333-3333-4333-8333-333333333333";

const customersFindFirst = vi.fn();
const projectValues = vi.fn();
const sameDayNames = vi.fn(async () => [] as { name: string }[]);
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { accountId: "acc-1" } }) }));
vi.mock("@/db", () => ({
  db: {
    query: {
      imports: { findFirst: async () => ({ id: IMPORT, accountId: "acc-1" }) },
      importPriceChanges: { findMany: async () => [{ itemId: ITEM }] },
      items: { findMany: async () => [{ id: ITEM }] },
      customers: { findFirst: (...a: unknown[]) => customersFindFirst(...a) },
    },
    select: () => ({ from: () => ({ where: () => sameDayNames() }) }),
    insert: () => ({
      values: (v: unknown) => {
        projectValues(v);
        return { returning: async () => [{ id: "proj-1", name: "p" }] };
      },
    }),
  },
}));

import { POST } from "./route";

const call = (body: unknown) =>
  POST(
    new NextRequest(`http://localhost/api/imports/${IMPORT}/print-project`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: { id: IMPORT } }
  );

beforeEach(() => vi.clearAllMocks());

describe("pruned or junk import id (#55 history)", () => {
  it("404s a non-uuid id without querying", async () => {
    const res = await POST(
      new NextRequest("http://localhost/api/imports/nope/print-project", { method: "POST", body: "{}" }),
      { params: { id: "nope" } }
    );
    expect(res.status).toBe(404);
  });
});

describe("Print changed store picker (#55)", () => {
  it("links the project to a store in this tenant", async () => {
    customersFindFirst.mockResolvedValue({ id: STORE });
    const res = await call({ itemIds: [ITEM], customerId: STORE });
    expect(res.status).toBe(200);
    expect(projectValues.mock.calls[0][0]).toMatchObject({ customerId: STORE });
  });

  it("refuses a store from another tenant", async () => {
    customersFindFirst.mockResolvedValue(undefined);
    const res = await call({ itemIds: [ITEM], customerId: STORE });
    expect(res.status).toBe(400);
    expect(projectValues).not.toHaveBeenCalled();
  });

  it("no store keeps customerId null", async () => {
    const res = await call({ itemIds: [ITEM] });
    expect(res.status).toBe(200);
    expect(projectValues.mock.calls[0][0]).toMatchObject({ customerId: null });
    expect(customersFindFirst).not.toHaveBeenCalled();
  });
});

describe("default project name (#55 §6)", () => {
  it("adds (2) when the same-day default name is taken", async () => {
    customersFindFirst.mockResolvedValue(undefined);
    const today = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "America/New_York",
    });
    sameDayNames.mockResolvedValueOnce([{ name: `Changed prices · ${today}` }]);
    await call({ itemIds: [ITEM] });
    expect(projectValues.mock.calls[0][0]).toMatchObject({ name: `Changed prices · ${today} (2)` });
  });

  it("uses the ET date at 9 PM ET, not the next UTC day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-01T01:00:00Z")); // Sep 30, 9 PM EDT
    try {
      customersFindFirst.mockResolvedValue(undefined);
      await call({ itemIds: [ITEM] });
      expect(projectValues.mock.calls[0][0]).toMatchObject({
        name: "Changed prices · Sep 30",
        description: "Created from import on Sep 30, 2026",
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
