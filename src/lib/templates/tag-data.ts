/**
 * Shared tag data mapping utilities
 *
 * Provides consistent tag data transformation for both preview and PDF generation.
 * Key rule: Generated SKUs (skuGenerated=true) are never shown on tags.
 */

import type { TagData } from "./html";

interface ItemWithPackage {
  name: string;
  sku: string;
  skuGenerated: boolean;
  price: string;
  description?: string | null;
  package?: {
    name: string;
    isDefault?: boolean;
    brand?: {
      name: string;
    } | null;
  } | null;
}

interface ProjectItemInput {
  itemId: string;
  item: ItemWithPackage;
  quantity: string;
}

interface MapTagDataOptions {
  retailPriceMap?: Record<string, string>;
}

/**
 * Maps a project item to tag data, applying SKU visibility rules.
 * Generated SKUs are set to empty string so templates omit them.
 */
export function mapProjectItemToTagData(
  pi: ProjectItemInput,
  options: MapTagDataOptions = {}
): TagData {
  const { retailPriceMap = {} } = options;
  const effectivePrice = retailPriceMap[pi.itemId] || pi.item.price;
  const brandName = pi.item.package?.brand?.name;
  // A default package only links a no-options item (Shopify "Default Title")
  // to its brand. It is not a real package, so the tag shows no package line.
  const packageName = pi.item.package?.isDefault ? undefined : pi.item.package?.name;
  const displayName = brandName
    ? `${brandName} ${pi.item.name}`
    : pi.item.name;

  return {
    name: displayName,
    sku: pi.item.skuGenerated ? "" : pi.item.sku,
    price: effectivePrice,
    brand: brandName || undefined,
    package: packageName || undefined,
    description: packageName || pi.item.description,
    quantity: parseInt(pi.quantity, 10),
  };
}

/**
 * Maps an array of project items to tag data.
 */
export function mapProjectItemsToTags(
  projectItems: ProjectItemInput[],
  options: MapTagDataOptions = {}
): TagData[] {
  return projectItems.map((pi) => mapProjectItemToTagData(pi, options));
}
