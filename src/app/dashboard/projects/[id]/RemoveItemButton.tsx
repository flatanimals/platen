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
      className="text-sm text-red-600 hover:text-red-800 disabled:opacity-50"
    >
      {loading ? "..." : "Remove"}
    </button>
  );
}
