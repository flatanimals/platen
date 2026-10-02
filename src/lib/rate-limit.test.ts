import { describe, it, expect, vi } from "vitest";
vi.mock("@/db", () => ({ db: {} }));
import { RULES, clientIp, evaluate, limitKey } from "./rate-limit";

const rule = { bucket: "t", limit: 3, windowSec: 60 };
const t0 = new Date("2026-10-02T12:00:00Z");
const at = (s: number) => new Date(t0.getTime() + s * 1000);

describe("evaluate", () => {
  it("empty bucket is allowed", () => {
    expect(evaluate(rule, null, t0)).toEqual({ allowed: true, count: 0, retryAfterSec: 0 });
  });
  it("allows until the limit, then refuses with time left in the window", () => {
    expect(evaluate(rule, { count: 2, windowStart: t0 }, at(10)).allowed).toBe(true);
    const full = evaluate(rule, { count: 3, windowStart: t0 }, at(10));
    expect(full.allowed).toBe(false);
    expect(full.retryAfterSec).toBe(50);
  });
  it("an expired window is empty again", () => {
    expect(evaluate(rule, { count: 99, windowStart: t0 }, at(60))).toEqual({ allowed: true, count: 0, retryAfterSec: 0 });
  });
});

describe("limitKey", () => {
  it("hashes (no raw email/IP stored), case- and space-insensitive, per bucket", () => {
    const k = limitKey(RULES.signInFailEmail, " Owner@Shop.example ");
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(k).not.toContain("owner");
    expect(k).toBe(limitKey(RULES.signInFailEmail, "owner@shop.example"));
    expect(k).not.toBe(limitKey(RULES.passwordFailUser, "owner@shop.example"));
  });
});

describe("clientIp", () => {
  it("prefers Fly-Client-IP, then the first X-Forwarded-For hop, then X-Real-IP", () => {
    expect(clientIp(new Headers({ "fly-client-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers({ "x-forwarded-for": "2.2.2.2, 10.0.0.1" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers({ "x-real-ip": "3.3.3.3" }))).toBe("3.3.3.3");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("RULES", () => {
  it("keeps sign-in lockout loose enough for normal use (failures only, >= 10 per email)", () => {
    expect(RULES.signInFailEmail.limit).toBeGreaterThanOrEqual(10);
    expect(RULES.passwordFailUser.limit).toBe(5);
  });
});
