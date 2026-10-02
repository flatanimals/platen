import { describe, it, expect } from "vitest";
import { getTemplate, getTemplateIds } from "./registry";
import { getTheme, getThemeIds, getColorPreset, isColorPresetId, COLOR_PRESETS, type ColorPresetId } from "./themes";
import { parsePdfParams } from "./pdf-params";

const PROTO_KEYS = ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf", "__defineGetter__"];
const qs = (s: string) => new URLSearchParams(s);

describe("registry lookups only accept own keys", () => {
  it.each(PROTO_KEYS)("getTemplate(%s) is undefined", (k) => expect(getTemplate(k)).toBeUndefined());
  it.each(PROTO_KEYS)("getTheme(%s) is undefined", (k) => expect(getTheme(k)).toBeUndefined());
  it.each(PROTO_KEYS)("isColorPresetId(%s) is false and getColorPreset falls back to default", (k) => {
    expect(isColorPresetId(k)).toBe(false);
    expect(getColorPreset(k as ColorPresetId)).toBe(COLOR_PRESETS.default);
  });

  it("every real id still resolves", () => {
    for (const id of getTemplateIds()) expect(getTemplate(id)?.id).toBe(id);
    for (const id of getThemeIds()) expect(getTheme(id)?.id).toBe(id);
    for (const id of Object.keys(COLOR_PRESETS)) expect(isColorPresetId(id)).toBe(true);
  });
});

describe("parsePdfParams", () => {
  it("defaults", () => {
    const r = parsePdfParams(qs(""));
    expect(r).toMatchObject({ ok: true, templateId: "shelf-300", themeId: "standard-split", colorPresetId: "default" });
  });

  it("accepts known ids", () => {
    const r = parsePdfParams(qs("template=shelf-300&theme=standard-split&colorPreset=sale-red"));
    expect(r.ok && r.colorPreset).toBe(COLOR_PRESETS["sale-red"]);
  });

  it.each([
    ["template=__proto__", "Invalid template: __proto__"],
    ["template=constructor", "Invalid template: constructor"],
    ["theme=toString", "Invalid theme: toString"],
    ["theme=__proto__", "Invalid theme: __proto__"],
    ["colorPreset=nope", "Invalid color preset: nope"],
    ["colorPreset=constructor", "Invalid color preset: constructor"],
    ['colorPreset=a"; filename=evil.html; x="', 'Invalid color preset: a"; filename=evil.html; x="'],
  ])("%s is rejected", (q, error) => {
    expect(parsePdfParams(qs(q))).toEqual({ ok: false, error });
  });

  it("error echo is bounded and printable", () => {
    const r = parsePdfParams(qs(`theme=${"x".repeat(500)}%0d%0a`));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.length).toBeLessThan(100);
      expect(r.error).not.toMatch(/[\r\n]/);
    }
  });
});
