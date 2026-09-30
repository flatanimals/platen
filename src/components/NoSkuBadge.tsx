/** Amber flag for an item with no real SKU (#50, docs/brand/11). Never shows the generated key. */
export function NoSkuBadge() {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">
      no SKU
    </span>
  );
}
