"use client";

import { getAllThemes, getThemesByFamily, type TagTheme, type ThemeId } from "@/lib/templates/themes";

interface ThemeSelectorProps {
  selectedId: ThemeId;
  onSelect: (id: ThemeId) => void;
  templateWidthIn?: number;
}

export function ThemeSelector({
  selectedId,
  onSelect,
  templateWidthIn,
}: ThemeSelectorProps) {
  const themes = getAllThemes();

  const isSuitable = (theme: TagTheme) => {
    if (!templateWidthIn || !theme.minRecommendedWidthIn) return true;
    return templateWidthIn >= theme.minRecommendedWidthIn;
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Theme
      </label>
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value as ThemeId)}
        className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      >
        {themes.map((theme) => (
          <option
            key={theme.id}
            value={theme.id}
            disabled={!isSuitable(theme)}
          >
            {theme.name}
            {!isSuitable(theme) ? ` (min ${theme.minRecommendedWidthIn}")` : ""}
            {theme.requiresImage ? " [image]" : ""}
          </option>
        ))}
      </select>
      <p className="text-xs text-gray-500">
        {themes.find((t) => t.id === selectedId)?.description}
      </p>
    </div>
  );
}

export function ThemeSelectorCompact({
  selectedId,
  onSelect,
  templateWidthIn,
}: ThemeSelectorProps) {
  const themes = getAllThemes();

  const isSuitable = (theme: TagTheme) => {
    if (!templateWidthIn || !theme.minRecommendedWidthIn) return true;
    return templateWidthIn >= theme.minRecommendedWidthIn;
  };

  return (
    <select
      value={selectedId}
      onChange={(e) => onSelect(e.target.value as ThemeId)}
      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    >
      {themes.map((theme) => (
        <option
          key={theme.id}
          value={theme.id}
          disabled={!isSuitable(theme)}
        >
          {theme.name}
          {!isSuitable(theme) ? ` (needs ${theme.minRecommendedWidthIn}"+)` : ""}
        </option>
      ))}
    </select>
  );
}

export function ThemeGalleryPicker({
  selectedId,
  onSelect,
  templateWidthIn,
}: ThemeSelectorProps) {
  const legacyThemes = getThemesByFamily("legacy-dna");
  const newThemes = getThemesByFamily("new");

  const isSuitable = (theme: TagTheme) => {
    if (!templateWidthIn || !theme.minRecommendedWidthIn) return true;
    return templateWidthIn >= theme.minRecommendedWidthIn;
  };

  const ThemeCard = ({ theme }: { theme: TagTheme }) => {
    const suitable = isSuitable(theme);
    const selected = theme.id === selectedId;

    return (
      <button
        onClick={() => suitable && onSelect(theme.id)}
        disabled={!suitable}
        className={`
          p-3 rounded-lg border-2 text-left transition-all
          ${selected
            ? "border-blue-500 bg-blue-50"
            : suitable
            ? "border-gray-200 hover:border-gray-300 bg-white"
            : "border-gray-100 bg-gray-50 opacity-50 cursor-not-allowed"
          }
        `}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className={`font-medium text-sm ${selected ? "text-blue-700" : "text-gray-900"}`}>
              {theme.name}
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              {theme.description}
            </div>
          </div>
          {theme.requiresImage && (
            <span className="text-[10px] px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded">
              image
            </span>
          )}
        </div>
        {!suitable && theme.minRecommendedWidthIn && (
          <div className="text-[10px] text-amber-600 mt-1">
            Needs {theme.minRecommendedWidthIn}&quot;+ width
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
          Classic Themes
        </div>
        <div className="grid grid-cols-2 gap-2">
          {legacyThemes.map((theme) => (
            <ThemeCard key={theme.id} theme={theme} />
          ))}
        </div>
      </div>
      <div>
        <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
          New Themes
        </div>
        <div className="grid grid-cols-2 gap-2">
          {newThemes.map((theme) => (
            <ThemeCard key={theme.id} theme={theme} />
          ))}
        </div>
      </div>
    </div>
  );
}
