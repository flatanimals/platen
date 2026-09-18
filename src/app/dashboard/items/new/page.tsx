import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands, packages } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NewItemForm } from "./NewItemForm";

export default async function NewItemPage() {
  const session = await auth();
  const accountId = (session?.user as any)?.accountId;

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
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Add New Item</h1>
      <NewItemForm brands={allBrands} packages={allPackages} />
    </div>
  );
}
