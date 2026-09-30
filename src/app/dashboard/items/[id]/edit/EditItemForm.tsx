"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Item } from "@/db/schema";
import { PackageSelector } from "@/components/PackageSelector";
import { NoSkuBadge } from "@/components/NoSkuBadge";

interface Brand {
  id: string;
  name: string;
}

interface Package {
  id: string;
  name: string;
  size: string | null;
  unit: string | null;
  brandId: string;
}

interface EditItemFormProps {
  item: Item;
  brands: Brand[];
  packages: Package[];
}

export function EditItemForm({ item, brands, packages }: EditItemFormProps) {
  const router = useRouter();
  const [name, setName] = useState(item.name);
  const [sku, setSku] = useState(item.skuGenerated ? "" : item.sku);
  const [price, setPrice] = useState(item.price);
  const [description, setDescription] = useState(item.description || "");
  const [packageId, setPackageId] = useState<string | null>(item.packageId);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`/api/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // A generated key stays hidden; send a SKU only when the user typed one.
        body: JSON.stringify({ name, ...(sku.trim() ? { sku: sku.trim() } : {}), price, description, packageId }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to update item");
        return;
      }

      router.push("/dashboard/items");
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
          Name *
        </label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          required
        />
      </div>

      <div>
        <label htmlFor="sku" className="block text-sm font-medium text-gray-700 mb-1">
          SKU{item.skuGenerated ? "" : " *"}
        </label>
        <input
          id="sku"
          type="text"
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          required={!item.skuGenerated}
          aria-describedby={item.skuGenerated ? "sku-flag" : undefined}
        />
        {item.skuGenerated && (
          <p id="sku-flag" className="mt-1 text-sm text-amber-700">
            <NoSkuBadge /> This product has no SKU. Tags still print. Add one here if you have it.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-1">
          Price *
        </label>
        <input
          id="price"
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          required
        />
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
          Description
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
        />
      </div>

      <div className="border-t border-gray-200 pt-4">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Catalog</h3>
        <PackageSelector
          brands={brands}
          packages={packages}
          selectedPackageId={packageId}
          onChange={setPackageId}
        />
      </div>

      <div className="flex gap-4 pt-4">
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {loading ? "Saving..." : "Save Changes"}
        </button>
        <Link
          href="/dashboard/items"
          className="px-4 py-2 text-gray-600 hover:text-gray-900"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
