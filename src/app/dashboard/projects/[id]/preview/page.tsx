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
          {project.customer && (
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-gray-500">Pricing for:</span>
              <Link
                href={`/dashboard/customers/${project.customer.id}`}
                className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 hover:bg-green-200"
              >
                {project.customer.name}
                {project.customer.chain && ` (${project.customer.chain})`}
              </Link>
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
