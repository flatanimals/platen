/**
 * Tenant-scoped storage keys (PRD §7.5).
 *
 * Every object written on behalf of a tenant lives under `tenants/<accountId>/`.
 * Routes that serve stored objects must only serve keys inside the caller's
 * own prefix.
 */

export function tenantPrefix(accountId: string): string {
  if (!accountId || accountId.includes("/") || accountId.includes("..")) {
    throw new Error("Invalid accountId for storage key");
  }
  return `tenants/${accountId}/`;
}

export function tenantStorageKey(accountId: string, ...parts: string[]): string {
  return tenantPrefix(accountId) + parts.join("/");
}

/**
 * True only if `key` is a well-formed key inside `accountId`'s prefix:
 * no empty, "." or ".." segments, no backslashes, no leading slash.
 */
export function isKeyInTenant(key: string, accountId: string | null | undefined): boolean {
  if (!accountId || typeof key !== "string") return false;
  let prefix: string;
  try {
    prefix = tenantPrefix(accountId);
  } catch {
    return false;
  }
  if (!key.startsWith(prefix)) return false;
  if (key.includes("\\")) return false;
  const segments = key.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) return false;
  return segments.length > 2;
}
