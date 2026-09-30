import { describe, it, expect } from "vitest";
import { tenantPrefix, tenantStorageKey, isKeyInTenant } from "./keys";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

describe("tenant storage keys", () => {
  it("namespaces keys under tenants/<accountId>/", () => {
    expect(tenantPrefix(A)).toBe(`tenants/${A}/`);
    expect(tenantStorageKey(A, "pdfs", "p1", "j1", "tags.pdf")).toBe(
      `tenants/${A}/pdfs/p1/j1/tags.pdf`
    );
  });

  it("rejects an invalid accountId", () => {
    expect(() => tenantPrefix("")).toThrow();
    expect(() => tenantPrefix("a/b")).toThrow();
    expect(() => tenantPrefix("..")).toThrow();
  });

  it("accepts only keys inside the caller's own prefix", () => {
    const key = tenantStorageKey(A, "pdfs", "p1", "j1", "tags.pdf");
    expect(isKeyInTenant(key, A)).toBe(true);
    expect(isKeyInTenant(key, B)).toBe(false);
    expect(isKeyInTenant(key, undefined)).toBe(false);
    expect(isKeyInTenant(key, null)).toBe(false);
  });

  it("rejects legacy/unprefixed and traversal keys", () => {
    expect(isKeyInTenant(`pdfs/${A}/p1/j1/tags.pdf`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}/../${B}/pdfs/x.pdf`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}/./x.pdf`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}//x.pdf`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}/x\\..\\y.pdf`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}/`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}`, A)).toBe(false);
    expect(isKeyInTenant(`tenants/${A}x/file.pdf`, A)).toBe(false);
  });
});
