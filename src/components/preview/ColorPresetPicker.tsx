"use client";

import {
  getAllColorPresets,
  getColorPreset,
  type ColorPresetId,
  type ColorPreset,
} from "@/lib/templates/themes";

interface ColorPresetPickerProps {
  selectedId: ColorPresetId;
  onSelect: (id: ColorPresetId) => void;
  compact?: boolean;
}

export function ColorPresetPicker({
  selectedId,
  onSelect,
  compact = false,
}: ColorPresetPickerProps) {
  const presets = getAllColorPresets();

  if (compact) {
    return (
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value as ColorPresetId)}
        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      >
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.name}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Color Preset
      </label>
      <div className="grid grid-cols-2 gap-2">
        {presets.map((preset) => (
          <ColorPresetCard
            key={preset.id}
            preset={preset}
            selected={preset.id === selectedId}
            onSelect={() => onSelect(preset.id)}
          />
        ))}
      </div>
    </div>
  );
}

interface ColorPresetCardProps {
  preset: ColorPreset;
  selected: boolean;
  onSelect: () => void;
}

function ColorPresetCard({ preset, selected, onSelect }: ColorPresetCardProps) {
  return (
    <button
      onClick={onSelect}
      className={`
        p-2 rounded-lg border-2 text-left transition-all
        ${selected
          ? "border-blue-500 bg-blue-50"
          : "border-gray-200 hover:border-gray-300 bg-white"
        }
      `}
    >
      <div className="flex items-center gap-2">
        <div className="flex gap-0.5">
          <div
            className="w-4 h-4 rounded-sm border border-gray-300"
            style={{ backgroundColor: preset.colors.background }}
            title="Background"
          />
          <div
            className="w-4 h-4 rounded-sm border border-gray-300"
            style={{ backgroundColor: preset.colors.foreground }}
            title="Foreground"
          />
          <div
            className="w-4 h-4 rounded-sm border border-gray-300"
            style={{ backgroundColor: preset.colors.accent }}
            title="Accent"
          />
        </div>
        <span className={`text-xs font-medium ${selected ? "text-blue-700" : "text-gray-700"}`}>
          {preset.name}
        </span>
      </div>
    </button>
  );
}

interface ColorSwatchPreviewProps {
  presetId: ColorPresetId;
  size?: "sm" | "md";
}

export function ColorSwatchPreview({ presetId, size = "sm" }: ColorSwatchPreviewProps) {
  const preset = getColorPreset(presetId);
  const sizeClass = size === "sm" ? "w-3 h-3" : "w-4 h-4";

  return (
    <div className="flex gap-0.5" title={preset.name}>
      <div
        className={`${sizeClass} rounded-sm border border-gray-300`}
        style={{ backgroundColor: preset.colors.background }}
      />
      <div
        className={`${sizeClass} rounded-sm border border-gray-300`}
        style={{ backgroundColor: preset.colors.accent }}
      />
    </div>
  );
}
