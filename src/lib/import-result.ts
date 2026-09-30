/** "1 price changed" / "N prices changed" (#55). */
export function pricesChangedText(n: number): string {
  return `${n} ${n === 1 ? "price" : "prices"} changed`;
}

/** "Print this 1" / "Print these N" (#55). */
export function printTheseLabel(n: number): string {
  return n === 1 ? "Print this 1" : `Print these ${n}`;
}

/** "1 new product" / "N new products" (#55 §8). */
export function newProductsText(n: number): string {
  return `${n} new ${n === 1 ? "product" : "products"}`;
}

/**
 * Print changed result line (#55): "N prices changed · M new", or
 * "M new products" when the import only added items (§8).
 */
export function changedLine(items: { created: number; pricesChanged?: number }): string {
  const changedCount = items.pricesChanged ?? 0;
  if (changedCount === 0 && items.created > 0) return newProductsText(items.created);
  const changed = pricesChangedText(changedCount);
  return items.created > 0 ? `${changed} · ${items.created} new` : changed;
}

/**
 * Same-day default project names get " (2)", " (3)", ... so every print run
 * is distinguishable (#55 §6). `taken` is the tenant's existing names.
 */
export function uniqueProjectName(base: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}
