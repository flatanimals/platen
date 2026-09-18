import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects, items } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { AddItemForm } from "./AddItemForm";
import { RemoveItemButton } from "./RemoveItemButton";

export default async function ProjectPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
    with: {
      projectItems: {
        with: {
          item: true,
        },
      },
    },
  });

  if (!project) {
    notFound();
  }

  const availableItems = await db.query.items.findMany({
    where: eq(items.accountId, accountId),
  });

  const projectItemIds = project.projectItems.map((pi) => pi.itemId);
  const unassignedItems = availableItems.filter(
    (item) => !projectItemIds.includes(item.id)
  );

  return (
    <div>
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>
          {project.description && (
            <p className="text-gray-600 mt-1">{project.description}</p>
          )}
        </div>
        <div className="flex gap-3">
          <Link
            href={`/dashboard/projects/${project.id}/edit`}
            className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Edit
          </Link>
          <Link
            href={`/dashboard/projects/${project.id}/preview`}
            className="px-4 py-2 text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors"
          >
            Preview
          </Link>
          <Link
            href={`/api/projects/${project.id}/pdf`}
            target="_blank"
            className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
          >
            Generate PDF
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Project Items</h2>
            </div>
            {project.projectItems.length === 0 ? (
              <div className="p-6 text-center text-gray-500">
                No items in this project yet. Add items from the list.
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {project.projectItems.map((projectItem) => (
                  <div
                    key={projectItem.id}
                    className="px-6 py-4 flex justify-between items-center"
                  >
                    <div>
                      <p className="font-medium text-gray-900">
                        {projectItem.item.name}
                      </p>
                      <p className="text-sm text-gray-500">
                        SKU: {projectItem.item.sku} · ${parseFloat(projectItem.item.price).toFixed(2)}
                      </p>
                    </div>
                    <RemoveItemButton
                      projectId={project.id}
                      projectItemId={projectItem.id}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Add Items</h2>
            </div>
            {unassignedItems.length === 0 ? (
              <div className="p-6 text-center text-gray-500 text-sm">
                {availableItems.length === 0 ? (
                  <>
                    No items available.{" "}
                    <Link href="/dashboard/items/new" className="text-blue-600 hover:underline">
                      Create some items
                    </Link>{" "}
                    first.
                  </>
                ) : (
                  "All items are already in this project."
                )}
              </div>
            ) : (
              <AddItemForm projectId={project.id} items={unassignedItems} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
