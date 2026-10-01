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

import { POST } from "./route";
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

  it("401 if the session user no longer exists", async () => {
    findFirst.mockResolvedValue(undefined);
    const res = await POST(req(good));
    expect(res.status).toBe(401);
  });
});
