import { describe, it, expect } from "vitest";
import { accountNameRefusal, foreignProjectRefusal, SMOKE_PROJECT_PREFIX } from "./smoke-guard";
import { SMOKE_TENANT_NAME } from "./tenant-onboarding";

describe("accountNameRefusal", () => {
  it("accepts the smoke tenant name exactly", () => {
    expect(accountNameRefusal(SMOKE_TENANT_NAME)).toBeNull();
  });

  it("refuses a real tenant, even one with zero projects", () => {
    expect(accountNameRefusal("Acme Market")).toBe("account 'Acme Market' is not the smoke tenant");
  });

  it("refuses near-misses: case, whitespace, prefix", () => {
    expect(accountNameRefusal(SMOKE_TENANT_NAME.toUpperCase())).not.toBeNull();
    expect(accountNameRefusal(` ${SMOKE_TENANT_NAME}`)).not.toBeNull();
    expect(accountNameRefusal(`${SMOKE_TENANT_NAME} `)).not.toBeNull();
    expect(accountNameRefusal("Platen Smoke Test")).not.toBeNull();
  });

  it("refuses a missing or non-string name", () => {
    expect(accountNameRefusal(undefined)).toBe("account '' is not the smoke tenant");
    expect(accountNameRefusal(null)).toBe("account '' is not the smoke tenant");
    expect(accountNameRefusal("")).toBe("account '' is not the smoke tenant");
    expect(accountNameRefusal(42)).toBe("account '42' is not the smoke tenant");
  });
});

describe("foreignProjectRefusal", () => {
  it("accepts no projects and leftover smoke-check projects", () => {
    expect(foreignProjectRefusal("s@x.test", [])).toBeNull();
    expect(foreignProjectRefusal("s@x.test", [{ name: `${SMOKE_PROJECT_PREFIX} 2026-09-30T00:00:00Z` }])).toBeNull();
  });

  it("refuses any non-smoke project", () => {
    expect(
      foreignProjectRefusal("s@x.test", [{ name: "smoke-check old" }, { name: "Fall reset" }, { name: "Endcaps" }])
    ).toBe("s@x.test has 2 non-smoke project(s); refusing to run outside the smoke tenant");
  });
});
