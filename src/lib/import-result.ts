/** "1 price changed" / "N prices changed" (#55). */
export function pricesChangedText(n: number): string {
  return `${n} ${n === 1 ? "price" : "prices"} changed`;
}

/** "Print this 1" / "Print these N" (#55). */
export function printTheseLabel(n: number): string {
  return n === 1 ? "Print this 1" : `Print these ${n}`;
}

/** Print changed result line (#55): "N prices changed · M new". */
export function changedLine(items: { created: number; pricesChanged?: number }): string {
  const changed = pricesChangedText(items.pricesChanged ?? 0);
  return items.created > 0 ? `${changed} · ${items.created} new` : changed;
}
