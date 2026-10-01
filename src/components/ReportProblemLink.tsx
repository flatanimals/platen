"use client";

import { usePathname } from "next/navigation";
import { reportMailto, type ReportContext } from "@/lib/report-problem";

export type ReportProblemProps = Omit<ReportContext, "page" | "lastImport"> & {
  lastImport: (Omit<NonNullable<ReportContext["lastImport"]>, "createdAt"> & { createdAt: string }) | null;
};

export function ReportProblemLink({ lastImport, ...ctx }: ReportProblemProps) {
  const page = usePathname() ?? "/dashboard";
  const href = reportMailto({
    ...ctx,
    page,
    lastImport: lastImport ? { ...lastImport, createdAt: new Date(lastImport.createdAt) } : null,
  });
  return (
    <a href={href} className="text-sm text-gray-600 hover:text-gray-900">
      Report a problem
    </a>
  );
}
