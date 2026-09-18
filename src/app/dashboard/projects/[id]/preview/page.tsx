import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects, retails } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ProjectPreviewClient } from "./ProjectPreviewClient";

export default async function ProjectPreviewPage({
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
          item: {
            with: {
              package: {
                with: {
                  brand: true,
                },
              },
            },
          },
        },
      },
      customer: true,
    },
  });

  if (!project) {
    notFound();
  }

  let retailPriceMap: Record<string, string> = {};
  let missingRetailCount = 0;
  if (project.customerId && project.projectItems.length > 0) {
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

  const tags = project.projectItems.map((pi) => {
    const effectivePrice = retailPriceMap[pi.itemId] || pi.item.price;
    const brandName = pi.item.package?.brand?.name;
    const packageName = pi.item.package?.name;
    const displayName = brandName
      ? `${brandName} ${pi.item.name}`
      : pi.item.name;

    return {
      name: displayName,
      sku: pi.item.sku,
      price: effectivePrice,
      brand: brandName || undefined,
      package: packageName || undefined,
      description: packageName || pi.item.description,
      quantity: parseInt(pi.quantity, 10),
    };
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
            <Link
              href={`/dashboard/projects/${project.id}`}
              className="hover:text-blue-600"
            >
              {project.name}
            </Link>
            <span>/</span>
            <span>Preview</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Tag Preview</h1>
          {project.customer ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="p-2 bg-green-50 border border-green-200 rounded-lg inline-flex items-center gap-2">
                <svg
                  className="w-4 h-4 text-green-600"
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
                <span className="text-sm text-green-700">
                  <span className="font-medium">Account:</span>{" "}
                  <Link
                    href={`/dashboard/customers/${project.customer.id}`}
                    className="font-semibold hover:underline"
                  >
                    {project.customer.name}
                  </Link>
                  {project.customer.chain && (
                    <span className="text-green-600"> ({project.customer.chain})</span>
                  )}
                </span>
                <span className="text-xs text-green-500 border-l border-green-300 pl-2 ml-1">
                  Using account prices
                </span>
              </div>
              {missingRetailCount > 0 && (
                <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg inline-flex items-center gap-2">
                  <svg
                    className="w-4 h-4 text-amber-600"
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
                  <span className="text-sm text-amber-700">
                    {missingRetailCount} item{missingRetailCount !== 1 ? "s" : ""} missing door price — using catalog
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded-lg inline-flex items-center gap-2">
              <span className="text-sm text-gray-600">
                Using <span className="font-medium">catalog prices</span> (no account linked)
              </span>
            </div>
          )}
        </div>
        <Link
          href={`/dashboard/projects/${project.id}`}
          className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          Back to Project
        </Link>
      </div>

      {tags.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
          <p className="text-gray-500 mb-4">
            No items in this project. Add items to see a preview.
          </p>
          <Link
            href={`/dashboard/projects/${project.id}`}
            className="text-blue-600 hover:underline"
          >
            Go back and add items
          </Link>
        </div>
      ) : (
        <ProjectPreviewClient
          tags={tags}
          projectName={project.name}
          projectId={project.id}
        />
      )}
    </div>
  );
}
