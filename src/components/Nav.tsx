"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTerms } from "./TermsProvider";
import { ReportProblemLink, type ReportProblemProps } from "./ReportProblemLink";

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/brands", label: "Brands" },
  { href: "/dashboard/items", label: "Items" },
  { href: "/dashboard/customers", label: "Accounts", termKey: "accounts" as const },
  { href: "/dashboard/projects", label: "Projects" },
  { href: "/dashboard/import", label: "Import" },
];

export function Nav({ userName, report }: { userName?: string | null; report?: ReportProblemProps }) {
  const pathname = usePathname();
  const t = useTerms();

  return (
    <nav className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex">
            <Link href="/dashboard" className="flex items-center">
              <span className="text-xl font-bold text-gray-900">Platen</span>
            </Link>
            <div className="hidden sm:ml-8 sm:flex sm:space-x-4">
              {navItems.map((item) => {
                const isActive = pathname === item.href || 
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                      isActive
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                    }`}
                  >
                    {"termKey" in item && item.termKey ? t[item.termKey] : item.label}
                  </Link>
                );
              })}
            </div>
          </div>
          <div className="flex items-center space-x-4">
            {report && <ReportProblemLink {...report} />}
            {userName && (
              <span className="text-sm text-gray-600">{userName}</span>
            )}
            <Link
              href="/dashboard/account"
              className={`text-sm ${
                pathname.startsWith("/dashboard/account")
                  ? "text-blue-700 font-medium"
                  : "text-gray-600 hover:text-gray-900"
              }`}
              data-testid="nav-account"
            >
              Account
            </Link>
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
