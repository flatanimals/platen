"use client";

import { useState } from "react";
import { InteractiveSheetPreview, SingleTagPreview } from "@/components/preview";
import { TemplateSelector } from "@/components/preview";
import {
  getTemplate,
  getDefaultTemplate,
  DEFAULT_TEMPLATE_ID,
} from "@/lib/templates/registry";
import type { TagData } from "@/lib/templates/html";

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
  const [viewMode, setViewMode] = useState<"sheet" | "single">("sheet");

  const template = getTemplate(templateId) ?? getDefaultTemplate();

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-wrap gap-6 items-start">
          <div className="w-48">
            <TemplateSelector
              selectedId={templateId}
              onSelect={setTemplateId}
            />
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

          <div className="ml-auto flex flex-col items-end gap-2">
            <a
              href={`/api/projects/${projectId}/pdf?template=${templateId}`}
              target="_blank"
              className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
            >
              Generate PDF
            </a>
            <div className="text-right">
              <div className="text-sm">
                <span className="font-medium">{template.size.widthIn}&quot;</span> ×{" "}
                <span className="font-medium">{template.size.heightIn}&quot;</span>
              </div>
              <div className="text-sm text-gray-500">
                {template.grid.columns} × {template.grid.rows} ={" "}
                {template.tagsPerSheet} tags/sheet
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          {viewMode === "sheet" ? "Sheet Preview" : "Individual Tags"}
        </h2>

        {viewMode === "sheet" ? (
          <InteractiveSheetPreview
            tags={tags}
            projectName={projectName}
            initialTemplateId={templateId}
            onTemplateChange={setTemplateId}
          />
        ) : (
          <div className="flex flex-wrap gap-4">
            {tags.map((tag, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1">
                <SingleTagPreview tag={tag} template={template} />
                <span className="text-xs text-gray-500">{tag.sku}</span>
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
          href={`/api/projects/${projectId}/pdf?template=${templateId}`}
          target="_blank"
          className="text-blue-600 hover:underline mt-1 inline-block"
        >
          Generate PDF with {template.name} →
        </a>
      </div>
    </div>
  );
}
