import { describe, expect, it } from "vitest";
import { DEFAULT_SUPPORT_EMAIL, formatEt, reportBody, reportMailto, reportSubject } from "./report-problem";

const base = {
  tenantName: "Valley Beverage Distributors",
  accountId: "acc-1",
  userEmail: "owner@valley.test",
  page: "/dashboard/import",
  lastImport: null,
};

describe("report a problem", () => {
  it("defaults to support@goplaten.com", () => {
    expect(reportMailto(base).startsWith(`mailto:${DEFAULT_SUPPORT_EMAIL}?`)).toBe(true);
    expect(reportMailto({ ...base, supportEmail: "  " }).startsWith(`mailto:${DEFAULT_SUPPORT_EMAIL}?`)).toBe(true);
  });

  it("uses SUPPORT_EMAIL when set", () => {
    expect(reportMailto({ ...base, supportEmail: "help@example.test" }).startsWith("mailto:help@example.test?")).toBe(true);
  });

  it("names the tenant in the subject", () => {
    expect(reportSubject("Trendy Threads")).toBe("Problem report: Trendy Threads");
    expect(reportSubject(null)).toBe("Problem report");
  });

  it("includes tenant, user and page, and says when there is no import", () => {
    const body = reportBody(base);
    expect(body).toContain("Tenant: Valley Beverage Distributors (acc-1)");
    expect(body).toContain("User: owner@valley.test");
    expect(body).toContain("Page: /dashboard/import");
    expect(body).toContain("Last import: none");
  });

  it("includes the last import in ET", () => {
    const createdAt = new Date("2026-10-01T01:21:00Z"); // 9:21 PM ET on Sep 30
    const body = reportBody({
      ...base,
      lastImport: { id: "imp-9", fileName: "prices.csv", format: "shopify", createdAt, itemsCreated: 2, itemsUpdated: 5, pricesChanged: 3 },
    });
    expect(body).toContain("Last import: prices.csv (shopify), " + formatEt(createdAt));
    expect(formatEt(createdAt)).toContain("Sep 30");
    expect(body).toContain("Import result: 2 new, 5 updated, 3 prices changed");
    expect(body).toContain("Import id: imp-9");
  });

  it("encodes spaces and newlines so mail apps keep the layout", () => {
    const url = reportMailto(base);
    expect(url).not.toMatch(/ /);
    expect(url).toContain("%0A");
    expect(decodeURIComponent(url.split("body=")[1])).toBe(reportBody(base));
  });
});
