"use client";

import { useState, useCallback } from "react";

interface ShopifyDomainInputProps {
  shopifyEnabled: boolean;
}

export function ShopifyDomainInput({ shopifyEnabled }: ShopifyDomainInputProps) {
  const [domain, setDomain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isValid, setIsValid] = useState(false);

  const validateDomain = useCallback((value: string) => {
    const trimmed = value.trim().toLowerCase();
    
    if (!trimmed) {
      setError(null);
      setIsValid(false);
      return;
    }

    const domainRegex = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
    const cleanDomain = trimmed
      .replace(/\.myshopify\.com$/, "")
      .replace(/^https?:\/\//, "");
    
    if (cleanDomain.length < 3) {
      setError("Store name must be at least 3 characters");
      setIsValid(false);
      return;
    }

    if (cleanDomain.length > 50) {
      setError("Store name is too long");
      setIsValid(false);
      return;
    }

    if (!domainRegex.test(cleanDomain)) {
      setError("Store name can only contain letters, numbers, and hyphens");
      setIsValid(false);
      return;
    }

    setError(null);
    setIsValid(true);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setDomain(value);
    validateDomain(value);
  };

  const getFullDomain = () => {
    const clean = domain.trim().toLowerCase().replace(/\.myshopify\.com$/, "").replace(/^https?:\/\//, "");
    return clean ? `${clean}.myshopify.com` : "";
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-lg">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label htmlFor="shopify-domain" className="sr-only">
            Shopify store domain
          </label>
          <div className="relative">
            <input
              type="text"
              id="shopify-domain"
              name="shopify-domain"
              value={domain}
              onChange={handleChange}
              placeholder="your-store"
              className={`w-full px-4 py-3 rounded-lg border-2 text-ink placeholder-slate/50 focus:outline-none focus:ring-2 focus:ring-press focus:border-press transition-colors ${
                error ? "border-fault" : isValid ? "border-proof" : "border-metal"
              }`}
              aria-describedby={error ? "domain-error" : isValid ? "domain-hint" : undefined}
              aria-invalid={error ? "true" : "false"}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate text-sm pointer-events-none">
              .myshopify.com
            </span>
          </div>
          {error && (
            <p id="domain-error" className="mt-2 text-sm text-fault" role="alert">
              {error}
            </p>
          )}
          {isValid && !error && (
            <p id="domain-hint" className="mt-2 text-sm text-proof">
              {getFullDomain()}
            </p>
          )}
        </div>
        
        {shopifyEnabled ? (
          <button
            type="submit"
            disabled={!isValid}
            className="btn-press disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            Connect Shopify
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="bg-metal text-slate font-medium px-6 py-3 rounded-lg cursor-not-allowed whitespace-nowrap"
            aria-describedby="shopify-coming-soon"
          >
            Coming soon
          </button>
        )}
      </div>
      
      {!shopifyEnabled && (
        <p id="shopify-coming-soon" className="mt-4 text-sm text-slate bg-surface-2 rounded-lg p-4" data-testid="shopify-coming-soon">
          Shopify app coming soon. Start with a CSV export for now.
        </p>
      )}
    </form>
  );
}
