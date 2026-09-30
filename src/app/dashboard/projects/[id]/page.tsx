import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects, items, retails } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { projectItemsOrderBy } from "@/lib/projects/item-order";
import { notFound } from "next/navigation";
import { ProjectPageClient } from "./ProjectPageClient";
import { visibleSku } from "@/lib/sku";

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
        orderBy: projectItemsOrderBy,
        with: {
          item: true,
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

  const availableItems = await db.query.items.findMany({
    where: eq(items.accountId, accountId),
    with: {
      package: {
        with: {
          brand: true,
        },
      },
    },
  });

  return (
    <ProjectPageClient
      project={{
        id: project.id,
        name: project.name,
        description: project.description,
        projectItems: project.projectItems.map((pi) => ({
          id: pi.id,
          itemId: pi.itemId,
          quantity: pi.quantity,
          item: {
            id: pi.item.id,
            name: pi.item.name,
            sku: visibleSku(pi.item),
            price: pi.item.price,
          },
        })),
        customer: project.customer
          ? {
              id: project.customer.id,
              name: project.customer.name,
              chain: project.customer.chain,
            }
          : null,
      }}
      availableItems={availableItems.map((item) => ({
        id: item.id,
        name: item.name,
        sku: visibleSku(item),
        price: item.price,
        description: item.description,
        package: item.package
          ? {
              id: item.package.id,
              name: item.package.name,
              isDefault: item.package.isDefault,
              size: item.package.size,
              unit: item.package.unit,
              brand: {
                id: item.package.brand.id,
                name: item.package.brand.name,
              },
            }
          : null,
      }))}
      retailPriceMap={retailPriceMap}
      missingRetailCount={missingRetailCount}
    />
  );
}
