/**
 * Shared money parser for CSV imports (Shopify and Platen formats).
 *
 * Preview and import both call this, so a row the preview accepts is exactly
 * a row the import can write. The value it returns is a normalized decimal
 * string ("1234.50") that always fits `decimal(10, 2)`.
 *
 * Accepts: "8", "8.5", "8.00", "$8.00", "1,234.50", "$1,234.50".
 * Rejects: blank, negative ("-8", "-$8", "$-8"), non-numeric ("abc", "8abc",
 * "8.", ".5", "1,23.00"), more than 2 decimal places, and values too large
 * for `decimal(10, 2)`.
 *
 * A blank price is reported separately (`reason: "blank"`) because callers
 * treat it differently: the Shopify import skips the row and counts it as
 * "no price" (never $0.00, shopify-catalog-mapping.md §3).
 */

export type PriceParseResult =
  | { ok: true; value: string }
  | { ok: false; reason: "blank" | "negative" | "invalid"; message: string };

/** Largest integer part `decimal(10, 2)` can store (8 digits). */
const MAX_INTEGER_DIGITS = 8;

const MONEY_RE = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

export function parsePrice(input: string | null | undefined): PriceParseResult {
  const text = (input ?? "").trim();
  if (!text) {
    return { ok: false, reason: "blank", message: "Price is blank" };
  }

  let body = text;
  let negative = false;
  if (body.startsWith("-")) {
    negative = true;
    body = body.slice(1).trim();
  } else if (/^\$\s*-/.test(body)) {
    negative = true;
    body = body.replace(/^\$\s*-\s*/, "$");
  }

  const match = MONEY_RE.exec(body);
  if (!match) {
    return { ok: false, reason: "invalid", message: `Price "${text}" is not a valid amount` };
  }
  if (negative) {
    return { ok: false, reason: "negative", message: `Price "${text}" is negative` };
  }

  const integerPart = match[1].replace(/,/g, "").replace(/^0+(?=\d)/, "");
  if (integerPart.length > MAX_INTEGER_DIGITS) {
    return { ok: false, reason: "invalid", message: `Price "${text}" is too large` };
  }
  const fraction = (match[2] ?? "").padEnd(2, "0");

  return { ok: true, value: `${integerPart}.${fraction}` };
}
