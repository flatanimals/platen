/**
 * The one loader for "a project's tags, in print order". The in-app preview,
 * the sync PDF route and the async PDF job (worker) all call this, so they
 * can't disagree on line order, store prices or tag mapping.
 */
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { loadStorePrices } from "@/lib/store-prices";
import { mapProjectItemsToTags } from "@/lib/templates/tag-data";
import { projectItemsOrderBy } from "./item-order";

export async function loadProjectTags(projectId: string, accountId: string) {
  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.accountId, accountId)),
    with: {
      projectItems: {
        orderBy: projectItemsOrderBy,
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
  if (!project) return null;

  const itemIds = project.projectItems.map((pi) => pi.itemId);
  const storePrices = await loadStorePrices(project.accountId, project.customerId, itemIds);
  const tags = mapProjectItemsToTags(project.projectItems, { retailPriceMap: storePrices.priceMap });
  return { project, itemIds, storePrices, tags };
}
