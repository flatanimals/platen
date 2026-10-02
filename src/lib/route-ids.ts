/**
 * Path/query ids on API routes are Postgres uuids. A malformed one would make
 * the query throw (22P02) and the route answer 500; it can't match a row, so
 * it is a plain 404. Every id-taking route calls `notFoundForInvalidIds`
 * right after its auth check.
 */
import { NextResponse } from "next/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** A 404 response if any id is not a uuid, otherwise null. */
export function notFoundForInvalidIds(...ids: (string | null | undefined)[]): NextResponse | null {
  return ids.every(isUuid) ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
