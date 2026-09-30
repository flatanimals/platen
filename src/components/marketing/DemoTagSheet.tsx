"use client";

import { useMemo } from "react";
import { SheetGridPreview } from "@/components/preview/SheetPreview";
import { getDefaultTemplate, getTemplate } from "@/lib/templates/registry";
import type { TagData } from "@/lib/templates/html";
import type { ThemeId } from "@/lib/templates/themes";

const DEMO_RETAILER_CATALOG: TagData[] = [
  {
    name: "Local Roast Coffee",
    sku: "LRC-12OZ",
    price: "14.99",
    brand: "Local Roast",
    package: "12oz bag",
  },
  {
    name: "Organic Olive Oil",
    sku: "OOO-500ML",
    price: "18.99",
    brand: "Valley Grove",
    package: "500ml bottle",
  },
  {
    name: "Artisan Pasta",
    sku: "AP-16OZ",
    price: "6.49",
    brand: "Nonna's",
    package: "16oz box",
  },
  {
    name: "Raw Honey",
    sku: "RH-12OZ",
    price: "12.99",
    brand: "Meadow Gold",
    package: "12oz jar",
  },
  {
    name: "Sea Salt Crackers",
    sku: "SSC-8OZ",
    price: "4.99",
    brand: "Coastal",
    package: "8oz box",
  },
  {
    name: "Aged Balsamic",
    sku: "AB-250ML",
    price: "22.99",
    brand: "Modena Select",
    package: "250ml bottle",
  },
];

const DEMO_DISTRIBUTOR_CATALOG: TagData[] = [
  {
    name: "Sierra Nevada Pale Ale",
    sku: "SNPA-6PK",
    price: "11.99",
    brand: "Sierra Nevada",
    package: "6pk bottles",
  },
  {
    name: "Lagunitas IPA",
    sku: "LAG-12PK",
    price: "16.49",
    brand: "Lagunitas",
    package: "12pk cans",
  },
  {
    name: "Bud Light",
    sku: "BL-24PK",
    price: "22.99",
    brand: "Bud Light",
    package: "24pk cans",
  },
  {
    name: "Modelo Especial",
    sku: "MOD-6PK",
    price: "9.99",
    brand: "Modelo",
    package: "6pk bottles",
  },
  {
    name: "White Claw Variety",
    sku: "WC-12PK",
    price: "18.99",
    brand: "White Claw",
    package: "12pk variety",
  },
  {
    name: "Guinness Draught",
    sku: "GD-4PK",
    price: "12.49",
    brand: "Guinness",
    package: "4pk cans",
  },
];

interface DemoTagSheetProps {
  variant?: "retailer" | "distributor";
  themeId?: ThemeId;
  templateId?: string;
  scale?: number;
  maxTags?: number;
}

export function DemoTagSheet({
  variant = "retailer",
  themeId = "standard-split",
  templateId = "shelf-300",
  scale = 0.6,
  maxTags = 6,
}: DemoTagSheetProps) {
  const catalog = variant === "retailer" ? DEMO_RETAILER_CATALOG : DEMO_DISTRIBUTOR_CATALOG;
  const template = getTemplate(templateId) ?? getDefaultTemplate();
  
  const tags = useMemo(() => catalog.slice(0, maxTags), [catalog, maxTags]);

  return (
    <div className="overflow-hidden rounded-lg shadow-lg border border-metal/50">
      <SheetGridPreview
        tags={tags}
        template={template}
        themeId={themeId}
        showGrid={false}
        scale={scale}
      />
    </div>
  );
}

export function DemoTagSheetResponsive({
  variant = "retailer",
  themeId = "standard-split",
}: {
  variant?: "retailer" | "distributor";
  themeId?: ThemeId;
}) {
  return (
    <div className="w-full">
      <div className="hidden md:block">
        <DemoTagSheet variant={variant} themeId={themeId} scale={0.65} maxTags={6} />
      </div>
      <div className="md:hidden">
        <DemoTagSheet variant={variant} themeId={themeId} scale={0.4} maxTags={6} />
      </div>
    </div>
  );
}
