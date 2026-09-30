import { describe, it, expect } from "vitest";
import { doorRow, defaultSelection } from "./door-price-row";

const rows = [
  { itemId: "a", isNew: false, hasNoPrice: false },
  { itemId: "b", isNew: false, hasNoPrice: false },
  { itemId: "c", isNew: true, hasNoPrice: false },
  { itemId: "d", isNew: false, hasNoPrice: true },
];

describe("door price rows (#55 §7)", () => {
  it("marks a row door-unchanged when the door has a price", () => {
    expect(doorRow("a", { a: "15.99" }, false)).toEqual({ doorPrice: "15.99", doorUnchanged: true });
  });
  it("leaves a row alone when the door has no price (catalog prints)", () => {
    expect(doorRow("b", { a: "15.99" }, false)).toEqual({ doorPrice: null, doorUnchanged: false });
  });
  it("never marks a new product unchanged", () => {
    expect(doorRow("c", { c: "9.99" }, true).doorUnchanged).toBe(false);
  });
  it("with no account picked, selects every printable row", () => {
    expect(Array.from(defaultSelection(rows, undefined))).toEqual(["a", "b", "c"]);
  });
  it("unchecks door-unchanged rows by default", () => {
    expect(Array.from(defaultSelection(rows, { a: "15.99", c: "9.99" }))).toEqual(["b", "c"]);
  });
});
