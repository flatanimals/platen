/**
 * The SKU a person may see (#50). A generated fallback key identifies the
 * item for upserts only; it never appears in the UI or on a tag, not even
 * in gray. Screens show an empty cell with the amber "no SKU" flag instead.
 */
export function visibleSku(item: { sku: string; skuGenerated?: boolean | null }): string {
  return item.skuGenerated ? "" : item.sku;
}
