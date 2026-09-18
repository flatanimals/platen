"use client";

import { getAllTemplates, type ShelfTemplate } from "@/lib/templates";

interface TemplateSelectorProps {
  selectedId: string;
  onSelect: (id: string) => void;
}

export function TemplateSelector({
  selectedId,
  onSelect,
}: TemplateSelectorProps) {
  const templates = getAllTemplates();

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Template Size
      </label>
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      >
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.name} — {template.tagsPerSheet} tags/sheet
          </option>
        ))}
      </select>
      <p className="text-xs text-gray-500">
        {templates.find((t) => t.id === selectedId)?.description}
      </p>
    </div>
  );
}

export function TemplateSelectorCompact({
  selectedId,
  onSelect,
}: TemplateSelectorProps) {
  const templates = getAllTemplates();

  return (
    <select
      value={selectedId}
      onChange={(e) => onSelect(e.target.value)}
      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    >
      {templates.map((template) => (
        <option key={template.id} value={template.id}>
          {template.name}
        </option>
      ))}
    </select>
  );
}
