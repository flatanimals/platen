/**
 * CSRF defence for mutating API routes (src/middleware.ts).
 *
 * A browser always sends `Origin` on a cross-site POST/PUT/PATCH/DELETE, and
 * modern browsers also send `Sec-Fetch-Site`. We refuse when either says the
 * request came from another site. A request with neither header is not from a
 * browser page (curl, scripts/smoke-prod.ts, server-to-server), so there is no
 * ambient cookie to abuse and it is allowed; the route's own auth still applies.
 *
 * Session cookies are already SameSite=Lax (Auth.js default); this is the
 * second layer, and it also covers same-site-but-cross-origin subdomains.
 */

export const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Paths that must accept cross-origin POSTs (third-party webhooks). None today. */
export const ORIGIN_EXEMPT_PREFIXES: string[] = [];

export interface OriginCheckInput {
  method: string;
  pathname: string;
  origin: string | null;
  secFetchSite: string | null;
  host: string | null;
  forwardedHost: string | null;
  /** AUTH_URL / NEXTAUTH_URL / APP_URL, if set. */
  configuredUrls: (string | undefined)[];
}

export type OriginDecision = { ok: true } | { ok: false; reason: string };

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

export function checkOrigin(i: OriginCheckInput): OriginDecision {
  if (!MUTATING_METHODS.has(i.method.toUpperCase())) return { ok: true };
  if (ORIGIN_EXEMPT_PREFIXES.some((p) => i.pathname.startsWith(p))) return { ok: true };

  const site = i.secFetchSite?.toLowerCase() ?? null;
  if (site === "cross-site") return { ok: false, reason: "cross-site request" };

  if (i.origin === null) {
    // No Origin: either a non-browser client (allowed) or an old browser that
    // still sent Sec-Fetch-Site (same-origin/same-site/none are fine here).
    return { ok: true };
  }
  if (i.origin === "null") return { ok: false, reason: "opaque origin" };

  const originHost = hostOf(i.origin);
  if (!originHost) return { ok: false, reason: "malformed origin" };

  const allowed = new Set<string>();
  for (const h of [i.host, i.forwardedHost?.split(",")[0]]) {
    if (h && h.trim()) allowed.add(h.trim().toLowerCase());
  }
  for (const u of i.configuredUrls) {
    const h = u ? hostOf(u) : null;
    if (h) allowed.add(h);
  }
  if (allowed.has(originHost)) return { ok: true };
  return { ok: false, reason: `origin ${originHost} not allowed` };
}
