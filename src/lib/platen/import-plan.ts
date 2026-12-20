import { parseAndValidateRows, platenSkipBreakdown } from "@/lib/platen-csv";
import type { StoreBrand, StoreItem, StorePackage } from "./store";
import type { ImportMutationCounts } from "./types";

export interface CatalogSnapshot {
  brands: StoreBrand[];
  packages: StorePackage[];
  items: StoreItem[];
}

/**
 * Pure dry-run planner: given parsed CSV rows + existing tenant catalog,
 * estimate creates/updates/skips without writing.
 */
export function planCatalogImport(
  csvContent: string,
  snapshot: CatalogSnapshot
): {
  rows: ReturnType<typeof parseAndValidateRows>["rows"];
  parseErrors: string[];
  canImport: boolean;
  preview: ImportMutationCounts;
  duplicateSkuRows: number[];
  emptyRows: number;
  errorRows: number;
  skippedBreakdown: ReturnType<typeof platenSkipBreakdown>;
  errors: Array<{ row: number; field: string; message: string }>;
} {
  const { rows, parseErrors } = parseAndValidateRows(csvContent);
  const errors = [
    ...parseErrors.map((msg) => ({ row: 0, field: "parse", message: msg })),
    ...rows.flatMap((r) => r.errors),
  ];
  const canImport = errors.length === 0;

  const brandByName = new Map<string, (typeof snapshot.brands)[number]>();
  for (const b of snapshot.brands) {
    brandByName.set(b.name.toLowerCase().trim(), b);
  }
  const packageByKey = new Map<string, (typeof snapshot.packages)[number]>();
  for (const p of snapshot.packages) {
    packageByKey.set(`${p.brandId}|${p.name.toLowerCase().trim()}`, p);
  }
  const itemBySku = new Map<string, (typeof snapshot.items)[number]>();
  for (const i of snapshot.items) {
    itemBySku.set(i.sku.toLowerCase().trim(), i);
  }

  const preview: ImportMutationCounts = {
    brands: { created: 0, updated: 0 },
    packages: { created: 0, updated: 0 },
    items: { created: 0, updated: 0, pricesChanged: 0, skipped: 0 },
  };

  // Simulate in-file brand/package creation so later rows see earlier ones.
  const simBrandIds = new Map<string, string>();
  for (const [name, brand] of Array.from(brandByName.entries())) {
    simBrandIds.set(name, brand.id);
  }
  const simPackageKeys = new Set<string>(Array.from(packageByKey.keys()));
  const simItemSkus = new Set(Array.from(itemBySku.keys()));
  const touchedBrandUpdates = new Set<string>();
  const touchedPackageUpdates = new Set<string>();

  const validRows = rows.filter((r) => r.errors.length === 0 && r.duplicateOfRow === undefined);
  preview.items.skipped = rows.length - validRows.length;

  for (const row of validRows) {
    const { raw, hasBrand, hasPackage, hasItem } = row;
    let brandId: string | undefined;

    if (hasBrand) {
      const key = raw.brand_name.trim().toLowerCase();
      const existing = brandByName.get(key);
      if (existing || simBrandIds.has(key)) {
        brandId = existing?.id ?? simBrandIds.get(key);
        if (existing && !touchedBrandUpdates.has(existing.id)) {
          const desc = raw.brand_description.trim();
          const mfr = raw.manufacturer_name.trim();
          const wouldUpdate =
            (desc && desc !== (existing.description ?? "")) ||
            (mfr && mfr !== (existing.manufacturerName ?? ""));
          if (wouldUpdate) {
            touchedBrandUpdates.add(existing.id);
            preview.brands.updated++;
          }
        }
      } else {
        const fakeId = `new-brand:${key}`;
        simBrandIds.set(key, fakeId);
        brandId = fakeId;
        preview.brands.created++;
      }
    }

    if (hasPackage && brandId) {
      const key = `${brandId}|${raw.package_name.trim().toLowerCase()}`;
      const existing = packageByKey.get(key);
      if (existing || simPackageKeys.has(key)) {
        if (existing && !touchedPackageUpdates.has(existing.id)) {
          const size = raw.package_size.trim();
          const unit = raw.package_unit.trim();
          const desc = raw.package_description.trim();
          const wouldUpdate =
            (size && size !== (existing.size ?? "")) ||
            (unit && unit !== (existing.unit ?? "")) ||
            (desc && desc !== (existing.description ?? ""));
          if (wouldUpdate) {
            touchedPackageUpdates.add(existing.id);
            preview.packages.updated++;
          }
        }
      } else {
        simPackageKeys.add(key);
        preview.packages.created++;
      }
    }

    if (hasItem) {
      const skuKey = raw.item_sku.trim().toLowerCase();
      const existing = itemBySku.get(skuKey);
      if (existing || simItemSkus.has(skuKey)) {
        if (existing) {
          preview.items.updated++;
          const oldPrice = parseFloat(existing.price).toFixed(2);
          const newPrice = parseFloat(raw.item_price.trim()).toFixed(2);
          if (oldPrice !== newPrice) preview.items.pricesChanged++;
        }
      } else {
        simItemSkus.add(skuKey);
        preview.items.created++;
      }
    }
  }

  const duplicateSkuRows = rows
    .filter((r) => r.duplicateOfRow !== undefined)
    .map((r) => r.rowNumber);
  const emptyRows = rows.filter(
    (r) =>
      r.errors.length === 0 &&
      r.duplicateOfRow === undefined &&
      !r.hasBrand &&
      !r.hasPackage &&
      !r.hasItem
  ).length;
  const errorRows = rows.filter((r) => r.errors.length > 0).length;

  return {
    rows,
    parseErrors,
    canImport,
    preview,
    duplicateSkuRows,
    emptyRows,
    errorRows,
    skippedBreakdown: platenSkipBreakdown(rows, { includeErrors: true }),
    errors,
  };
}
