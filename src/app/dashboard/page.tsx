import { auth } from "@/lib/auth";
import { db } from "@/db";
import { items, projects } from "@/db/schema";
import { eq, count } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import { emptyStateCopy } from "@/lib/empty-states";

export default async function DashboardPage() {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  // The layout redirects unauthenticated users, but layout and page render in
  // parallel; bail out before querying with an undefined accountId.
  if (!accountId) {
    redirect("/signin");
  }

  const [itemCount] = await db
    .select({ count: count() })
    .from(items)
    .where(eq(items.accountId, accountId));

  const [projectCount] = await db
    .select({ count: count() })
    .from(projects)
    .where(eq(projects.accountId, accountId));

  return (
    <div data-testid="dashboard">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Dashboard</h1>

      {(itemCount?.count || 0) === 0 && (
        <div className="mb-8">
          <EmptyState {...emptyStateCopy("dashboard")} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Link
          href="/dashboard/items"
          className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 hover:border-blue-300 transition-colors"
          data-testid="items-card"
        >
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Items</h2>
          <p className="text-3xl font-bold text-blue-600" data-testid="items-count">{itemCount?.count || 0}</p>
          <p className="text-sm text-gray-500 mt-1">Products in catalog</p>
        </Link>

        <Link
          href="/dashboard/projects"
          className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 hover:border-blue-300 transition-colors"
          data-testid="projects-card"
        >
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Projects</h2>
          <p className="text-3xl font-bold text-blue-600" data-testid="projects-count">{projectCount?.count || 0}</p>
          <p className="text-sm text-gray-500 mt-1">Tag projects</p>
        </Link>

        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Quick Start</h2>
          <ol className="text-sm text-gray-600 space-y-2 list-decimal list-inside">
            <li>
              <Link href="/dashboard/import" className="text-blue-700 hover:underline">
                Import your catalog
              </Link>{" "}
              (CSV) or add items
            </li>
            <li>Create a Project</li>
            <li>Add items to your project</li>
            <li>Generate PDF shelf tags</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
