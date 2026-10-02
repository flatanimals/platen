/**
 * GET /api/account: scripts/smoke-prod.ts relies on it to confirm it signed in
 * to the smoke tenant before writing anything, so it must only ever return
 * the caller's own tenant, and nothing for a session without one.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
const findFirst = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));
vi.mock("@/db", () => ({ db: { query: { accounts: { findFirst: (...a: unknown[]) => findFirst(...a) } } } }));
vi.mock("drizzle-orm", async (orig) => ({
  ...(await orig<typeof import("drizzle-orm")>()),
  eq: (_col: unknown, value: unknown) => ({ eq: value }),
}));

import { GET } from "./route";

beforeEach(() => {
  authMock.mockReset();
  findFirst.mockReset();
});

describe("GET /api/account", () => {
  it("401 without a session, no query", async () => {
    authMock.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("401 when the session has no accountId", async () => {
    authMock.mockResolvedValue({ user: { id: "u1" } });
    expect((await GET()).status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("looks up only the session's own account and returns id + name, no-store", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-1" } });
    findFirst.mockResolvedValue({ id: "acc-1", name: "Platen Smoke Test (automated, do not use)" });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ account: { id: "acc-1", name: "Platen Smoke Test (automated, do not use)" } });
    const arg = findFirst.mock.calls[0][0];
    expect(arg.where).toEqual({ eq: "acc-1" });
    expect(arg.columns).toEqual({ id: true, name: true });
  });

  it("404 when the account row is gone", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-gone" } });
    findFirst.mockResolvedValue(undefined);
    expect((await GET()).status).toBe(404);
  });
});
