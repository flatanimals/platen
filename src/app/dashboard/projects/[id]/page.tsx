import { auth } from "@/lib/auth";
import { loadStorePrices } from "@/lib/store-prices";
import { db } from "@/db";
import { projects, items } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { projectItemsOrderBy } from "@/lib/projects/item-order";
import { notFound } from "next/navigation";
import { ProjectPageClient } from "./ProjectPageClient";
import { visibleSku } from "@/lib/sku";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function ProjectPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id);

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

  const itemIds = project.projectItems.map((pi) => pi.itemId);

  const storePrices = await loadStorePrices(project.accountId, project.customerId, itemIds);

  const retailPriceMap = storePrices.priceMap;

  const missingRetailCount = project.customerId ? itemIds.length - storePrices.found : 0;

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
