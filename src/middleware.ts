import { NextResponse, type NextRequest } from "next/server";
import { checkOrigin } from "@/lib/origin-check";

/**
 * Edge middleware, API routes only: refuse cross-origin mutating requests
 * (CSRF). Header checks only, no DB or session work here. See
 * src/lib/origin-check.ts.
 */
export function middleware(request: NextRequest) {
  const decision = checkOrigin({
    method: request.method,
    pathname: request.nextUrl.pathname,
    origin: request.headers.get("origin"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    configuredUrls: [process.env.AUTH_URL, process.env.NEXTAUTH_URL, process.env.APP_URL],
  });
  if (!decision.ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
