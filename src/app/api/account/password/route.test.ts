import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { hashSync, compareSync } from "bcryptjs";

const authMock = vi.fn();
const updateSession = vi.fn();
const findFirst = vi.fn();
const setMock = vi.fn();
const whereMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: (...a: unknown[]) => authMock(...a),
  unstable_update: (...a: unknown[]) => updateSession(...a),
}));
vi.mock("@/db", () => ({
  db: {
    query: { users: { findFirst: (...a: unknown[]) => findFirst(...a) } },
    update: () => ({
      set: (v: unknown) => {
        setMock(v);
        return { where: (...a: unknown[]) => whereMock(...a) };
      },
    }),
  },
}));

const hitLimit = vi.fn();
const peekLimit = vi.fn();
vi.mock("@/lib/rate-limit", async (orig) => {
  const real = await orig<typeof import("@/lib/rate-limit")>();
  return {
    ...real,
    hitLimit: (...a: unknown[]) => hitLimit(...a),
    peekLimit: (...a: unknown[]) => peekLimit(...a),
  };
});

import { POST } from "./route";
import { RULES, RATE_LIMITED_ERROR } from "@/lib/rate-limit";
import { passwordFingerprint, verifyPasswordChangeProof, WRONG_CURRENT_PASSWORD } from "@/lib/password";

const CURRENT = "demo123";
// cost 4 keeps the test fast; the route itself always hashes with cost 12
const currentHash = hashSync(CURRENT, 4);

const req = (body: unknown) =>
  new NextRequest("http://localhost/api/account/password", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const good = { currentPassword: CURRENT, newPassword: "brand-new-pw", confirmPassword: "brand-new-pw" };

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret";
});

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-1" } });
  findFirst.mockResolvedValue({ id: "u1", passwordHash: currentHash });
  whereMock.mockResolvedValue(undefined);
  updateSession.mockResolvedValue({});
  hitLimit.mockResolvedValue({ allowed: true, count: 1, retryAfterSec: 0 });
  peekLimit.mockResolvedValue({ allowed: true, count: 0, retryAfterSec: 0 });
});

describe("POST /api/account/password", () => {
  it("401 without a session, nothing read or written", async () => {
    authMock.mockResolvedValue(null);
    const res = await POST(req(good));
    expect(res.status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
    expect(setMock).not.toHaveBeenCalled();
  });

  it("400 with field errors for invalid input", async () => {
    const res = await POST(req({ ...good, confirmPassword: "nope-nope" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.fieldErrors.confirmPassword).toEqual(["Passwords do not match"]);
    expect(setMock).not.toHaveBeenCalled();
  });

  it("400 for a malformed body", async () => {
    const res = await POST(req("{not json"));
    expect(res.status).toBe(400);
  });

  it("generic error on a wrong current password, nothing written", async () => {
    const res = await POST(req({ ...good, currentPassword: "wrong-one" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ error: WRONG_CURRENT_PASSWORD });
    expect(setMock).not.toHaveBeenCalled();
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("stores a bcrypt (cost 12) hash of the new password and re-issues this session", async () => {
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    expect(setMock).toHaveBeenCalledTimes(1);
    const { passwordHash, updatedAt } = setMock.mock.calls[0][0];
    expect(passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(compareSync("brand-new-pw", passwordHash)).toBe(true);
    expect(compareSync(CURRENT, passwordHash)).toBe(false);
    expect(updatedAt).toBeInstanceOf(Date);

    expect(updateSession).toHaveBeenCalledTimes(1);
    const proof = updateSession.mock.calls[0][0].passwordChangeProof;
    expect(verifyPasswordChangeProof("u1", passwordFingerprint(passwordHash), proof)).toBe(true);
  });

  it("still succeeds (asks to sign in again) if the session re-issue fails", async () => {
    updateSession.mockRejectedValue(new Error("boom"));
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, reauthenticate: true });
    expect(setMock).toHaveBeenCalledTimes(1);
  });

  it("clears must_change_password on success (one-time password replaced)", async () => {
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(setMock.mock.calls[0][0].mustChangePassword).toBe(false);
  });

  it("429 with Retry-After when the IP bucket is full, nothing read or written", async () => {
    hitLimit.mockResolvedValue({ allowed: false, count: 21, retryAfterSec: 120 });
    const res = await POST(req(good));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(await res.json()).toEqual({ error: RATE_LIMITED_ERROR });
    expect(findFirst).not.toHaveBeenCalled();
    expect(setMock).not.toHaveBeenCalled();
  });

  it("429 after too many wrong current passwords for this user", async () => {
    peekLimit.mockResolvedValue({ allowed: false, count: 5, retryAfterSec: 600 });
    const res = await POST(req(good));
    expect(res.status).toBe(429);
    expect(peekLimit).toHaveBeenCalledWith(RULES.passwordFailUser, "u1");
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("counts a wrong current password against the user, not a right one", async () => {
    await POST(req({ ...good, currentPassword: "wrong-one" }));
    expect(hitLimit).toHaveBeenCalledWith(RULES.passwordFailUser, "u1");
    hitLimit.mockClear();
    await POST(req(good));
    expect(hitLimit).not.toHaveBeenCalledWith(RULES.passwordFailUser, expect.anything());
  });

  it("401 if the session user no longer exists", async () => {
    findFirst.mockResolvedValue(undefined);
    const res = await POST(req(good));
    expect(res.status).toBe(401);
  });
});
