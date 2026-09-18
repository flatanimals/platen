"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteBrandButton({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this brand? All associated packages will also be deleted.")) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/brands/${brandId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        router.refresh();
      }
    } catch (error) {
      console.error("Failed to delete brand:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="text-red-600 hover:text-red-900 disabled:opacity-50"
    >
      {loading ? "..." : "Delete"}
    </button>
  );
}
