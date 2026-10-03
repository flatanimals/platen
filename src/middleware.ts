import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { checkOrigin } from "@/lib/origin-check";
import {
  MUST_CHANGE_PASSWORD_CODE,
  MUST_CHANGE_PASSWORD_ERROR,
  SECURE_SESSION_COOKIE,
  SESSION_COOKIE,
  mustChangeBlocks,
  usesSecureSessionCookie,
} from "@/lib/must-change-gate";

/**
 * Edge middleware, API routes only:
 * 1. refuse cross-origin mutating requests (CSRF), see src/lib/origin-check.ts;
 * 2. while the signed-in user still holds a one-time password
 *    (must_change_password), refuse every API route except the ones needed to
 *    change it or sign out, see src/lib/must-change-gate.ts. Reads the session
 *    JWT only; no DB work here.
 */
async function sessionToken(request: NextRequest) {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  const secure = usesSecureSessionCookie(request.cookies.getAll().map((c) => c.name));
  try {
    return await getToken({
      req: request,
      secret,
      secureCookie: secure,
      cookieName: secure ? SECURE_SESSION_COOKIE : SESSION_COOKIE,
    });
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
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

  const pathname = request.nextUrl.pathname;
  if (mustChangeBlocks(pathname, await sessionToken(request))) {
    return NextResponse.json(
      { error: MUST_CHANGE_PASSWORD_ERROR, code: MUST_CHANGE_PASSWORD_CODE },
      { status: 403 }
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
