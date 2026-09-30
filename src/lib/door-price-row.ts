/**
 * Print changed review, distributor door variant (#55 §7).
 * A door price in `retails` is what prints for that account, and a catalog import never changes it.
 * So when the picked door has a price for the item, the tag that prints is unchanged: mark it and leave it unchecked.
 */
export type DoorRow = { doorPrice: string | null; doorUnchanged: boolean };

export function doorRow(
  itemId: string,
  doorPrices: Record<string, string> | undefined,
  isNew: boolean
): DoorRow {
  const doorPrice = doorPrices?.[itemId] ?? null;
  // A new product has never been printed, so its tag is always worth printing.
  return { doorPrice, doorUnchanged: doorPrice !== null && !isNew };
}

/** Rows checked by default: everything printable except door-unchanged rows. */
export function defaultSelection<T extends { itemId: string; isNew: boolean; hasNoPrice: boolean }>(
  rows: T[],
  doorPrices: Record<string, string> | undefined
): Set<string> {
  return new Set(
    rows
      .filter((r) => !r.hasNoPrice && !doorRow(r.itemId, doorPrices, r.isNew).doorUnchanged)
      .map((r) => r.itemId)
  );
}
