"use client";

import { useMemo, useState } from "react";
import {
  generateSheetHTML,
  generateTagCellHTML,
  expandTagsByQuantity,
  type TagData,
} from "@/lib/templates/html";
import {
  getTemplate,
  getDefaultTemplate,
  DEFAULT_TEMPLATE_ID,
  type ShelfTemplate,
} from "@/lib/templates/registry";
import { TemplateSelectorCompact } from "./TemplateSelector";

interface SheetPreviewProps {
  tags: TagData[];
  templateId?: string;
  projectName?: string;
  showGrid?: boolean;
  pageNumber?: number;
  totalPages?: number;
  scale?: number;
}

export function SheetPreview({
  tags,
  templateId,
  projectName = "Preview",
  showGrid = true,
  pageNumber,
  totalPages,
  scale,
}: SheetPreviewProps) {
  const template = templateId
    ? getTemplate(templateId)
    : getDefaultTemplate();

  const html = useMemo(() => {
    if (!template) return "";
    return generateSheetHTML(tags, template, projectName, {
      showGrid,
      pageNumber,
      totalPages,
    });
  }, [tags, template, projectName, showGrid, pageNumber, totalPages]);

  if (!template) {
    return <div className="text-red-500">Template not found</div>;
  }

  const sheetWidthPx = template.sheet.widthPt * (96 / 72);
  const sheetHeightPx = template.sheet.heightPt * (96 / 72);

  const effectiveScale = scale ?? Math.min(1, 800 / sheetWidthPx);

  return (
    <div className="overflow-auto">
      <div
        style={{
          width: sheetWidthPx * effectiveScale,
          height: sheetHeightPx * effectiveScale,
          overflow: "hidden",
          boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
          borderRadius: "4px",
        }}
      >
        <iframe
          srcDoc={html}
          style={{
            width: sheetWidthPx,
            height: sheetHeightPx,
            transform: `scale(${effectiveScale})`,
            transformOrigin: "top left",
            border: "none",
          }}
          title="Sheet preview"
        />
      </div>
    </div>
  );
}

interface SheetGridPreviewProps {
  tags: TagData[];
  template: ShelfTemplate;
  showGrid?: boolean;
  scale?: number;
}

export function SheetGridPreview({
  tags,
  template,
  showGrid = true,
  scale = 0.75,
}: SheetGridPreviewProps) {
  const { sheet, grid, size, tagsPerSheet } = template;
  const { margins } = sheet;

  const displayTags = tags.slice(0, tagsPerSheet);

  const sheetWidthPx = sheet.widthPt * (96 / 72);
  const sheetHeightPx = sheet.heightPt * (96 / 72);
  const marginLeftPx = margins.leftPt * (96 / 72);
  const marginTopPx = margins.topPt * (96 / 72);
  const cellWidthPx = size.widthPt * (96 / 72);
  const cellHeightPx = size.heightPt * (96 / 72);

  return (
    <div className="overflow-auto">
      <div
        style={{
          width: sheetWidthPx * scale,
          height: sheetHeightPx * scale,
          transformOrigin: "top left",
        }}
      >
        <div
          style={{
            width: sheetWidthPx,
            height: sheetHeightPx,
            background: "#fff",
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            boxShadow:
              "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
            borderRadius: "4px",
            position: "relative",
          }}
        >
          {showGrid && (
            <div
              style={{
                position: "absolute",
                top: marginTopPx,
                left: marginLeftPx,
                width: cellWidthPx * grid.columns,
                height: cellHeightPx * grid.rows,
                backgroundImage: `
                  linear-gradient(to right, #e5e7eb 1px, transparent 1px),
                  linear-gradient(to bottom, #e5e7eb 1px, transparent 1px)
                `,
                backgroundSize: `${cellWidthPx}px ${cellHeightPx}px`,
                pointerEvents: "none",
              }}
            />
          )}
          <div
            style={{
              position: "absolute",
              top: marginTopPx,
              left: marginLeftPx,
              display: "grid",
              gridTemplateColumns: `repeat(${grid.columns}, ${cellWidthPx}px)`,
              gridTemplateRows: `repeat(${grid.rows}, ${cellHeightPx}px)`,
              gap: 0,
            }}
          >
            {displayTags.map((tag, idx) => (
              <div
                key={idx}
                dangerouslySetInnerHTML={{
                  __html: generateTagCellHTML(tag, template),
                }}
              />
            ))}
            {Array.from({
              length: Math.max(0, tagsPerSheet - displayTags.length),
            }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                style={{
                  width: cellWidthPx,
                  height: cellHeightPx,
                  border: "1px dashed #d1d5db",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#9ca3af",
                  fontSize: "10px",
                }}
              >
                Empty
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface InteractiveSheetPreviewProps {
  tags: TagData[];
  projectName?: string;
  initialTemplateId?: string;
  onTemplateChange?: (templateId: string) => void;
}

export function InteractiveSheetPreview({
  tags,
  projectName = "Preview",
  initialTemplateId = DEFAULT_TEMPLATE_ID,
  onTemplateChange,
}: InteractiveSheetPreviewProps) {
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [showGrid, setShowGrid] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  const template = getTemplate(templateId) ?? getDefaultTemplate();

  const expandedTags = useMemo(() => expandTagsByQuantity(tags), [tags]);

  const tagsPerSheet = template.tagsPerSheet;
  const totalPages = Math.ceil(expandedTags.length / tagsPerSheet);
  const pageTags = expandedTags.slice(
    (currentPage - 1) * tagsPerSheet,
    currentPage * tagsPerSheet
  );

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    setCurrentPage(1);
    onTemplateChange?.(id);
  };

  const totalItemCount = tags.reduce((sum, t) => sum + (t.quantity ?? 1), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <TemplateSelectorCompact
          selectedId={templateId}
          onSelect={handleTemplateChange}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showGrid}
            onChange={(e) => setShowGrid(e.target.checked)}
            className="rounded border-gray-300"
          />
          Show grid
        </label>
        <span className="text-sm text-gray-500">
          {totalItemCount} tag{totalItemCount !== 1 ? "s" : ""} · {totalPages} page
          {totalPages !== 1 ? "s" : ""}
        </span>
      </div>

      <SheetGridPreview
        tags={pageTags}
        template={template}
        showGrid={showGrid}
      />

      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 text-sm border rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Previous
          </button>
          <span className="text-sm">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 text-sm border rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function useTemplateId(initialId: string = DEFAULT_TEMPLATE_ID) {
  const [templateId, setTemplateId] = useState(initialId);
  return { templateId, setTemplateId };
}
