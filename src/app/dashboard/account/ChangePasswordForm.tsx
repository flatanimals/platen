"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PASSWORD_MIN_LENGTH } from "@/lib/password-rules";

type FieldErrors = Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string[]>>;

const inputClass =
  "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none";

export function ChangePasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setSuccess("");

    if (newPassword !== confirmPassword) {
      setFieldErrors({ confirmPassword: ["Passwords do not match"] });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFieldErrors(data.fieldErrors ?? {});
        setError(data.fieldErrors ? "" : data.error || "Something went wrong");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (data.reauthenticate) {
        router.push("/signin");
        return;
      }
      setSuccess("Password changed. Other devices have been signed out.");
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const fieldError = (name: keyof FieldErrors) =>
    fieldErrors[name]?.[0] ? (
      <p className="mt-1 text-sm text-red-700" data-testid={`${name}-error`}>
        {fieldErrors[name]![0]}
      </p>
    ) : null;

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-4"
      data-testid="change-password-form"
    >
      <h2 className="text-lg font-semibold text-gray-900">Change password</h2>

      {error && (
        <div
          className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm"
          role="alert"
          data-testid="change-password-error"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          className="p-3 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm"
          role="status"
          data-testid="change-password-success"
        >
          {success}
        </div>
      )}

      <div>
        <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700 mb-1">
          Current password
        </label>
        <input
          id="currentPassword"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={inputClass}
          required
          data-testid="current-password-input"
        />
        {fieldError("currentPassword")}
      </div>

      <div>
        <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 mb-1">
          New password
        </label>
        <input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className={inputClass}
          required
          aria-describedby="newPassword-hint"
          data-testid="new-password-input"
        />
        <p id="newPassword-hint" className="mt-1 text-xs text-gray-500">
          At least {PASSWORD_MIN_LENGTH} characters.
        </p>
        {fieldError("newPassword")}
      </div>

      <div>
        <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
          Confirm new password
        </label>
        <input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className={inputClass}
          required
          data-testid="confirm-password-input"
        />
        {fieldError("confirmPassword")}
      </div>

      <div className="pt-2">
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
          data-testid="change-password-button"
        >
          {loading ? "Changing..." : "Change password"}
        </button>
      </div>
    </form>
  );
}
