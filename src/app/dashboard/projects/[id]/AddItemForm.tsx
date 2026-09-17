"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Item } from "@/db/schema";

export function AddItemForm({
  projectId,
  items,
}: {
  projectId: string;
  items: Item[];
}) {
  const router = useRouter();
  const [selectedItemId, setSelectedItemId] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: selectedItemId }),
      });

      if (response.ok) {
        setSelectedItemId("");
        router.refresh();
      }
    } catch (error) {
      console.error("Failed to add item:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4">
      <div className="space-y-3">
        {items.map((item) => (
          <label
            key={item.id}
            className={`flex items-center p-3 border rounded-lg cursor-pointer transition-colors ${
              selectedItemId === item.id
                ? "border-blue-500 bg-blue-50"
                : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <input
              type="radio"
              name="item"
              value={item.id}
              checked={selectedItemId === item.id}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="sr-only"
            />
            <div className="flex-1">
              <p className="text-sm font-medium text-gray-900">{item.name}</p>
              <p className="text-xs text-gray-500">
                {item.sku} · ${parseFloat(item.price).toFixed(2)}
              </p>
            </div>
            {selectedItemId === item.id && (
              <svg
                className="w-5 h-5 text-blue-500"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </label>
        ))}
      </div>
      <button
        type="submit"
        disabled={!selectedItemId || loading}
        className="w-full mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? "Adding..." : "Add to Project"}
      </button>
    </form>
  );
}
