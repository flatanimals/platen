"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RemoveItemButton({
  projectId,
  projectItemId,
}: {
  projectId: string;
  projectItemId: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleRemove = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/items/${projectItemId}`,
        {
          method: "DELETE",
        }
      );

      if (response.ok) {
        router.refresh();
      }
    } catch (error) {
      console.error("Failed to remove item:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleRemove}
      disabled={loading}
      className="flex-shrink-0 p-1 text-red-500 hover:text-red-700 disabled:opacity-50 transition-colors"
      aria-label="Remove item"
    >
      {loading ? (
        <span className="block w-5 h-5 text-center text-xs leading-5">…</span>
      ) : (
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      )}
    </button>
  );
}
