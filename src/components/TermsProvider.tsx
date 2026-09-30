"use client";

import { createContext, useContext } from "react";
import { terms, type Skin, type Terms } from "@/lib/terms";

const TermsContext = createContext<Terms>(terms("distributor"));

export function TermsProvider({ skin, children }: { skin: Skin; children: React.ReactNode }) {
  return <TermsContext.Provider value={terms(skin)}>{children}</TermsContext.Provider>;
}

/** Tenant wording for client components (#49). */
export function useTerms(): Terms {
  return useContext(TermsContext);
}
