import { describe, it, expect } from "vitest";
import { isMustChangeExempt, mustChangeBlocks, usesSecureSessionCookie, MUST_CHANGE_EXEMPT_PATHS } from "./must-change-gate";

const FLAGGED = { id: "u1", mcp: true };

describe("must-change API gate", () => {
  it.each([
    "/api/items",
    "/api/items/6fc75536-7e6c-4a18-bdd4-1c2169a96b14",
    "/api/projects",
    "/api/retails",
    "/api/account",
    "/api/import",
    "/api/auth/signup",
    "/api/account/password-reset",
    "/api/account/passwords",
    "/api/healthz",
    "/api/auth/csrfx",
  ])("blocks %s while the flag is set", (p) => {
    expect(mustChangeBlocks(p, FLAGGED)).toBe(true);
  });

  it.each([
    "/api/account/password",
    "/api/account/password/",
    "/api/auth/csrf",
    "/api/auth/signout",
    "/api/auth/session",
    "/api/auth/signin",
    "/api/auth/signin/credentials",
    "/api/auth/callback/credentials",
    "/api/auth/providers",
    "/api/auth/error",
    "/api/health",
  ])("lets %s through (needed to change the password / sign out / health)", (p) => {
    expect(isMustChangeExempt(p)).toBe(true);
    expect(mustChangeBlocks(p, FLAGGED)).toBe(false);
  });

  it("the exempt list is exactly the documented one", () => {
    expect([...MUST_CHANGE_EXEMPT_PATHS].sort()).toEqual(
      [
        "/api/account/password",
        "/api/auth/callback",
        "/api/auth/csrf",
        "/api/auth/error",
        "/api/auth/providers",
        "/api/auth/session",
        "/api/auth/signin",
        "/api/auth/signout",
        "/api/health",
      ].sort()
    );
  });

  it.each([
    ["no session", null],
    ["flag clear", { id: "u1", mcp: false }],
    ["older token without the claim", { id: "u1" }],
    ["truthy but not true", { id: "u1", mcp: "true" }],
  ])("never blocks with %s", (_l, token) => {
    expect(mustChangeBlocks("/api/items", token as any)).toBe(false);
  });

  it("only applies to /api", () => {
    expect(mustChangeBlocks("/dashboard/items", FLAGGED)).toBe(false);
  });

  it("detects the __Secure- session cookie, including chunked", () => {
    expect(usesSecureSessionCookie(["authjs.session-token"])).toBe(false);
    expect(usesSecureSessionCookie(["__Secure-authjs.session-token"])).toBe(true);
    expect(usesSecureSessionCookie(["x", "__Secure-authjs.session-token.0"])).toBe(true);
  });
});
