import { describe, expect, it } from "vitest";
import { emptyStateCopy, type EmptyScreen } from "./empty-states";

const screens: EmptyScreen[] = ["items", "brands", "projects", "accounts", "dashboard"];

describe("emptyStateCopy", () => {
  it.each(screens)("%s has a title, one-line body and a primary action", (screen) => {
    const c = emptyStateCopy(screen);
    expect(c.title.length).toBeGreaterThan(0);
    expect(c.body.length).toBeLessThan(140);
    expect(c.primary.href.startsWith("/dashboard/")).toBe(true);
  });

  it("empty catalog leads with CSV import, manual add second", () => {
    const c = emptyStateCopy("items");
    expect(c.primary.href).toBe("/dashboard/import");
    expect(c.secondary?.href).toBe("/dashboard/items/new");
  });

  it("empty projects with no catalog leads with import", () => {
    expect(emptyStateCopy("projects", { hasCatalog: false }).primary.href).toBe("/dashboard/import");
  });

  it("empty projects with a catalog leads with a new project", () => {
    const c = emptyStateCopy("projects", { hasCatalog: true });
    expect(c.primary.href).toBe("/dashboard/projects/new");
    expect(c.secondary).toBeUndefined();
  });

  it("never uses error language or the legacy brand", () => {
    for (const s of screens) {
      const text = JSON.stringify([emptyStateCopy(s), emptyStateCopy(s, { hasCatalog: true })]).toLowerCase();
      expect(text).not.toMatch(/error|fail|invalid|coolertags/);
    }
  });
});
