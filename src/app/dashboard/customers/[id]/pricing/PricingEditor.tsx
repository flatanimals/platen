"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Item, Package, Brand } from "@/db/schema";
import { NoSkuBadge } from "@/components/NoSkuBadge";
import { visibleSku } from "@/lib/sku";
import { useTerms } from "@/components/TermsProvider";

type ItemWithPackage = Item & {
  package: (Package & { brand: Brand }) | null;
};

interface PricingEditorProps {
  customerId: string;
  items: ItemWithPackage[];
  initialPrices: Record<string, string>;
}

export function PricingEditor({
  customerId,
  items,
  initialPrices,
}: PricingEditorProps) {
  const router = useRouter();
  const t = useTerms();
  const [prices, setPrices] = useState<Record<string, string>>(initialPrices);
  const [loading, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [filter, setFilter] = useState("");

  const handlePriceChange = (itemId: string, value: string) => {
    setPrices((prev) => ({
      ...prev,
      [itemId]: value,
    }));
    setSuccess(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    setSuccess(false);

    try {
      const priceEntries = Object.entries(prices)
        .filter(([, price]) => price !== "" && price !== undefined)
        .map(([itemId, price]) => ({
          itemId,
          price: price,
        }));

      const response = await fetch("/api/retails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          prices: priceEntries,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.error || "Failed to save prices");
        return;
      }

      setSuccess(true);
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = items.filter((item) => {
    if (!filter) return true;
    const searchLower = filter.toLowerCase();
    return (
      item.name.toLowerCase().includes(searchLower) ||
      visibleSku(item).toLowerCase().includes(searchLower) ||
      item.package?.brand?.name.toLowerCase().includes(searchLower) ||
      item.package?.name.toLowerCase().includes(searchLower)
    );
  });

  const priceCount = Object.values(prices).filter(
    (p) => p && parseFloat(p) > 0
  ).length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex flex-wrap gap-4 items-center justify-between">
          <div className="flex-1 min-w-64">
            <input
              type="text"
              placeholder="Filter items by name, SKU, or brand..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">
              {priceCount} item{priceCount !== 1 ? "s" : ""} priced
            </span>
            <button
              onClick={handleSave}
              disabled={loading}
              className="px-6 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
            >
              {loading ? "Saving..." : "Save Prices"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-4 p-3 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm">
            Prices saved successfully!
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Item
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Brand / Package
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  SKU
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <span className="text-gray-400">Catalog Price</span>
                  <br />
                  <span className="text-[10px] font-normal normal-case text-gray-400">(house price)</span>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-green-600 uppercase tracking-wider">
                  <span>{t.accountPriceLabel}</span>
                  <br />
                  <span className="text-[10px] font-normal normal-case text-green-500">{t.priceTag}</span>
                </th>
              </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredItems.map((item) => {
              const retailPrice = prices[item.id] || "";
              const hasCustomPrice =
                retailPrice && parseFloat(retailPrice) > 0;
              const catalogPrice = parseFloat(item.price);
              const customPrice = retailPrice ? parseFloat(retailPrice) : null;
              const priceDiff =
                customPrice !== null ? customPrice - catalogPrice : null;

              return (
                <tr
                  key={item.id}
                  className={hasCustomPrice ? "bg-green-50" : ""}
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {item.name}
                    </div>
                    {item.description && (
                      <div className="text-sm text-gray-500 truncate max-w-xs">
                        {item.description}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {item.package ? (
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {item.package.brand.name}
                        </div>
                        {!item.package.isDefault && (
                          <div className="text-sm text-gray-500">
                            {item.package.name}
                            {item.package.size && item.package.unit && (
                              <span className="text-gray-400">
                                {" "}
                                ({item.package.size} {item.package.unit})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-sm text-gray-400">Not assigned</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">
                    {item.skuGenerated ? <NoSkuBadge /> : item.sku}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    ${catalogPrice.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-500">$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder={catalogPrice.toFixed(2)}
                        value={retailPrice}
                        onChange={(e) =>
                          handlePriceChange(item.id, e.target.value)
                        }
                        className={`w-24 px-2 py-1 border rounded focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none ${
                          hasCustomPrice
                            ? "border-green-300 bg-white"
                            : "border-gray-300"
                        }`}
                      />
                      {priceDiff !== null && priceDiff !== 0 && (
                        <span
                          className={`text-xs ${
                            priceDiff > 0 ? "text-red-600" : "text-green-600"
                          }`}
                        >
                          {priceDiff > 0 ? "+" : ""}
                          {priceDiff.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredItems.length === 0 && (
          <div className="p-8 text-center text-gray-500">
            {filter
              ? "No items match your filter."
              : "No items in catalog. Add items first."}
          </div>
        )}
      </div>
    </div>
  );
}
