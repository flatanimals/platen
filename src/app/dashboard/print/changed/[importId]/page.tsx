import { auth } from "@/lib/auth";
import { db } from "@/db";
import { imports, importPriceChanges, projects, customers } from "@/db/schema";
import { eq, and, desc, asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChangedPricesReview } from "./ChangedPricesReview";
import { mapProjectItemToTagData } from "@/lib/templates/tag-data";
import { changedLine } from "@/lib/import-result";
import { loadDoorPricesByStore } from "@/lib/store-prices";
import { isUuid, PRUNED_IMPORT_MESSAGE } from "@/lib/import-history";

/** A run outside the tenant's last 10 (pruned), or an id that never existed here (#55 history). */
function ClearedImport() {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center" data-testid="import-cleared">
      <p className="text-gray-700 mb-4">{PRUNED_IMPORT_MESSAGE}</p>
      <Link href="/dashboard/import" className="text-blue-600 hover:underline">
        Go to Import
      </Link>
    </div>
  );
}

export default async function PrintChangedPage({
  params,
}: {
  params: { importId: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

  if (!accountId) {
    notFound();
  }

  if (!isUuid(params.importId)) {
    return <ClearedImport />;
  }

  const importRecord = await db.query.imports.findFirst({
    where: and(
      eq(imports.id, params.importId),
      eq(imports.accountId, accountId)
    ),
  });

  if (!importRecord) {
    // Same screen for "pruned" and "not yours": never reveals another tenant's run.
    return <ClearedImport />;
  }

  const priceChangesRaw = await db.query.importPriceChanges.findMany({
    where: eq(importPriceChanges.importId, params.importId),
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
  });

  const priceChanges = priceChangesRaw
    .filter((pc) => pc.item !== null)
    .map((pc) => {
      const tagData = mapProjectItemToTagData({
        itemId: pc.itemId,
        item: pc.item,
        quantity: "1",
      });

      return {
        id: pc.id,
        itemId: pc.itemId,
        itemName: pc.item.name,
        itemSku: tagData.sku || null,
        itemSkuGenerated: pc.item.skuGenerated,
        itemUpc: pc.item.upc,
        brandName: tagData.brand || null,
        packageName: tagData.package || null,
        oldPrice: pc.oldPrice ?? "",
        isNew: pc.isNew,
        newPrice: pc.newPrice,
        direction: (pc.isNew ? "new" : parseFloat(pc.newPrice) > parseFloat(pc.oldPrice ?? "0") ? "up" : "down") as "up" | "down" | "new",
        hasNoPrice: !pc.newPrice || parseFloat(pc.newPrice) === 0,
      };
    });

  const newCount = priceChanges.filter((pc) => pc.isNew).length;
  const changedCount = priceChanges.length - newCount;

  const lastProject = await db.query.projects.findFirst({
    where: eq(projects.accountId, accountId),
    orderBy: [desc(projects.createdAt)],
  });

  const stores = await db.query.customers.findMany({
    where: eq(customers.accountId, accountId),
    columns: { id: true, name: true },
    orderBy: [asc(customers.name)],
  });

  const doorPrices = await loadDoorPricesByStore(
    accountId,
    priceChanges.map((pc) => pc.itemId),
  );

  const baselineDate = lastProject
    ? lastProject.createdAt.toLocaleDateString("en-US", {
        timeZone: "America/New_York",
        month: "short",
        day: "numeric",
      })
    : null;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
            <Link href="/dashboard/import" className="hover:text-blue-600">
              Import
            </Link>
            <span>/</span>
            <span>Changed Prices</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            {changedLine({ created: newCount, pricesChanged: changedCount })}
            {baselineDate && (
              <span className="text-gray-500 font-normal text-lg ml-2">
                since {baselineDate}
              </span>
            )}
          </h1>
        </div>
        <Link
          href="/dashboard/import"
          className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          Back to Import
        </Link>
      </div>

      {priceChanges.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
          <p className="text-gray-500 mb-4">No price changes or new products in this import.</p>
          <Link href="/dashboard/import" className="text-blue-600 hover:underline">
            Import another file
          </Link>
        </div>
      ) : (
        <ChangedPricesReview
          importId={params.importId}
          priceChanges={priceChanges}
          baselineDate={baselineDate}
          stores={stores}
          doorPrices={doorPrices}
        />
      )}
    </div>
  );
}
