/**
 * Guard rails for scripts/smoke-prod.ts (`npm run smoke`). Pure functions, so
 * the "is this really the smoke tenant?" decision is unit tested without HTTP.
 *
 * The smoke run writes a project, a pdf.render job row and a stored PDF. It
 * must only ever do that in the dedicated smoke tenant, never a real one.
 */
import { SMOKE_TENANT_NAME } from "./tenant-onboarding";

/** Prefix of the throwaway projects the smoke run creates (and deletes). */
export const SMOKE_PROJECT_PREFIX = "smoke-check";

/**
 * Guard 1: the signed-in session's account name must be exactly the smoke
 * tenant's name. Returns the refusal reason, or null when it's the smoke tenant.
 * A freshly onboarded real tenant with zero projects is refused here.
 */
export function accountNameRefusal(accountName: unknown): string | null {
  if (typeof accountName === "string" && accountName === SMOKE_TENANT_NAME) return null;
  const shown = typeof accountName === "string" ? accountName : String(accountName ?? "");
  return `account '${shown}' is not the smoke tenant`;
}

/**
 * Guard 2 (kept as a second check): the smoke tenant holds no real work, so any
 * project not named smoke-check… means this is not the smoke tenant.
 */
export function foreignProjectRefusal(email: string, projects: { name: string }[]): string | null {
  const foreign = projects.filter((p) => !p.name.startsWith(SMOKE_PROJECT_PREFIX));
  if (foreign.length === 0) return null;
  return `${email} has ${foreign.length} non-smoke project(s); refusing to run outside the smoke tenant`;
}
