/**
 * API gate for users.must_change_password (one-time password from
 * tenant:create). While the flag is set, every /api route answers 403
 * { code: "must_change_password" } except what is needed to change the
 * password, sign out (or back in) and the health check. Enforced in
 * src/middleware.ts from the session JWT, whose `mcp` claim is refreshed
 * from the DB in the Auth.js jwt callback (src/lib/auth.ts).
 *
 * Edge-safe: no DB, no Node APIs.
 */

export const MUST_CHANGE_PASSWORD_CODE = "must_change_password";
export const MUST_CHANGE_PASSWORD_ERROR =
  "Choose your own password before using the API. Change it at /dashboard (POST /api/account/password).";

/**
 * Exact paths (and their sub-paths) that stay open while the flag is set.
 * - /api/account/password: the change itself.
 * - /api/auth/csrf, /signout: sign out (the CSRF token is part of sign-out).
 * - /api/auth/session: the Auth.js client reads it; only the caller's own identity.
 * - /api/auth/signin, /callback, /providers, /error: signing in again (as the
 *   same user it grants nothing new; without it a stale cookie could block
 *   signing in at all).
 * - /api/health: uptime checks.
 * Not exempt: /api/auth/signup and every data route.
 */
export const MUST_CHANGE_EXEMPT_PATHS = [
  "/api/account/password",
  "/api/auth/csrf",
  "/api/auth/signout",
  "/api/auth/session",
  "/api/auth/signin",
  "/api/auth/callback",
  "/api/auth/providers",
  "/api/auth/error",
  "/api/health",
] as const;

export function isMustChangeExempt(pathname: string): boolean {
  // Normalise a trailing slash; match whole path segments only, so
  // /api/account/password-reset or /api/healthz are NOT exempt.
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return MUST_CHANGE_EXEMPT_PATHS.some((e) => p === e || p.startsWith(`${e}/`));
}

/** True when this request must be refused with 403 must_change_password. */
export function mustChangeBlocks(pathname: string, token: Record<string, unknown> | null | undefined): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (token?.mcp !== true) return false;
  return !isMustChangeExempt(pathname);
}

/** Auth.js session cookie name: the __Secure- variant is used over https. */
export const SESSION_COOKIE = "authjs.session-token";
export const SECURE_SESSION_COOKIE = "__Secure-authjs.session-token";

export function usesSecureSessionCookie(cookieNames: string[]): boolean {
  for (const n of cookieNames) {
    if (n === SECURE_SESSION_COOKIE || n.startsWith(`${SECURE_SESSION_COOKIE}.`)) return true;
  }
  return false;
}
