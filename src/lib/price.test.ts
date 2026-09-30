import { describe, it, expect } from "vitest";
import { parsePrice } from "./price";

describe("parsePrice (#48)", () => {
  it.each([
    ["$8.00", "8.00"],
    ["8", "8.00"],
    ["8.5", "8.50"],
    ["1,234.50", "1234.50"],
    ["$1,234.50", "1234.50"],
    [" 19.99 ", "19.99"],
    ["$ 8", "8.00"],
    ["0", "0.00"],
    ["007.10", "7.10"],
    ["99999999.99", "99999999.99"],
  ])("accepts %j as %s", (input, expected) => {
    expect(parsePrice(input)).toEqual({ ok: true, value: expected });
  });

  it.each([[""], ["   "], [null], [undefined]])("reports %j as blank (row is skipped, never $0.00)", (input) => {
    const result = parsePrice(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("blank");
  });

  it.each([["-8"], ["-8.00"], ["-$8.00"], ["$-8.00"], ["-1,234.50"]])("rejects negative %j", (input) => {
    const result = parsePrice(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("negative");
  });

  it.each([
    ["abc"],
    ["8abc"],
    ["$"],
    ["8."],
    [".5"],
    ["8.999"],
    ["1,23.00"],
    ["1,2345.00"],
    ["8,00"],
    ["USD 8"],
    ["8 USD"],
    ["1e3"],
    ["NaN"],
    ["Infinity"],
    ["$$8"],
    ["123456789.00"],
    ["334567890124"],
  ])("rejects non-numeric or out-of-range %j", (input) => {
    const result = parsePrice(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid");
  });
});
