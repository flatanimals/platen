import { describe, it, expect } from "vitest";
import { changedLine, printTheseLabel, uniqueProjectName } from "./import-result";

describe("changedLine (#55)", () => {
  it("adds the new count when there are new items", () => {
    expect(changedLine({ created: 3, pricesChanged: 5 })).toBe("5 prices changed · 3 new");
  });
  it("omits it when nothing is new", () => {
    expect(changedLine({ created: 0, pricesChanged: 2 })).toBe("2 prices changed");
  });
  it("uses the singular for one change", () => {
    expect(changedLine({ created: 1, pricesChanged: 1 })).toBe("1 price changed · 1 new");
  });
  it("labels the print button by count", () => {
    expect(printTheseLabel(1)).toBe("Print this 1");
    expect(printTheseLabel(3)).toBe("Print these 3");
  });
  it("reads zero changed with only new items", () => {
    expect(changedLine({ created: 4 })).toBe("4 new products");
    expect(changedLine({ created: 1, pricesChanged: 0 })).toBe("1 new product");
  });
});

describe("uniqueProjectName", () => {
  it("keeps the base name when it is free", () => {
    expect(uniqueProjectName("Changed prices · Sep 30", ["Other"])).toBe("Changed prices · Sep 30");
  });
  it("adds (2), then the next free number", () => {
    const base = "Changed prices · Sep 30";
    expect(uniqueProjectName(base, [base])).toBe(`${base} (2)`);
    expect(uniqueProjectName(base, [base, `${base} (2)`, `${base} (3)`])).toBe(`${base} (4)`);
  });
});
