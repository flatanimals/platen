import Link from "next/link";
import type { EmptyStateCopy } from "@/lib/empty-states";

/** Calm first-run state: one line on what the screen is for, one next step. Never error-styled. */
export function EmptyState({ title, body, primary, secondary }: EmptyStateCopy) {
  return (
    <section
      aria-label={title}
      className="bg-white p-8 rounded-lg shadow-sm border border-dashed border-gray-300 text-center"
    >
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mt-2 text-gray-600 max-w-md mx-auto">{body}</p>
      <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center items-center">
        <Link
          href={primary.href}
          className="inline-flex min-h-[44px] items-center px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 transition-colors"
        >
          {primary.label}
        </Link>
        {secondary && (
          <Link
            href={secondary.href}
            className="inline-flex min-h-[44px] items-center px-2 text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            {secondary.label}
          </Link>
        )}
      </div>
    </section>
  );
}
