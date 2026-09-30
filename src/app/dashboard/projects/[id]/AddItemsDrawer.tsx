"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { NoSkuBadge } from "@/components/NoSkuBadge";

interface ItemWithPackage {
  id: string;
  name: string;
  sku: string;
  price: string;
  description: string | null;
  package?: {
    id: string;
    name: string;
    isDefault: boolean;
    size: string | null;
    unit: string | null;
    brand: {
      id: string;
      name: string;
    };
  } | null;
}

interface BrandGroup {
  brand: { id: string; name: string };
  packages: {
    package: { id: string; name: string; isDefault: boolean; size: string | null; unit: string | null };
    items: ItemWithPackage[];
  }[];
}

interface AddItemsDrawerProps {
  projectId: string;
  items: ItemWithPackage[];
  existingItemIds: Set<string>;
  isOpen: boolean;
  onClose: () => void;
}

export function AddItemsDrawer({
  projectId,
  items,
  existingItemIds,
  isOpen,
  onClose,
}: AddItemsDrawerProps) {
  const router = useRouter();
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedBrands, setExpandedBrands] = useState<Set<string>>(new Set());
  const [expandedPackages, setExpandedPackages] = useState<Set<string>>(new Set());
  const [qtyForEach, setQtyForEach] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setSelectedItemIds(new Set());
      setSearchQuery("");
      setQtyForEach(1);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const query = searchQuery.toLowerCase();
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.sku.toLowerCase().includes(query) ||
        item.package?.brand?.name.toLowerCase().includes(query) ||
        item.package?.name.toLowerCase().includes(query)
    );
  }, [items, searchQuery]);

  const { groupedByBrand, unassignedItems } = useMemo(() => {
    const brandMap = new Map<string, BrandGroup>();
    const unassigned: ItemWithPackage[] = [];

    for (const item of filteredItems) {
      if (!item.package?.brand) {
        unassigned.push(item);
        continue;
      }

      const brandId = item.package.brand.id;
      if (!brandMap.has(brandId)) {
        brandMap.set(brandId, {
          brand: item.package.brand,
          packages: [],
        });
      }

      const brandGroup = brandMap.get(brandId)!;
      const packageId = item.package.id;
      let pkgGroup = brandGroup.packages.find((p) => p.package.id === packageId);

      if (!pkgGroup) {
        pkgGroup = {
          package: {
            id: item.package.id,
            name: item.package.name,
            isDefault: item.package.isDefault,
            size: item.package.size,
            unit: item.package.unit,
          },
          items: [],
        };
        brandGroup.packages.push(pkgGroup);
      }
      pkgGroup.items.push(item);
    }

    return {
      groupedByBrand: Array.from(brandMap.values()).sort((a, b) =>
        a.brand.name.localeCompare(b.brand.name)
      ),
      unassignedItems: unassigned,
    };
  }, [filteredItems]);

  const toggleItem = useCallback((itemId: string) => {
    if (existingItemIds.has(itemId)) return;
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  }, [existingItemIds]);

  const toggleBrand = useCallback((brandId: string) => {
    setExpandedBrands((prev) => {
      const next = new Set(prev);
      if (next.has(brandId)) {
        next.delete(brandId);
      } else {
        next.add(brandId);
      }
      return next;
    });
  }, []);

  const togglePackage = useCallback((packageId: string) => {
    setExpandedPackages((prev) => {
      const next = new Set(prev);
      if (next.has(packageId)) {
        next.delete(packageId);
      } else {
        next.add(packageId);
      }
      return next;
    });
  }, []);

  const selectAllInPackage = useCallback((packageItems: ItemWithPackage[]) => {
    const selectableItems = packageItems.filter((item) => !existingItemIds.has(item.id));
    if (selectableItems.length === 0) return;

    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      const allSelected = selectableItems.every((item) => next.has(item.id));
      if (allSelected) {
        selectableItems.forEach((item) => next.delete(item.id));
      } else {
        selectableItems.forEach((item) => next.add(item.id));
      }
      return next;
    });
  }, [existingItemIds]);

  const handleSubmit = async () => {
    if (selectedItemIds.size === 0) return;

    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemIds: Array.from(selectedItemIds),
          quantity: qtyForEach,
        }),
      });

      if (response.ok) {
        onClose();
        router.refresh();
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || `Failed to add items (${response.status})`);
      }
    } catch (err) {
      console.error("Failed to add items:", err);
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const renderItem = (item: ItemWithPackage) => {
    const isExisting = existingItemIds.has(item.id);
    const isSelected = selectedItemIds.has(item.id);

    return (
      <label
        key={item.id}
        className={`flex items-center gap-3 p-2 rounded-md transition-colors ${
          isExisting
            ? "opacity-50 cursor-not-allowed"
            : isSelected
            ? "bg-blue-50 cursor-pointer"
            : "hover:bg-gray-50 cursor-pointer"
        }`}
      >
        <input
          type="checkbox"
          checked={isSelected}
          disabled={isExisting}
          onChange={() => toggleItem(item.id)}
          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-50"
        />
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium ${isExisting ? "text-gray-400" : "text-gray-900"} truncate`}>
            {item.name}
          </p>
          <p className="text-xs text-gray-500">
            {item.sku ? item.sku : <NoSkuBadge />} · ${parseFloat(item.price).toFixed(2)}
            {isExisting && <span className="ml-2 text-amber-600">(already added)</span>}
          </p>
        </div>
      </label>
    );
  };

  const hasHierarchy = groupedByBrand.length > 0;

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 w-full max-w-md bg-white shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Add Items</h2>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-100"
            aria-label="Close drawer"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search */}
        <div className="px-6 py-3 border-b border-gray-200">
          <div className="relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              placeholder="Search items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="space-y-2">
            {hasHierarchy &&
              groupedByBrand.map((brandGroup) => {
                const brandExpanded = expandedBrands.has(brandGroup.brand.id);
                const brandItemCount = brandGroup.packages.reduce(
                  (sum, pkg) => sum + pkg.items.length,
                  0
                );
                const selectableCount = brandGroup.packages.reduce(
                  (sum, pkg) =>
                    sum + pkg.items.filter((item) => !existingItemIds.has(item.id)).length,
                  0
                );

                return (
                  <div key={brandGroup.brand.id} className="border border-gray-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => toggleBrand(brandGroup.brand.id)}
                      className="w-full flex items-center justify-between p-3 text-left hover:bg-gray-50 rounded-t-lg"
                    >
                      <div className="flex items-center gap-2">
                        <svg
                          className={`w-4 h-4 text-gray-400 transition-transform ${
                            brandExpanded ? "rotate-90" : ""
                          }`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                        <span className="text-sm font-semibold text-gray-900">
                          {brandGroup.brand.name}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {selectableCount}/{brandItemCount} available
                      </span>
                    </button>

                    {brandExpanded && (
                      <div className="border-t border-gray-200 pl-4">
                        {brandGroup.packages.map((pkgGroup) => {
                          const pkgExpanded = expandedPackages.has(pkgGroup.package.id);
                          const selectableItems = pkgGroup.items.filter(
                            (item) => !existingItemIds.has(item.id)
                          );
                          const allPkgSelected =
                            selectableItems.length > 0 &&
                            selectableItems.every((item) => selectedItemIds.has(item.id));
                          const somePkgSelected =
                            !allPkgSelected &&
                            selectableItems.some((item) => selectedItemIds.has(item.id));

                          return (
                            <div key={pkgGroup.package.id}>
                              <div className="flex items-center gap-2 p-2 hover:bg-gray-50">
                                <button
                                  type="button"
                                  onClick={() => togglePackage(pkgGroup.package.id)}
                                  className="flex items-center gap-1"
                                >
                                  <svg
                                    className={`w-3 h-3 text-gray-400 transition-transform ${
                                      pkgExpanded ? "rotate-90" : ""
                                    }`}
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M9 5l7 7-7 7"
                                    />
                                  </svg>
                                </button>
                                <label className="flex items-center gap-2 flex-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={allPkgSelected}
                                    disabled={selectableItems.length === 0}
                                    ref={(el) => {
                                      if (el) el.indeterminate = somePkgSelected;
                                    }}
                                    onChange={() => selectAllInPackage(pkgGroup.items)}
                                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                                  />
                                  <span className="text-sm text-gray-700">
                                    {pkgGroup.package.isDefault ? (
                                      <span className="text-gray-400 italic">No package</span>
                                    ) : (
                                      pkgGroup.package.name
                                    )}
                                    {pkgGroup.package.size && pkgGroup.package.unit && (
                                      <span className="text-gray-400 ml-1">
                                        ({pkgGroup.package.size} {pkgGroup.package.unit})
                                      </span>
                                    )}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    ({selectableItems.length}/{pkgGroup.items.length})
                                  </span>
                                </label>
                              </div>

                              {pkgExpanded && (
                                <div className="pl-6 pb-2 space-y-1">{pkgGroup.items.map(renderItem)}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            {unassignedItems.length > 0 && (
              <div className="border border-gray-200 rounded-lg p-3">
                <p className="text-xs font-medium text-gray-500 uppercase mb-2">
                  {hasHierarchy ? "Other Items" : "Available Items"}
                </p>
                <div className="space-y-1">{unassignedItems.map(renderItem)}</div>
              </div>
            )}

            {filteredItems.length === 0 && (
              <p className="text-sm text-gray-500 text-center py-8">
                {searchQuery ? "No items match your search" : "No items available to add"}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between mb-4">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <span>Qty for each:</span>
              <input
                type="number"
                min="1"
                max="9999"
                value={qtyForEach}
                onChange={(e) => setQtyForEach(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-16 px-2 py-1 text-sm text-center border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </label>
            {selectedItemIds.size > 0 && (
              <span className="text-sm text-gray-600">
                {selectedItemIds.size} × {qtyForEach} = {selectedItemIds.size * qtyForEach} tags
              </span>
            )}
          </div>
          {error && (
            <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
              <svg
                className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}
          <button
            onClick={handleSubmit}
            disabled={selectedItemIds.size === 0 || loading}
            className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading
              ? "Adding..."
              : selectedItemIds.size === 0
              ? "Select items to add"
              : `Add ${selectedItemIds.size} item${selectedItemIds.size !== 1 ? "s" : ""}`}
          </button>
        </div>
      </div>
    </>
  );
}
