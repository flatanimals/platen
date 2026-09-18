"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";

export function QuantityEditor({
  projectId,
  projectItemId,
  initialQuantity,
}: {
  projectId: string;
  projectItemId: string;
  initialQuantity: number;
}) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(initialQuantity);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const saveQuantity = async (newQty: number) => {
    if (newQty === initialQuantity || newQty < 1) {
      setQuantity(initialQuantity);
      setEditing(false);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/items/${projectItemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity: newQty }),
        }
      );

      if (response.ok) {
        setEditing(false);
        router.refresh();
      } else {
        setQuantity(initialQuantity);
      }
    } catch (error) {
      console.error("Failed to update quantity:", error);
      setQuantity(initialQuantity);
    } finally {
      setLoading(false);
    }
  };

  const handleBlur = () => {
    saveQuantity(quantity);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      saveQuantity(quantity);
    } else if (e.key === "Escape") {
      setQuantity(initialQuantity);
      setEditing(false);
    }
  };

  const increment = async () => {
    const newQty = quantity + 1;
    setQuantity(newQty);
    await saveQuantity(newQty);
  };

  const decrement = async () => {
    if (quantity <= 1) return;
    const newQty = quantity - 1;
    setQuantity(newQty);
    await saveQuantity(newQty);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          type="number"
          min="1"
          max="9999"
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          disabled={loading}
          className="w-16 px-2 py-1 text-sm text-center border border-blue-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <button
        onClick={decrement}
        disabled={loading || quantity <= 1}
        className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        aria-label="Decrease quantity"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
        </svg>
      </button>
      
      <button
        onClick={() => setEditing(true)}
        disabled={loading}
        className="min-w-[2.5rem] px-2 py-1 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
        title="Click to edit quantity"
      >
        {loading ? "..." : quantity}
      </button>
      
      <button
        onClick={increment}
        disabled={loading}
        className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        aria-label="Increase quantity"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
      </button>
    </div>
  );
}
