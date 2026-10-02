/**
 * POST /api/auth/signup behind SIGNUP_ENABLED (invite-only soft launch).
 * When off it must answer 403 and never touch the database.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const findFirst = vi.fn();
const insert = vi.fn();
vi.mock("@/db", () => ({
  db: {
    query: { users: { findFirst: (...a: unknown[]) => findFirst(...a) } },
    insert: (...a: unknown[]) => insert(...a),
  },
}));
vi.mock("bcryptjs", () => ({ hash: vi.fn(async () => "hashed") }));
const hitLimit = vi.fn(async () => ({ allowed: true, count: 1, retryAfterSec: 0 }));
vi.mock("@/lib/rate-limit", async (orig) => ({
  ...(await orig<typeof import("@/lib/rate-limit")>()),
  hitLimit: (...a: unknown[]) => (hitLimit as any)(...a),
}));

import { POST } from "./route";

function signupRequest(body: unknown) {
  return new NextRequest("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validBody = {
  email: "new@example.com",
  password: "secret123",
  name: "New Owner",
  accountName: "New Store",
};

describe("POST /api/auth/signup", () => {
  const prev = process.env.SIGNUP_ENABLED;

  beforeEach(() => {
    findFirst.mockReset();
    insert.mockReset();
  });
  afterEach(() => {
    if (prev === undefined) delete process.env.SIGNUP_ENABLED;
    else process.env.SIGNUP_ENABLED = prev;
  });

  it("returns 403 with a clear JSON error and touches no table when SIGNUP_ENABLED=false", async () => {
    process.env.SIGNUP_ENABLED = "false";
    const res = await POST(signupRequest(validBody));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe("signup_disabled");
    expect(json.error).toMatch(/invite-only/i);
    expect(findFirst).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("returns 403 even for an invalid body when off (gate runs first)", async () => {
    process.env.SIGNUP_ENABLED = "false";
    const res = await POST(signupRequest({}));
    expect(res.status).toBe(403);
    expect(insert).not.toHaveBeenCalled();
  });

  it("creates the account and owner when SIGNUP_ENABLED=true", async () => {
    process.env.SIGNUP_ENABLED = "true";
    findFirst.mockResolvedValue(undefined);
    const returning = vi
      .fn()
      .mockResolvedValueOnce([{ id: "acct-1" }])
      .mockResolvedValueOnce([{ id: "user-1", email: validBody.email, name: validBody.name }]);
    insert.mockReturnValue({ values: () => ({ returning }) });

    const res = await POST(signupRequest(validBody));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, user: { id: "user-1" } });
    expect(insert).toHaveBeenCalledTimes(2);
  });

  it("429 when the IP signup bucket is full, before reading the body", async () => {
    process.env.SIGNUP_ENABLED = "true";
    hitLimit.mockResolvedValueOnce({ allowed: false, count: 6, retryAfterSec: 3000 });
    const res = await POST(signupRequest(validBody));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("3000");
    expect(findFirst).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("does not count attempts while signup is off", async () => {
    process.env.SIGNUP_ENABLED = "false";
    hitLimit.mockClear();
    await POST(signupRequest(validBody));
    expect(hitLimit).not.toHaveBeenCalled();
  });

  it("rejects a 7-character password when SIGNUP_ENABLED=true (minimum is 8)", async () => {
    process.env.SIGNUP_ENABLED = "true";
    const res = await POST(signupRequest({ ...validBody, password: "short77" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.details.fieldErrors.password).toEqual(["Password must be at least 8 characters"]);
    expect(insert).not.toHaveBeenCalled();
  });
});
