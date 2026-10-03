/**
 * src/middleware.ts end to end with real Auth.js JWTs: CSRF first, then the
 * must_change_password gate.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { middleware } from "./middleware";

const SECRET = "middleware-test-secret";
beforeAll(() => {
  process.env.AUTH_SECRET = SECRET;
});

async function cookieFor(claims: Record<string, unknown>, secure = false) {
  const name = secure ? "__Secure-authjs.session-token" : "authjs.session-token";
  const value = await encode({ token: { sub: "u1", id: "u1", ...claims }, secret: SECRET, salt: name });
  return `${name}=${value}`;
}

function req(path: string, init: { method?: string; cookie?: string; origin?: string } = {}) {
  const headers: Record<string, string> = { host: "localhost:3000" };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.origin) headers.origin = init.origin;
  return new NextRequest(`http://localhost:3000${path}`, { method: init.method ?? "GET", headers });
}

const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("middleware: must_change_password gate", () => {
  it("403 must_change_password on data routes while flagged", async () => {
    const cookie = await cookieFor({ mcp: true });
    for (const [method, path] of [
      ["GET", "/api/items"],
      ["POST", "/api/projects"],
      ["DELETE", "/api/brands/6fc75536-7e6c-4a18-bdd4-1c2169a96b14"],
      ["GET", "/api/account"],
      ["POST", "/api/auth/signup"],
    ]) {
      const res = await middleware(req(path, { method, cookie }));
      expect(res.status, `${method} ${path}`).toBe(403);
      expect((await res.json()).code).toBe("must_change_password");
    }
  });

  it("the secure (https) cookie is gated too", async () => {
    const res = await middleware(req("/api/items", { cookie: await cookieFor({ mcp: true }, true) }));
    expect(res.status).toBe(403);
  });

  it("change password, sign out and health stay open while flagged", async () => {
    const cookie = await cookieFor({ mcp: true });
    for (const [method, path] of [
      ["POST", "/api/account/password"],
      ["GET", "/api/auth/csrf"],
      ["POST", "/api/auth/signout"],
      ["GET", "/api/auth/session"],
      ["GET", "/api/health"],
    ]) {
      expect(passes(await middleware(req(path, { method, cookie }))), `${method} ${path}`).toBe(true);
    }
  });

  it("no gate once the flag is cleared, without a session, or with a forged token", async () => {
    expect(passes(await middleware(req("/api/items", { cookie: await cookieFor({ mcp: false }) })))).toBe(true);
    expect(passes(await middleware(req("/api/items")))).toBe(true);
    // A token signed with another secret doesn't decode: no claim, so the
    // gate doesn't apply (the route's own auth() rejects it anyway).
    const forged = `authjs.session-token=${await encode({ token: { id: "u1", mcp: true }, secret: "other", salt: "authjs.session-token" })}`;
    expect(passes(await middleware(req("/api/items", { cookie: forged })))).toBe(true);
  });

  it("the CSRF check still runs first", async () => {
    const res = await middleware(
      req("/api/account/password", { method: "POST", origin: "https://evil.example", cookie: await cookieFor({ mcp: true }) })
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
  });
});
