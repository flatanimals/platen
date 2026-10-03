import { auth } from "@/lib/auth";
import { db } from "@/db";
import { items, brands, packages } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EditItemForm } from "./EditItemForm";
import { notFoundUnlessUuid } from "@/lib/page-ids";

export default async function EditItemPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;
  notFoundUnlessUuid(params.id);

  const item = await db.query.items.findFirst({
    where: and(eq(items.id, params.id), eq(items.accountId, accountId)),
  });

  if (!item) {
    notFound();
  }

  const allBrands = await db.query.brands.findMany({
    where: eq(brands.accountId, accountId),
    columns: { id: true, name: true },
  });

  const allPackages = await db.query.packages.findMany({
    where: eq(packages.accountId, accountId),
    columns: { id: true, name: true, size: true, unit: true, brandId: true },
  });

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Item</h1>
      <EditItemForm item={item} brands={allBrands} packages={allPackages} />
    </div>
  );
}
