"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { printTheseLabel } from "@/lib/import-result";
import { useTerms } from "@/components/TermsProvider";
import { defaultSelection, doorRow } from "@/lib/door-price-row";
import type { DoorPricesByStore } from "@/lib/store-prices";

interface PriceChange {
  id: string;
  itemId: string;
  itemName: string;
  itemSku: string | null;
  itemSkuGenerated: boolean;
  itemUpc: string | null;
  brandName: string | null;
  packageName: string | null;
  oldPrice: string;
  isNew: boolean;
  newPrice: string;
  direction: "up" | "down" | "new";
  hasNoPrice: boolean;
}

interface ChangedPricesReviewProps {
  importId: string;
  priceChanges: PriceChange[];
  baselineDate: string | null;
  stores: { id: string; name: string }[];
  /** Distributor door prices by account (#55 §7); empty for retailers. */
  doorPrices: DoorPricesByStore;
}

export function ChangedPricesReview({
  importId,
  priceChanges,
  baselineDate,
  stores,
  doorPrices,
}: ChangedPricesReviewProps) {
  const router = useRouter();
  const t = useTerms();
  // §7: default to the only Store when there is exactly one.
  const [storeId, setStoreId] = useState(
    stores.length === 1 ? stores[0].id : "",
  );
  const [selectedItems, setSelectedItems] = useState<Set<string>>(() =>
    defaultSelection(priceChanges, doorPrices[storeId])
  );
  const [includeNew, setIncludeNew] = useState(true);
  const storeDoorPrices = storeId ? doorPrices[storeId] : undefined;

  // Picking an account resets the checks: rows whose door price is unchanged start unchecked.
  const changeStore = (id: string) => {
    setStoreId(id);
    const next = defaultSelection(priceChanges, id ? doorPrices[id] : undefined);
    if (!includeNew) for (const pc of priceChanges) if (pc.isNew) next.delete(pc.itemId);
    setSelectedItems(next);
  };
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasNew = priceChanges.some((pc) => pc.isNew);
  const selectableItems = priceChanges.filter((pc) => !pc.hasNoPrice && (includeNew || !pc.isNew));

  const toggleIncludeNew = () => {
    const next = !includeNew;
    setIncludeNew(next);
    const newSelected = new Set(selectedItems);
    for (const pc of priceChanges) {
      if (!pc.isNew || pc.hasNoPrice) continue;
      if (next) newSelected.add(pc.itemId);
      else newSelected.delete(pc.itemId);
    }
    setSelectedItems(newSelected);
  };
  const allSelected = selectableItems.every((pc) => selectedItems.has(pc.itemId));
  const noneSelected = selectableItems.every((pc) => !selectedItems.has(pc.itemId));

  const toggleItem = (itemId: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(itemId)) {
      newSelected.delete(itemId);
    } else {
      newSelected.add(itemId);
    }
    setSelectedItems(newSelected);
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(selectableItems.map((pc) => pc.itemId)));
    }
  };

  const handlePrintChanged = async () => {
    if (selectedItems.size === 0) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/imports/${importId}/print-project`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemIds: Array.from(selectedItems),
          quantity,
          customerId: storeId || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to create project");
        return;
      }

      router.push(`/dashboard/projects/${data.project.id}/preview`);
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const formatPrice = (price: string) => {
    const num = parseFloat(price);
    return `$${num.toFixed(2)}`;
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
        <div className="flex flex-wrap gap-4 items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              Qty per tag:
              <input
                type="number"
                min={1}
                max={9999}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
              />
            </label>
            {hasNew && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={includeNew}
                  onChange={toggleIncludeNew}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Include new products
              </label>
            )}
            {stores.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                {t.account}:
                <select
                  value={storeId}
                  onChange={(e) => changeStore(e.target.value)}
                  className="px-2 py-1 border border-gray-300 rounded bg-white"
                  aria-label={t.projectPicker}
                >
                  <option value="">{t.pickerNoneOption}</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {selectedItems.size === 0 && !loading ? (
            <p className="px-6 py-2 text-gray-600 font-medium" role="status">
              Nothing selected.
            </p>
          ) : (
            <button
              onClick={handlePrintChanged}
              disabled={loading}
              className="px-6 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Creating..." : printTheseLabel(selectedItems.size)}
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm mb-4">
            {error}
          </div>
        )}

        <div className="overflow-x-auto border border-gray-200 rounded-lg">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Item
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Price Change
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Direction
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  UPC
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {priceChanges.map((pc) => (
                <tr
                  key={pc.id}
                  className={pc.hasNoPrice ? "bg-amber-50" : pc.isNew && !includeNew ? "opacity-50" : ""}
                >
                  <td className="px-4 py-3">
                    {pc.hasNoPrice ? (
                      <span
                        className="inline-flex items-center justify-center w-4 h-4 text-amber-500"
                        title="No price - cannot print"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                          />
                        </svg>
                      </span>
                    ) : (
                      <input
                        type="checkbox"
                        disabled={pc.isNew && !includeNew}
                        checked={selectedItems.has(pc.itemId)}
                        onChange={() => toggleItem(pc.itemId)}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-sm font-medium text-gray-900">
                      {pc.brandName && (
                        <span className="text-gray-500">{pc.brandName} · </span>
                      )}
                      {pc.itemName}
                      {pc.packageName && (
                        <span className="text-gray-500 ml-1">· {pc.packageName}</span>
                      )}
                      {pc.isNew && (
                        <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-blue-100 text-blue-700">
                          new
                        </span>
                      )}
                    </div>
                    {pc.itemSku && (
                      <div className="text-xs font-mono text-gray-500 mt-0.5">
                        {pc.itemSku}
                      </div>
                    )}
                    {pc.itemSkuGenerated && (
                      <div className="text-xs text-amber-600 mt-0.5">
                        (no SKU)
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-sm">
                      {!pc.isNew && (
                        <>
                          <span className="text-gray-500">{formatPrice(pc.oldPrice)}</span>
                          <span className="mx-2 text-gray-400">→</span>
                        </>
                      )}
                      <span className="font-medium text-gray-900">
                        {pc.hasNoPrice ? (
                          <span className="text-amber-600">no price</span>
                        ) : (
                          formatPrice(pc.newPrice)
                        )}
                      </span>
                    </div>
                    {(() => {
                      const door = doorRow(pc.itemId, storeDoorPrices, pc.isNew);
                      if (!door.doorPrice) return null;
                      return (
                        <div className="text-xs text-gray-600 mt-0.5">
                          Prints {formatPrice(door.doorPrice)}
                          {door.doorUnchanged && (
                            <span className="ml-1 text-gray-500">· door price unchanged</span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    {!pc.hasNoPrice && pc.isNew && (
                      <span className="text-sm text-blue-700">new</span>
                    )}
                    {!pc.hasNoPrice && !pc.isNew && (
                      <span
                        className={`inline-flex items-center gap-1 text-sm ${
                          pc.direction === "up" ? "text-gray-900" : "text-gray-900"
                        }`}
                      >
                        {pc.direction === "up" ? (
                          <>
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M5 15l7-7 7 7"
                              />
                            </svg>
                            up
                          </>
                        ) : (
                          <>
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M19 9l-7 7-7-7"
                              />
                            </svg>
                            down
                          </>
                        )}
                      </span>
                    )}
                    {pc.hasNoPrice && (
                      <span className="text-xs text-amber-600">(excluded)</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">
                    {pc.itemUpc || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 text-sm text-gray-500">
          {selectedItems.size} of {selectableItems.length} selected
        </div>
        <p className="mt-2 text-xs text-gray-500">{t.pickerFootnote}</p>
      </div>
    </div>
  );
}
