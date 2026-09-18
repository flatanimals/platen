import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects, items, retails } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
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
      customer: true,
    },
  });

  let retailPriceMap: Record<string, string> = {};
  let missingRetailCount = 0;
  if (project?.customerId && project.projectItems.length > 0) {
    const itemIds = project.projectItems.map((pi) => pi.itemId);
    const customerRetails = await db.query.retails.findMany({
      where: and(
        eq(retails.customerId, project.customerId),
        inArray(retails.itemId, itemIds)
      ),
    });
    customerRetails.forEach((r) => {
      retailPriceMap[r.itemId] = r.price;
    });
    missingRetailCount = itemIds.length - customerRetails.length;
  }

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
          {project.customer && (
            <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-green-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
                <div>
                  <span className="text-sm font-medium text-green-800">Account:</span>{" "}
                  <Link
                    href={`/dashboard/customers/${project.customer.id}`}
                    className="text-sm font-semibold text-green-700 hover:underline"
                  >
                    {project.customer.name}
                  </Link>
                  {project.customer.chain && (
                    <span className="ml-1 text-sm text-green-600">
                      ({project.customer.chain})
                    </span>
                  )}
                </div>
              </div>
              <p className="mt-1 text-xs text-green-600 ml-7">
                Tags will use account prices (door pricing) when available
              </p>
            </div>
          )}
          {project.customer && missingRetailCount > 0 && (
            <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-amber-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
                <span className="text-sm font-medium text-amber-800">
                  {missingRetailCount} item{missingRetailCount !== 1 ? "s" : ""} missing door price — using catalog
                </span>
              </div>
            </div>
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
              <div className="p-4 space-y-3">
                {project.projectItems.map((projectItem) => {
                  const catalogPrice = parseFloat(projectItem.item.price).toFixed(2);
                  const retailPrice = retailPriceMap[projectItem.itemId];
                  const hasRetailPrice = !!retailPrice;
                  const hasCustomer = !!project.customer;
                  
                  return (
                    <div
                      key={projectItem.id}
                      className="flex items-center justify-between px-4 py-3 bg-white border border-gray-200 rounded-lg"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-gray-900">
                          {projectItem.item.name}
                        </p>
                        <p className="text-sm text-gray-500">
                          SKU: {projectItem.item.sku}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 ml-4">
                        <div className="text-right">
                          {hasRetailPrice ? (
                            <>
                              <p>
                                <span className="font-bold text-green-600">
                                  ${parseFloat(retailPrice).toFixed(2)}
                                </span>
                                <span className="text-green-500 ml-1">account</span>
                              </p>
                              <p className="text-sm text-gray-500">
                                catalog: ${catalogPrice}
                              </p>
                            </>
                          ) : hasCustomer ? (
                            <>
                              <p>
                                <span className="font-bold text-amber-600">
                                  ${catalogPrice}
                                </span>
                                <span className="text-amber-500 ml-1">catalog fallback</span>
                              </p>
                            </>
                          ) : (
                            <p className="text-sm text-gray-500">
                              catalog: ${catalogPrice}
                            </p>
                          )}
                        </div>
                        <RemoveItemButton
                          projectId={project.id}
                          projectItemId={projectItem.id}
                        />
                      </div>
                    </div>
                  );
                })}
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
