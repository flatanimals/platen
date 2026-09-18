/**
 * Theme Registry for Platen shelf tags
 *
 * Themes are orthogonal to shelf templates (size/N-up keys).
 * A theme defines in-cell composition: hierarchy, bands, image slots, promo treatment.
 * The sheet grid is 100% from ShelfTemplate; themes only affect cell rendering.
 *
 * Product name: Platen only — no CoolerTags branding.
 * Note: "cooler-edge" is a layout name referring to cooler-door edge band treatment.
 */

export type ThemeId =
  | "standard-split"
  | "price-hero"
  | "image-strip"
  | "promo-flood"
  | "brand-forward"
  | "stack-rail"
  | "pack-count"
  | "cooler-edge"
  | "dual-band"
  | "photo-plate";

export type ThemeFamily = "legacy-dna" | "new";

export type ThemeLayout =
  | "split"
  | "price-hero"
  | "image-strip"
  | "promo"
  | "brand"
  | "stack"
  | "pack"
  | "edge"
  | "dual-band"
  | "photo";

export interface TagColorTokens {
  background: string;
  foreground: string;
  accent: string;
}

export interface TagTheme {
  id: ThemeId;
  version: string;
  name: string;
  description: string;
  family: ThemeFamily;
  layout: ThemeLayout;
  requiresImage?: boolean;
  minRecommendedWidthIn?: number;
  defaultColors: TagColorTokens;
}

export const DEFAULT_COLORS: TagColorTokens = {
  background: "#ffffff",
  foreground: "#000000",
  accent: "#1a56db",
};

export const TAG_THEMES: Record<ThemeId, TagTheme> = {
  "standard-split": {
    id: "standard-split",
    version: "1.0.0",
    name: "Standard Split",
    description: "Classic Brand / Package / Price stack layout",
    family: "legacy-dna",
    layout: "split",
    defaultColors: DEFAULT_COLORS,
  },
  "price-hero": {
    id: "price-hero",
    version: "1.0.0",
    name: "Price Hero",
    description: "Large price emphasis with compact brand/package",
    family: "legacy-dna",
    layout: "price-hero",
    minRecommendedWidthIn: 3.0,
    defaultColors: DEFAULT_COLORS,
  },
  "image-strip": {
    id: "image-strip",
    version: "1.0.0",
    name: "Image Strip",
    description: "Product image strip with brand and price",
    family: "legacy-dna",
    layout: "image-strip",
    requiresImage: true,
    minRecommendedWidthIn: 3.25,
    defaultColors: DEFAULT_COLORS,
  },
  "promo-flood": {
    id: "promo-flood",
    version: "1.0.0",
    name: "Promo Flood",
    description: "Background accent flood for promotional items",
    family: "legacy-dna",
    layout: "promo",
    defaultColors: {
      background: "#fef3c7",
      foreground: "#000000",
      accent: "#d97706",
    },
  },
  "brand-forward": {
    id: "brand-forward",
    version: "1.0.0",
    name: "Brand Forward",
    description: "Brand-weighted typography hierarchy",
    family: "legacy-dna",
    layout: "brand",
    minRecommendedWidthIn: 2.5,
    defaultColors: DEFAULT_COLORS,
  },
  "stack-rail": {
    id: "stack-rail",
    version: "1.0.0",
    name: "Stack Rail",
    description: "Vertical rail with stacked fields",
    family: "new",
    layout: "stack",
    defaultColors: {
      ...DEFAULT_COLORS,
      accent: "#059669",
    },
  },
  "pack-count": {
    id: "pack-count",
    version: "1.0.0",
    name: "Pack Count",
    description: "Package quantity callout badge",
    family: "new",
    layout: "pack",
    minRecommendedWidthIn: 3.0,
    defaultColors: DEFAULT_COLORS,
  },
  "cooler-edge": {
    id: "cooler-edge",
    version: "1.0.0",
    name: "Cooler Edge",
    description: "Edge band treatment for cooler door displays",
    family: "new",
    layout: "edge",
    defaultColors: {
      ...DEFAULT_COLORS,
      accent: "#2563eb",
    },
  },
  "dual-band": {
    id: "dual-band",
    version: "1.0.0",
    name: "Dual Band",
    description: "Two horizontal bands with accent strip",
    family: "new",
    layout: "dual-band",
    minRecommendedWidthIn: 3.0,
    defaultColors: {
      ...DEFAULT_COLORS,
      accent: "#7c3aed",
    },
  },
  "photo-plate": {
    id: "photo-plate",
    version: "1.0.0",
    name: "Photo Plate",
    description: "Photo-forward layout with product image",
    family: "new",
    layout: "photo",
    requiresImage: true,
    minRecommendedWidthIn: 3.25,
    defaultColors: DEFAULT_COLORS,
  },
};

export const DEFAULT_THEME_ID: ThemeId = "standard-split";

export function getTheme(id: string): TagTheme | undefined {
  return TAG_THEMES[id as ThemeId];
}

export function getDefaultTheme(): TagTheme {
  return TAG_THEMES[DEFAULT_THEME_ID];
}

export function getAllThemes(): TagTheme[] {
  return Object.values(TAG_THEMES);
}

export function getThemeIds(): ThemeId[] {
  return Object.keys(TAG_THEMES) as ThemeId[];
}

export function getThemesByFamily(family: ThemeFamily): TagTheme[] {
  return getAllThemes().filter((t) => t.family === family);
}

export function isThemeSuitableForWidth(
  themeId: ThemeId,
  widthIn: number
): boolean {
  const theme = TAG_THEMES[themeId];
  if (!theme) return false;
  if (!theme.minRecommendedWidthIn) return true;
  return widthIn >= theme.minRecommendedWidthIn;
}

export function mergeColors(
  defaults: TagColorTokens,
  overrides?: Partial<TagColorTokens>
): TagColorTokens {
  return {
    background: overrides?.background ?? defaults.background,
    foreground: overrides?.foreground ?? defaults.foreground,
    accent: overrides?.accent ?? defaults.accent,
  };
}
