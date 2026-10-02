import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const findMany = vi.fn();
const getSkin = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { accountId: "acc-1" } }) }));
vi.mock("@/db", () => ({ db: { query: { retails: { findMany: (...a: unknown[]) => findMany(...a) } } } }));
vi.mock("@/lib/skin", () => ({ getSkin: (...a: unknown[]) => getSkin(...a) }));

import { GET } from "./route";

const req = () => new NextRequest("http://localhost/api/retails?customerId=11111111-1111-4111-8111-111111111111");

beforeEach(() => {
  vi.clearAllMocks();
  findMany.mockResolvedValue([{ id: "r1", itemId: "i1", price: "9.99" }]);
});

describe("GET /api/retails follows the skin", () => {
  it("distributor gets its store prices", async () => {
    getSkin.mockResolvedValue("distributor");
    const body = await (await GET(req())).json();
    expect(body.retails).toHaveLength(1);
  });

  it("retailer gets an empty list and the table is not read", async () => {
    getSkin.mockResolvedValue("retailer");
    const body = await (await GET(req())).json();
    expect(body.retails).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
