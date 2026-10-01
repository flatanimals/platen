"use client";

import { useMemo, useState } from "react";
import { InteractiveSheetPreview, SingleTagPreview } from "@/components/preview";
import { TemplateSelector, ThemeSelector, ColorPresetPicker } from "@/components/preview";
import {
  getTemplate,
  getDefaultTemplate,
  DEFAULT_TEMPLATE_ID,
} from "@/lib/templates/registry";
import {
  getTheme,
  getDefaultTheme,
  DEFAULT_THEME_ID,
  type ThemeId,
  type ColorPresetId,
  getColorPreset,
} from "@/lib/templates/themes";
import { expandTagsByQuantity, generateThemedTagCellHTML, type TagData } from "@/lib/templates/html";

interface ProjectPreviewClientProps {
  tags: TagData[];
  projectName: string;
  projectId: string;
}

export function ProjectPreviewClient({
  tags,
  projectName,
  projectId,
}: ProjectPreviewClientProps) {
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE_ID);
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [colorPresetId, setColorPresetId] = useState<ColorPresetId>("default");
  const [viewMode, setViewMode] = useState<"sheet" | "single">("sheet");

  const template = getTemplate(templateId) ?? getDefaultTemplate();
  const theme = getTheme(themeId) ?? getDefaultTheme();
  const colorPreset = getColorPreset(colorPresetId);

  const tagsWithColors = useMemo(() => {
    if (colorPresetId === "default") return tags;
    return tags.map((tag) => ({
      ...tag,
      colors: colorPreset.colors,
    }));
  }, [tags, colorPresetId, colorPreset.colors]);

  const expandedTags = useMemo(() => expandTagsByQuantity(tagsWithColors), [tagsWithColors]);
  const totalTagCount = expandedTags.length;
  const totalPages = Math.ceil(totalTagCount / template.tagsPerSheet);

  const pdfUrl = `/api/projects/${projectId}/pdf?template=${templateId}&theme=${themeId}${colorPresetId !== "default" ? `&colorPreset=${colorPresetId}` : ""}`;

  return (
    <div className="space-y-6" data-testid="project-preview">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-wrap gap-6 items-start">
          <div className="w-48">
            <TemplateSelector
              selectedId={templateId}
              onSelect={setTemplateId}
            />
          </div>

          <div className="w-48">
            <ThemeSelector
              selectedId={themeId}
              onSelect={setThemeId}
              templateWidthIn={template.size.widthIn}
            />
          </div>

          <div className="w-40">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Color Preset
              </label>
              <ColorPresetPicker
                selectedId={colorPresetId}
                onSelect={setColorPresetId}
                compact
              />
              <p className="text-xs text-gray-500">
                Applied to all tags
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="block text-sm font-medium text-gray-700">
              View Mode
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => setViewMode("sheet")}
                className={`px-3 py-1.5 text-sm rounded-md border transition-colors ${
                  viewMode === "sheet"
                    ? "bg-blue-50 border-blue-300 text-blue-700"
                    : "border-gray-300 text-gray-600 hover:bg-gray-50"
                }`}
              >
                Sheet View
              </button>
              <button
                onClick={() => setViewMode("single")}
                className={`px-3 py-1.5 text-sm rounded-md border transition-colors ${
                  viewMode === "single"
                    ? "bg-blue-50 border-blue-300 text-blue-700"
                    : "border-gray-300 text-gray-600 hover:bg-gray-50"
                }`}
              >
                Single Tags
              </button>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-6">
            <div className="text-right">
              <div className="text-sm text-gray-500">
                <span className="font-medium text-gray-900">{template.size.widthIn}&quot; × {template.size.heightIn}&quot;</span>
                {" · "}
                <span className="text-gray-700">{theme.name}</span>
                {colorPresetId !== "default" && (
                  <>
                    {" · "}
                    <span className="text-gray-700">{colorPreset.name}</span>
                  </>
                )}
                {" · "}
                {template.grid.columns} × {template.grid.rows} = {template.tagsPerSheet} tags/sheet
              </div>
              <div className="text-sm font-medium text-gray-700" data-testid="preview-tag-count">
                {totalTagCount} tag{totalTagCount !== 1 ? "s" : ""} · {totalPages} page{totalPages !== 1 ? "s" : ""}
              </div>
            </div>
            <a
              href={pdfUrl}
              target="_blank"
              className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
              data-testid="generate-pdf-button"
            >
              Generate PDF
            </a>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          {viewMode === "sheet" ? "Sheet Preview" : "Individual Tags"}
        </h2>

        {viewMode === "sheet" ? (
          <InteractiveSheetPreview
            tags={tagsWithColors}
            projectName={projectName}
            templateId={templateId}
            themeId={themeId}
          />
        ) : (
          <div className="flex flex-wrap gap-4">
            {tagsWithColors.map((tag, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1">
                <div
                  className="inline-block bg-white shadow-sm"
                  dangerouslySetInnerHTML={{
                    __html: generateThemedTagCellHTML(tag, template, themeId),
                  }}
                />
                {tag.sku && <span className="text-xs text-gray-500">{tag.sku}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-gray-50 rounded-lg border border-gray-200 p-4 text-sm text-gray-600">
        <strong>Preview Fidelity:</strong> This preview uses the same HTML/CSS
        templates as PDF generation. What you see here matches what will print.
        <br />
        <a
          href={pdfUrl}
          target="_blank"
          className="text-blue-600 hover:underline mt-1 inline-block"
        >
          Generate PDF with {template.name} + {theme.name}
          {colorPresetId !== "default" ? ` + ${colorPreset.name}` : ""} →
        </a>
      </div>
    </div>
  );
}
