import { describe, expect, it } from "vitest";
import { terms } from "./terms";
import { emptyStateCopy } from "./empty-states";

describe("terms (#49)", () => {
  it("retailer skin says Store, never account, door or price book", () => {
    const all = Object.values(terms("retailer")).join(" ").toLowerCase();
    expect(all).toContain("store");
    expect(all).not.toMatch(/account|door|price book/);
  });
  it("defaults to distributor wording", () => {
    expect(terms(undefined).accounts).toBe("Accounts");
    expect(terms("distributor").projectPicker).toBe("Account (retail door)");
  });
  it("both skins define every key", () => {
    expect(Object.keys(terms("retailer")).sort()).toEqual(Object.keys(terms("distributor")).sort());
  });
});

describe("accounts empty state follows the skin (#49)", () => {
  it("retailer says store", () => {
    const c = emptyStateCopy("accounts", { skin: "retailer" });
    expect(`${c.title} ${c.body} ${c.primary.label}`.toLowerCase()).not.toMatch(/account|door/);
  });
});

describe("per-store pricing follows the skin", () => {
  it("only distributors get store pricing", () => {
    expect(terms("distributor").storePricing).toBe(true);
    expect(terms("retailer").storePricing).toBe(false);
  });
});
