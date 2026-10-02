/**
 * Bulk store-price save (POST /api/retails with `prices`): every price is
 * validated with the importer's parser before anything is written, a repeated
 * item is refused, and the delete + insert run inside one transaction.
 * Real-Postgres rollback is covered in bulk.db.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const STORE = "11111111-1111-4111-8111-111111111111";
const I1 = "22222222-2222-4222-8222-222222222222";
const I2 = "33333333-3333-4333-8333-333333333333";

const { calls, insertedRows, state, transaction } = vi.hoisted(() => ({
  calls: [] as string[],
  insertedRows: [] as Record<string, unknown>[],
  state: { failInsert: false },
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", accountId: "acc-1" } }) }));
vi.mock("@/lib/skin", () => ({ getSkin: async () => "distributor" }));
vi.mock("@/db", () => {
  const tx = {
    delete: () => ({
      where: async () => {
        calls.push("tx.delete");
      },
    }),
    insert: () => ({
      values: async (rows: Record<string, unknown>[]) => {
        calls.push("tx.insert");
        if (state.failInsert) throw new Error("insert failed");
        insertedRows.push(...rows);
      },
    }),
  };
  transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => {
    calls.push("begin");
    try {
      const r = await fn(tx);
      calls.push("commit");
      return r;
    } catch (e) {
      calls.push("rollback");
      throw e;
    }
  });
  return {
    db: {
      transaction: (...a: unknown[]) => (transaction as any)(...a),
      query: {
        customers: { findFirst: async () => ({ id: "11111111-1111-4111-8111-111111111111" }) },
        items: {
          findMany: async () => [
            { id: "22222222-2222-4222-8222-222222222222" },
            { id: "33333333-3333-4333-8333-333333333333" },
          ],
        },
      },
      // Writes outside the transaction would land here and fail the test.
      delete: () => {
        throw new Error("delete outside transaction");
      },
      insert: () => {
        throw new Error("insert outside transaction");
      },
    },
  };
});

import { POST } from "./route";

const bulk = (prices: { itemId: string; price: string | number }[]) =>
  POST(
    new NextRequest("http://localhost/api/retails", {
      method: "POST",
      body: JSON.stringify({ customerId: STORE, prices }),
    })
  );

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  insertedRows.length = 0;
  state.failInsert = false;
});

describe("POST /api/retails (bulk)", () => {
  it("replaces the list inside one transaction, storing normalized prices and dropping zero/blank", async () => {
    const res = await bulk([
      { itemId: I1, price: "$8.00" },
      { itemId: I2, price: "0" },
    ]);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, created: 1 });
    expect(calls).toEqual(["begin", "tx.delete", "tx.insert", "commit"]);
    expect(insertedRows.map((r) => [r.itemId, r.price])).toEqual([[I1, "8.00"]]);
  });

  it("an all-zero list still clears the store's prices, in a transaction", async () => {
    const res = await bulk([{ itemId: I1, price: "0.00" }]);
    expect(res.status).toBe(200);
    expect(calls).toEqual(["begin", "tx.delete", "commit"]);
  });

  it.each(["abc", "-1", "$8.00.00", "8.999"])("400 for price %j and nothing is written", async (bad) => {
    const res = await bulk([
      { itemId: I1, price: "2.00" },
      { itemId: I2, price: bad },
    ]);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Nothing was saved/);
    expect(body.invalidPrices).toEqual([{ itemId: I2, message: expect.stringContaining(bad) }]);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("400 for an item listed twice, nothing written", async () => {
    const res = await bulk([
      { itemId: I1, price: "2.00" },
      { itemId: I1, price: "3.00" },
    ]);
    expect(res.status).toBe(400);
    expect((await res.json()).duplicateItemIds).toEqual([I1]);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("an insert error rolls the delete back with it (500, no commit)", async () => {
    state.failInsert = true;
    const res = await bulk([{ itemId: I1, price: "2.00" }]);
    expect(res.status).toBe(500);
    expect(calls).toEqual(["begin", "tx.delete", "tx.insert", "rollback"]);
  });
});
