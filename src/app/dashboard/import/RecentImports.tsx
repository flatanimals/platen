"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTerms } from "@/components/TermsProvider";
import type { ImportHistoryRow } from "@/lib/import-history";

/**
 * "Recent imports" card under the importer (#55, docs/brand/14). Refetches
 * whenever `refreshKey` changes (after each import).
 */
export function RecentImports({ refreshKey }: { refreshKey: number }) {
  const t = useTerms();
  const [rows, setRows] = useState<ImportHistoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/imports", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!cancelled) {
          setRows(d.imports ?? []);
          setFailed(false);
        }
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <section className="mt-8 bg-white rounded-lg shadow-sm border border-gray-200" data-testid="recent-imports">
      <h2 className="px-4 py-3 text-lg font-semibold text-gray-900 border-b border-gray-200">Recent imports</h2>
      {failed ? (
        <p className="px-4 py-4 text-sm text-gray-600">Couldn&apos;t load recent imports.</p>
      ) : rows === null ? (
        <p className="px-4 py-4 text-sm text-gray-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="px-4 py-4 text-sm text-gray-600" data-testid="recent-imports-empty">
          {t.historyEmpty}
        </p>
      ) : (
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left font-medium text-gray-500">When</th>
              <th className="px-4 py-2 text-left font-medium text-gray-500">Source</th>
              <th className="px-4 py-2 text-left font-medium text-gray-500">Result</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.map((r) => (
              <tr key={r.id} data-testid="recent-import-row">
                <td className="px-4 py-2 whitespace-nowrap text-gray-900">
                  <time dateTime={r.createdAt}>{r.when}</time>
                  {r.latest && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-xs" data-testid="recent-import-latest">
                      latest
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-gray-700">
                  {r.source}
                  {r.fileName && (
                    <span className="ml-1 text-gray-500 inline-block max-w-[16rem] truncate align-bottom" title={r.fileName}>
                      · {r.fileName}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-gray-900" data-testid="recent-import-result">
                  {r.result}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  {r.reviewHref && (
                    <Link href={r.reviewHref} className="text-blue-600 hover:text-blue-800 font-medium">
                      Review →
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows && rows.length > 0 && <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">{t.historyFootnote}</p>}
    </section>
  );
}
