import { notFound } from "next/navigation";
import { isUuid } from "@/lib/route-ids";

/**
 * Dashboard [id] pages: a malformed id renders the Next not-found page
 * (404) instead of reaching Postgres and failing the uuid cast with a 500.
 */
export function notFoundUnlessUuid(...ids: string[]): void {
  if (!ids.every(isUuid)) notFound();
}
