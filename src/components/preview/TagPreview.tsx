"use client";

import { useMemo } from "react";
import { generateTagCellHTML, type TagData } from "@/lib/templates/html";
import { getTemplate, getDefaultTemplate, type ShelfTemplate } from "@/lib/templates/registry";

interface TagPreviewProps {
  tag: TagData;
  templateId?: string;
  scale?: number;
}

export function TagPreview({ tag, templateId, scale = 1 }: TagPreviewProps) {
  const template = templateId ? getTemplate(templateId) : getDefaultTemplate();

  const html = useMemo(() => {
    if (!template) return "";
    return generateTagCellHTML(tag, template);
  }, [tag, template]);

  if (!template) {
    return <div className="text-red-500">Template not found</div>;
  }

  const containerStyle = {
    transform: `scale(${scale})`,
    transformOrigin: "top left",
    width: `${template.size.widthPt}pt`,
    height: `${template.size.heightPt}pt`,
  };

  return (
    <div
      style={containerStyle}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface SingleTagPreviewProps {
  tag: TagData;
  template: ShelfTemplate;
  showBorder?: boolean;
}

export function SingleTagPreview({
  tag,
  template,
  showBorder = true,
}: SingleTagPreviewProps) {
  const html = useMemo(() => {
    return generateTagCellHTML(tag, template);
  }, [tag, template]);

  return (
    <div
      className={showBorder ? "inline-block bg-white shadow-sm" : "inline-block"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
