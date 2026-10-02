/**
 * Shared validation for the PDF query params (?template, ?theme, ?colorPreset)
 * used by the sync and async PDF routes. Every id must be a known registry
 * key, so only safe slug-like values ever reach rendering, the job queue or
 * the Content-Disposition filename.
 */
import { getTemplate, DEFAULT_TEMPLATE_ID, type ShelfTemplate } from "./registry";
import {
  getTheme,
  isColorPresetId,
  COLOR_PRESETS,
  DEFAULT_THEME_ID,
  type ThemeId,
  type TagTheme,
  type ColorPresetId,
  type ColorPreset,
} from "./themes";

export type PdfParams = {
  templateId: string;
  themeId: ThemeId;
  colorPresetId: ColorPresetId;
  template: ShelfTemplate;
  theme: TagTheme;
  colorPreset: ColorPreset;
};

export type PdfParamsResult = ({ ok: true } & PdfParams) | { ok: false; error: string };

/** Short, printable echo of a bad value for the error message. */
function show(v: string): string {
  return v.slice(0, 64).replace(/[^\x20-\x7e]/g, "?");
}

export function parsePdfParams(searchParams: URLSearchParams): PdfParamsResult {
  const templateId = searchParams.get("template") ?? DEFAULT_TEMPLATE_ID;
  const themeId = searchParams.get("theme") ?? DEFAULT_THEME_ID;
  const colorPresetId = searchParams.get("colorPreset") ?? "default";

  const template = getTemplate(templateId);
  if (!template) return { ok: false, error: `Invalid template: ${show(templateId)}` };
  const theme = getTheme(themeId);
  if (!theme) return { ok: false, error: `Invalid theme: ${show(themeId)}` };
  if (!isColorPresetId(colorPresetId)) {
    return { ok: false, error: `Invalid color preset: ${show(colorPresetId)}` };
  }
  return {
    ok: true,
    templateId,
    themeId: themeId as ThemeId,
    colorPresetId,
    template,
    theme,
    colorPreset: COLOR_PRESETS[colorPresetId],
  };
}
